import {
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { PointerEvent, ReactNode } from 'react';
import type { ReactFlowInstance } from '@xyflow/react';
import { Background, ConnectionMode, ReactFlow } from '@xyflow/react';

import { linesIn, rectsOf, routesOf, seenWith } from '../../layout/index.ts';
import type { Route, Seen } from '../../layout/index.ts';
import type {
  BoardOnCanvas,
  CanvasPart,
  CanvasSpot,
  CommentView,
  PictureView,
  Theme,
} from '../../wire/index.ts';
import {
  canvasHome,
  canvasPath,
  isArrow,
  isLevel,
  isPlaced,
  kindOf,
} from '../../wire/index.ts';
import { AwakeSheet, BoardBar, sheetOf, useAwake } from '@/canvas/awake';
import {
  idsInView,
  pictureUrl,
  useInView,
  useSystemTheme,
} from '@/canvas/boards.ts';
import { useBoards } from '@/canvas/client.ts';
import type { Point } from '@/canvas/marks';
import { LineHolder, Marks, middleOf, pointOf } from '@/canvas/marks';
import {
  keepOpenLevels,
  openLevelsNow,
  useOpenLevels,
} from '@/canvas/open-levels.ts';
import type { ArrowEdge, PartNode } from '@/canvas/parts';
import { edgeTypes, Heads, nodeTypes } from '@/canvas/parts';
import type { Parts, Way } from '@/canvas/place.ts';
import {
  closedOver,
  depthOf,
  holdOf,
  isPutElsewhere,
  levelsHolding,
  nameOf,
  neededFor,
  partBeside,
  partNear,
  partRead,
} from '@/canvas/place.ts';
import { ZoomBar } from '@/canvas/zoom-bar';
import { dayOf } from '@/clock';
import type { Rect, Size, View } from '@/geometry';
import {
  boundsOf,
  fillView,
  fitOf,
  frameDrawing,
  MAX_SCALE,
  MIN_SCALE,
  showPart,
} from '@/geometry';
import {
  isByLink,
  isInPlace,
  isSeenBefore,
  isTyping,
  leadOn,
  leaveLine,
  letterOf,
  REFRAME_EVENT,
} from '@/nav';

/**
 * A drawing to look at: pan, zoom, and one part of it selected, which the path
 * says, or one comment open on what it is about. Nothing in here writes, so no key and no hand can change the file. What
 * an agent changes shows while he looks, and his place, zoom and part stay.
 */
export const Drawing = (props: DrawingProps) => {
  const { drawing, line, name, picture, selected, talk } = props;
  const opened = talk?.comments.find(
    ({ number, place }) => number === talk.openComment && place.is === 'here',
  )?.spot;
  /** what the path leads to */
  const target: CanvasSpot | undefined =
    selected === undefined ? opened : { part: selected };
  /** as the file has them, with every level closed */
  const file: Parts = useMemo(
    () => new Map(Object.entries(props.parts)),
    [ props.parts ],
  );
  const stored = useOpenLevels(name, drawing);
  const needed = neededFor(file, target, isByLink()).join(' ');
  /** what the path needed is stored by now: from then on it is open or closed as his other tabs say, but never over a comment */
  const neededBy = `${ needed } for ${ JSON.stringify(target) }`;
  const [ kept, setKept ] = useState(isSeenBefore() ? neededBy : '');
  const openIds = (
    picture?.open ?? [
      ...new Set([
        ...stored,
        ...(neededBy === kept && !opened ? [] : needed.split(' ')),
        // never closed over a line he writes
        ...neededFor(file, line?.spot, false),
      ]),
    ]
  )
    .filter(Boolean)
    .join(' ');
  const open = useMemo(
    // one that is gone, or is a level no more, is not open
    () => new Set(openIds.split(' ').filter((id) => isLevel(file.get(id)))),
    [ file, openIds ],
  );
  const seen = useMemo(() => seenWith(file, open), [ file, open ]);
  /** as he sees them */
  const { parts } = seen;
  /** the part that is shown as picked: the one he writes on comes first */
  const picked = partIn(line?.spot) ?? partIn(target);
  const lit = picked === undefined ? undefined : seen.drawnAs(picked);
  const isAway = (spot: CanvasSpot) =>
    closedOver(file, seen, open, spot) !== undefined;
  const rects = useMemo(() => rectsOf(parts), [ parts ]);
  const boardRects = useMemo(
    () => new Map([ ...rects ].filter(([ id ]) => kindOf(id) === 'board')),
    [ rects ],
  );
  const boards = useBoards(name, boardRects.size > 0);
  const theme = useSystemTheme();
  const { awake, letGo, wake, why } = useAwake(name);
  const routes = useMemo(() => routesOf(parts, rects), [ parts, rects ]);
  const deskRef = useRef<HTMLElement>(null);
  const flowRef = useRef<ReactFlowInstance<PartNode, ArrowEdge>>(undefined);
  /** where the view travels to, or stands: a press that comes on the way counts from there */
  const goalRef = useRef<View>(undefined);
  /** the first view is worked out before anything is drawn, so the drawing never jumps into its place */
  const [ first, setFirst ] = useState<View>();
  /** what the view was last put on: all of the drawing, the selected part, or a place he found himself */
  const shownRef = useRef<'all' | 'awake' | 'part' | 'place'>('all');
  /** his place before he woke a board: he is back there once it is let go */
  const beforeRef = useRef<{ shown: 'all' | 'part' | 'place'; view: View }>(
    undefined,
  );
  const pressRef = useRef<Press>(undefined);
  /** what he did himself to the levels: that one stays where it is and comes into view, or all of the drawing does */
  const didRef = useRef<{ level: string } | 'all'>(undefined);
  /** he had a place of his own when the first of the levels that are open came open, by a press or a link */
  const fromPlaceRef = useRef(false);
  /** what he saw last, for what stands elsewhere now */
  const lastRef = useRef({ file, rects });
  const [ note, setNote ] = useState<{ says: string }>();

  const pick = (id: string | undefined) => {
    // a comment that is open is let go of like a part
    if (id !== selected || talk?.openComment !== undefined)
      leadOn(canvasPath(name, id));
  };
  // an arrow and its words may stand past the outermost part
  const all = useMemo(
    () =>
      boundsOf([
        ...rects.values(),
        ...[ ...routes.values() ].flatMap(({ corners, words }) => [
          ...linesIn(corners),
          ...(words ? [ words ] : []),
        ]),
      ]),
    [ rects, routes ],
  );
  const sizeNow = (): Size => ({
    h: deskRef.current?.clientHeight ?? 1,
    w: deskRef.current?.clientWidth ?? 1,
  });
  const viewNow = (): View | undefined => {
    if (goalRef.current) return goalRef.current;
    const view = flowRef.current?.getViewport();

    return view && { scale: view.zoom, x: view.x, y: view.y };
  };
  const goTo = (view: View | null, ms = glideMs()) => {
    if (!view) return;
    goalRef.current = view;
    flowRef.current?.setViewport(
      { x: view.x, y: view.y, zoom: view.scale },
      { duration: ms },
    );
  };
  const wholeView = () => frameDrawing(all, freeSize());
  /** the window less what stands over it beside the picked part */
  const freeSize = (): Size => {
    const { h, w } = sizeNow();
    if (!props.isCovered) return { h, w };

    return w < NARROW ? { h: h * 0.53, w } : { h, w: w - ABOUT_PX };
  };
  /** the view that shows what is selected; none when it is in sight, or is not there */
  const partView = (from: View | undefined) => {
    if (!target) return null;
    const show = (rect: Rect, least: number) =>
      showPart(
        rect,
        all,
        from,
        freeSize(),
        // pressed on the drawing: he sees it already, so his zoom stays
        from && isInPlace() ? from.scale : least,
      );
    if (!('part' in target)) {
      const point = pointOf(rects, seen, target);

      return point ? show(dotAt(point), READABLE) : null;
    }
    const part = seen.drawnAs(target.part);
    const rect = boxOf(parts, rects, routes, part);
    if (!rect) return null;
    const kind = kindOf(part);
    const whole = fitOf(rect, freeSize());
    // too long to be seen whole: its longest piece, by the middle
    if (kind === 'arrow' && whole < MIN_SCALE) {
      const middle = middleOf(routes.get(part));

      return show(middle ? dotAt(middle) : rect, READABLE);
    }

    // a section and an arrow come as large as the window lets all of them be, their words may stay small
    return show(
      rect,
      kind === 'arrow' || kind === 'section'
        ? Math.min(READABLE, whole)
        : READABLE,
    );
  };
  const openLevel = (id: string) => {
    // nothing would be drawn anew, and the wish would move his view with the next edit
    if (open.has(id)) return;
    didRef.current = { level: id };
    keepOpenLevels(name, drawing, [ ...open, id ]);
  };
  /** closes these, but none over a comment he has open or writes: which one that is */
  const closeLevels = (ids: readonly string[], level?: string) => {
    const isHeld = (id: string) => {
      const left = new Set([ ...open ].filter((one) => one !== id));
      const then = seenWith(file, left);

      return [ opened, line?.spot ].some(
        (spot) => spot && closedOver(file, then, left, spot) !== undefined,
      );
    };
    const held = ids.filter((id) => isHeld(id));
    const left = new Set(
      [ ...open ].filter((id) => !ids.includes(id) || held.includes(id)),
    );
    const [ first ] = held;
    setNote(
      first === undefined
        ? undefined
        : {
            says: `${ file.get(first)?.text || first } stays open: ${ line ? 'you write a comment in it' : 'a comment in it is open' }`,
          },
    );
    if (left.size === open.size) return;
    // the last one closed: he is back at the whole he began with, but for a place he had found himself
    const isWhole =
      level === undefined ||
      (left.size === 0 && !fromPlaceRef.current && !awake);
    didRef.current = isWhole ? 'all' : { level };
    // what he picked goes with it, so the level itself is picked; and no link holds it open any more
    const over =
      selected === undefined
        ? undefined
        : closedOver(file, seenWith(file, left), left, { part: selected });
    // the whole has nothing picked in it, and so no card over it
    if (isWhole && selected !== undefined) leadOn(canvasPath(name));
    else
      leadOn(over === undefined ? location.pathname : canvasPath(name, over));
    keepOpenLevels(name, drawing, left);
  };
  const closeLevel = (id: string) => closeLevels([ id ], id);
  const closeAll = () => {
    // the whole is what he asked for, and no board stands over that
    if (awake) letBoardGo();
    closeLevels([ ...open ]);
    fit();
    // its button rests now, and a key pressed next is for the drawing
    deskRef.current?.focus({ preventScroll: true });
  };
  const fit = (ms?: number) => {
    shownRef.current = 'all';
    goTo(wholeView(), ms);
  };
  const wakeBoard = (id: string) => {
    const board = boards?.[ id ];
    const rect = rects.get(id);
    if (!board || !('file' in board) || !rect || awake?.id === id) return;
    const view = viewNow();
    if (view && shownRef.current !== 'awake')
      beforeRef.current = { shown: shownRef.current, view };
    const sheet = sheetOf(rect, board);
    const image = pictureUrl(name, id, board, theme);
    void wake({ ...board, id, image, sheet }).then((isDone) => {
      if (!isDone) letBoardGo();
    });
    shownRef.current = 'awake';
    goTo(fillView(sheet, freeSize()));
  };
  const letBoardGo = () => {
    letGo();
    const before = beforeRef.current;
    beforeRef.current = undefined;
    // a place he went to meanwhile is his
    if (!before || shownRef.current !== 'awake') return;
    shownRef.current = before.shown;
    // the window may be another size by now: what he had in sight comes back into it
    goTo(
      before.shown === 'all'
        ? wholeView()
        : (before.shown === 'part' && partView(before.view)) || before.view,
    );
  };
  const zoomBy = (factor: number) => {
    const view = viewNow();
    if (!view) return;
    shownRef.current = 'place';
    const { h, w } = sizeNow();
    const scale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, view.scale * factor));
    const ratio = scale / view.scale;
    goTo({
      scale,
      x: w / 2 - (w / 2 - view.x) * ratio,
      y: h / 2 - (h / 2 - view.y) * ratio,
    });
  };

  useInView(name, boardRects, theme, () => ({
    size: sizeNow(),
    view: viewNow(),
  }));

  // a board he is in stays, whatever becomes of the drawing
  const isEmpty = rects.size === 0 && !awake;
  // once all is deleted, what is drawn next may stand anywhere
  const start = useEffectEvent(() => {
    const view = picture ?? partView(undefined);
    shownRef.current = view ? 'part' : 'all';
    setFirst(isEmpty ? undefined : (view ?? wholeView()));
  });
  useLayoutEffect(() => start(), [ isEmpty ]);

  const keepNeeded = useEffectEvent(() => {
    if (neededBy === kept && !opened) return;
    const now = openLevelsNow(name, drawing);
    const more = needed.split(' ').filter((id) => id && !now.includes(id));
    if (!picture && more.length > 0)
      keepOpenLevels(name, drawing, [ ...now, ...more ]);
    setKept(neededBy);
  });
  useEffect(() => keepNeeded(), [ neededBy ]);

  const hasOpen = open.size > 0;
  // before what comes open is brought into view
  useEffect(() => {
    if (hasOpen) fromPlaceRef.current = shownRef.current === 'place';
  }, [ hasOpen ]);

  const hold = useEffectEvent(() => {
    const [ last, did ] = [ lastRef.current, didRef.current ];
    lastRef.current = { file, rects };
    didRef.current = undefined;
    const view = viewNow();
    if (last.rects === rects || !view || picture) return;
    const { h, w } = sizeNow();
    /** the view in which this part, or the one nearest to its middle, stands where it stood */
    const held = (from: View, part?: string) => {
      const id =
        part ??
        holdOf(
          last,
          { file, rects },
          {
            x: (w / 2 - from.x) / from.scale,
            y: (h / 2 - from.y) / from.scale,
          },
        );
      const [ was, now ] = [ last.rects.get(id ?? ''), rects.get(id ?? '') ];

      return was && now && (was.x !== now.x || was.y !== now.y)
        ? {
            scale: from.scale,
            x:     from.x + (was.x - now.x) * from.scale,
            y:     from.y + (was.y - now.y) * from.scale,
          }
        : undefined;
    };
    if (awake) {
      // the board he is in stands over the drawing, where it was; the view he comes back to goes along
      const before = beforeRef.current;
      const isPut =
        !rects.has(awake.id) || isPutElsewhere(last.file, file, awake.id);
      if (before)
        beforeRef.current = {
          // fitted anew it would be another view: the drawing is larger or smaller now
          shown: before.shown === 'all' ? 'place' : before.shown,
          view:  held(before.view, isPut ? undefined : awake.id) ?? before.view,
        };

      return;
    }
    const id = typeof did === 'object' ? did.level : undefined;
    const is = rects.get(id ?? '');
    const next = held(view, id);
    if (next) goTo(next, 0);
    if (did === 'all') return fit();
    if (!did || !is) return;
    shownRef.current = 'part';
    goTo(
      showPart(
        is,
        all,
        viewNow(),
        freeSize(),
        Math.min(READABLE, fitOf(is, freeSize())),
      ),
    );
  });
  useEffect(() => hold(), [ rects ]);
  useEffect(() => {
    if (note === undefined) return;
    const late = setTimeout(() => setNote(undefined), NOTE_MS);

    return () => clearTimeout(late);
  }, [ note ]);

  const show = useEffectEvent(() => {
    const view = partView(viewNow());
    if (!view) return;
    shownRef.current = 'part';
    goTo(view);
  });
  useEffect(() => show(), [ selected, talk?.openComment ]);
  /** the card came over the part he looks at */
  const showBeside = useEffectEvent(() => {
    if (shownRef.current === 'part') show();
  });
  /** it went: the whole has all of the window again */
  const showWhole = useEffectEvent(() => {
    if (shownRef.current === 'all' && !picture) goTo(wholeView());
  });
  useEffect(() => {
    if (props.isCovered) showBeside();
    else showWhole();
  }, [ props.isCovered ]);

  /** the same link once more: a level he closed since opens again */
  const reopen = useEffectEvent(() => {
    const closed = neededFor(file, target, true).filter((id) => !open.has(id));
    const last = closed.at(-1);
    if (last === undefined) return;
    didRef.current = { level: last };
    keepOpenLevels(name, drawing, [ ...open, ...closed ]);
  });
  const refit = useEffectEvent(() => {
    if (picture) return;
    if (shownRef.current === 'all') goTo(wholeView(), 0);
    if (shownRef.current === 'awake' && awake)
      goTo(fillView(awake.sheet, freeSize()), 0);
    // a part he let go of leaves the view where it is, as a place he found himself does
    if (shownRef.current === 'part') goTo(partView(viewNow()), 0);
  });
  useEffect(() => {
    const desk = deskRef.current;
    if (!desk) return;
    const size = new ResizeObserver(() => refit());
    size.observe(desk);
    const again = () => {
      reopen();
      show();
    };
    window.addEventListener(REFRAME_EVENT, again);

    return () => {
      size.disconnect();
      window.removeEventListener(REFRAME_EVENT, again);
    };
  }, []);

  const walk = (way: Way) => {
    if (lit !== undefined && rects.has(lit))
      return pick(partBeside(rects, lit, way) ?? lit);
    const view = viewNow();
    const { h, w } = sizeNow();
    if (view)
      pick(
        partNear(parts, rects, {
          x: (w / 2 - view.x) / view.scale,
          y: (h / 2 - view.y) / view.scale,
        }),
      );
  };
  const pan = (way: Way) => {
    const view = viewNow();
    if (!view) return;
    shownRef.current = 'place';
    const [ x, y ] = STEPS[ way ];
    goTo({ scale: view.scale, x: view.x - x, y: view.y - y });
  };
  const handleKey = useEffectEvent((event: KeyboardEvent) => {
    if (
      event.metaKey ||
      event.ctrlKey ||
      event.altKey ||
      isTyping(event.target)
    )
      return;
    if (isWay(event.key)) {
      event.preventDefault();
      if (event.shiftKey) pan(event.key);
      else walk(event.key);

      return;
    }

    switch (letterOf(event)) {
      case '+':
      case '=':
        return zoomBy(ZOOM_STEP);
      case '-':
      case '_':
        return zoomBy(1 / ZOOM_STEP);
      case 'f':
        return fit();
      case 'x':
      case 'X': {
        if (event.shiftKey) return closeAll();
        const at = picked ?? (target && sectionIn(target));
        const level =
          (at !== undefined &&
            [ ...levelsHolding(file, at), at ].findLast((id) => open.has(id))) ||
          // he is in none: the one he opened last
          [ ...open ].at(-1);
        if (level) closeLevel(level);

        return;
      }
      case 'Enter': {
        // a link or a key that has the focus takes it as its own press
        const isTaken =
          event.target instanceof Element && event.target.closest('a, button');
        const rect = selected === undefined ? undefined : rects.get(selected);
        if (props.onPoint && selected !== undefined && !isTaken) {
          event.preventDefault();
          const box = boxOf(parts, rects, routes, lit ?? selected);

          return box && props.onPoint({ at: box, spot: { part: selected } });
        }
        // closed over what he picked, in another tab maybe: it opens, and what he picked is in sight again.
        // with a comment open nothing is picked, and Enter answers that one
        if (
          selected !== undefined &&
          lit !== undefined &&
          lit !== selected &&
          isLevel(file.get(lit)) &&
          !isTaken
        )
          return openLevel(lit);
        if (selected !== undefined && kindOf(selected) === 'board' && !isTaken)
          return wakeBoard(selected);
        if (isTaken) return;
        if (selected === undefined) return;
        if (!rect)
          return (
            kindOf(selected) === 'arrow' && setNote({ says: NOTHING_INSIDE })
          );
        // in a closed one nothing is seen yet, but where each stands in it is known
        const isClosed = isLevel(file.get(selected)) && !open.has(selected);
        const within = isClosed
          ? seenWith(file, new Set([ ...open, selected ])).parts
          : parts;
        const withinRects = isClosed ? rectsOf(within) : rects;
        const inner = partNear(
          within,
          withinRects,
          withinRects.get(selected) ?? rect,
          selected,
        );
        // said anew each time, so a second press keeps it as long as the first
        if (!inner) return setNote({ says: NOTHING_INSIDE });
        if (isClosed) openLevel(selected);

        return pick(inner);
      }
      case 'Escape': {
        // this one ends the pointing
        if (props.onPoint) return;
        if (awake) return letBoardGo();
        if (selected === undefined && props.onCloseList)
          return props.onCloseList();
        const part = selected === undefined ? undefined : file.get(selected);

        return pick(isPlaced(part) ? part.in : undefined);
      }
      default:
    }
  });
  useEffect(() => {
    const listen = (event: KeyboardEvent) => handleKey(event);
    window.addEventListener('keydown', listen);

    return () => window.removeEventListener('keydown', listen);
  }, []);

  // the library takes a hand that shakes by one px for a drag; its own click never comes then
  const handlePress = (event: PointerEvent) => {
    const id = idAt(event.target);
    // a press on the drawing stops a view that travels, and no move tells of it
    if (id !== ELSEWHERE) {
      goalRef.current = undefined;
      leaveLine();
    }
    // a second finger is a pinch
    pressRef.current =
      event.button === 0 && event.isPrimary
        ? {
            id,
            isOnFold:
              event.target instanceof Element &&
              event.target.closest('[data-fold]') !== null,
            isOnTitle:
              event.target instanceof Element &&
              event.target.closest('.part-section > span, .part-closed') !==
                null,
            shown: shownRef.current,
            x:     event.clientX,
            y:     event.clientY,
          }
        : undefined;
  };
  const handleRelease = (event: PointerEvent) => {
    const press = pressRef.current;
    pressRef.current = undefined;
    if (!press || press.id === ELSEWHERE) return;
    const moved = Math.hypot(event.clientX - press.x, event.clientY - press.y);
    if (moved > CLICK_SLOP) return;
    // a hand that shook moved the drawing by a px or two: that is no place he went to
    shownRef.current = press.shown;
    if (!props.onPoint) {
      if (awake) {
        if (press.id === awake.id) return;
        letBoardGo();
        // beside it is no part: he only leaves the board
        if (press.id === undefined) return;
      }

      if (press.isOnFold && press.id !== undefined) return closeLevel(press.id);
      if (
        press.id !== undefined &&
        isLevel(file.get(press.id)) &&
        !open.has(press.id)
      )
        openLevel(press.id);

      return pick(press.id);
    }
    const point = flowRef.current?.screenToFlowPosition(press);
    if (point)
      props.onPoint({
        at:   point,
        spot: spotAt(rects, seen, point, press.id, press.isOnTitle),
      });
  };
  /** one notch of a wheel has a start and no move after it, a long drag has moves long after its start */
  const handleMove = (event: unknown) => {
    // a glide of ours has no event
    if (!event) return;
    shownRef.current = 'place';
    goalRef.current = undefined;
  };
  const hasLevels = useMemo(() => [ ...file.values() ].some(isLevel), [ file ]);
  /** what he will see in each once it is open */
  const holds = useMemo(() => {
    const held = Map.groupBy(file.values(), (part) =>
      isPlaced(part) ? part.in : undefined,
    );

    return new Map(
      [ ...file ].flatMap(([ id, part ]) =>
        isLevel(part) ? [ [ id, held.get(id)?.length ?? 0 ] as const ] : [],
      ),
    );
  }, [ file ]);
  /** the open comments that are away in each closed level */
  const said = useMemo(() => {
    const counts = new Map<string, number>();

    for (const { place, spot, state } of talk?.comments ?? []) {
      const level =
        state === 'open' && place.is === 'here' && spot
          ? closedOver(file, seen, open, spot)
          : undefined;
      if (level !== undefined) counts.set(level, (counts.get(level) ?? 0) + 1);
    }

    return counts;
  }, [ file, open, seen, talk?.comments ]);
  const nodes = useMemo(
    () =>
      [ ...rects ].flatMap(([ id, rect ]): PartNode[] => {
        const part = parts.get(id);
        if (!isPlaced(part)) return [];
        const kind = kindOf(id);
        const isSelected = id === lit;
        const isAwake = id === awake?.id;
        const image =
          kind === 'board'
            ? pictureUrl(name, id, boards?.[ id ], theme)
            : undefined;
        const board = boards?.[ id ];
        const gone =
          board && 'why' in board && board.since !== undefined
            ? dayOf(board.since)
            : undefined;
        const isTop = hasLevels && part.in === undefined;
        const level = isLevel(part)
          ? {
              isOpen: open.has(id),
              says:   saysHeld(holds.get(id) ?? 0, said.get(id) ?? 0),
            }
          : undefined;
        const zIndex =
          kind === 'section'
            ? depthOf(parts, id)
            : isSelected
              ? OVER_ALL
              : OVER_ARROWS;

        return [
          sameNode(
            part,
            [ id, rect, isSelected, zIndex, image, isAwake, gone, isTop, level ],
            () => ({
              data:     { gone, image, isSelected, isTop, level, part },
              height:   rect.h,
              id,
              position: { x: rect.x, y: rect.y },
              // the board itself stands in its place
              style:    isAwake ? { visibility: 'hidden' } : {},
              type:     kind,
              width:    rect.w,
              zIndex,
            }),
          ),
        ];
      }),
    [
      awake?.id,
      boards,
      hasLevels,
      holds,
      lit,
      name,
      open,
      parts,
      rects,
      said,
      theme,
    ],
  );
  const edges = useMemo(() => {
    // one with an end that is not there is named beside the drawing
    return [ ...routes ].flatMap(([ id, route ]): ArrowEdge[] => {
      const arrow = parts.get(id);
      if (!arrow || !isArrow(arrow)) return [];
      const isSelected = id === lit;
      const isLit = isSelected || arrow.from === lit || arrow.to === lit;

      return [
        sameEdge(arrow, [ id, route, isLit, isSelected ], () => ({
          data: {
            arrow,
            isLit,
            isSelected,
            route,
            z: isLit ? OVER_ALL + 1 : OVER_ARROWS + 1,
          },
          id,
          source: arrow.from,
          target: arrow.to,
          type:   'arrow',
          zIndex: isLit ? ARROWS + 1 : ARROWS,
        })),
      ];
    });
  }, [ lit, parts, routes ]);
  const barId = awake?.id ?? selected;
  const barRect = awake?.sheet ?? rects.get(selected ?? '');
  const barJSX =
    barId !== undefined &&
    barRect &&
    (awake || boards?.[ barId ]) &&
    !picture &&
    !line &&
    !props.onPoint ? (
      <BoardBar
        board = { boards?.[ barId ] }
        isAwake = { awake !== undefined }
        isCovered = { props.isCovered === true }
        rect = { barRect }
        why = { why?.id === barId ? why.says : undefined }
        from = {{
          canvas: name,
          comments:
            talk?.comments.filter(
              ({ spot, state }) => partIn(spot) === barId && state === 'open',
            ).length ?? 0,
          part: barId,
        }}
        onLetGo = { letBoardGo }
        onWake = { () => wakeBoard(barId) }
      />
    ) : null;
  const isDrawn = usePictureDrawn(
    picture &&
      isPictured(
        // one outside of it is not asked for, so its picture may never come
        idsInView(boardRects, picture, { h: innerHeight, w: innerWidth }),
        boards,
        theme,
      )
      ? edges.length
      : undefined,
    picture !== undefined,
  );

  return (
    // one stop for the Tab key, and its own keys from there
    // oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions
    <section
      ref = { deskRef }
      data-drawing
      aria-label = { `${ name }, a drawing` }
      className = 'drawing absolute inset-0 -outline-offset-2 outline-ring not-focus-visible:outline-none focus-visible:outline-2'
      data-picture = { isDrawn ? 'drawn' : undefined }
      data-pointing = { props.onPoint ? '' : undefined }
      role = 'application'
      // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex
      tabIndex = { 0 }
      // Tab leads to the part that is read first
      onKeyUp = { (event) => {
        if (event.key !== 'Tab' || event.target !== event.currentTarget) return;
        // on the way from one tab of the browser to the next
        if (event.altKey || event.ctrlKey || event.metaKey) return;
        // a comment he reads or writes stays, on a spot that is no part too
        const isBusy = awake || line || talk?.openComment !== undefined;
        if (lit === undefined && !isBusy && !props.onPoint)
          pick(partRead(parts, rects));
      } }
      onPointerDown = { handlePress }
      onPointerUp = { handleRelease }>
      <Heads />
      { first ? (
        <ReactFlow
          disableKeyboardA11y
          panOnScroll
          connectionMode = { ConnectionMode.Loose }
          defaultViewport = {{ x: first.x, y: first.y, zoom: first.scale }}
          deleteKeyCode = { null }
          edges = { edges }
          edgesFocusable = { false }
          edgeTypes = { edgeTypes }
          elementsSelectable = { false }
          maxZoom = { MAX_SCALE }
          minZoom = { MIN_SCALE }
          multiSelectionKeyCode = { null }
          nodes = { nodes }
          nodesConnectable = { false }
          nodesDraggable = { false }
          nodesFocusable = { false }
          nodeTypes = { nodeTypes }
          panActivationKeyCode = { null }
          panOnScrollSpeed = { 1 }
          proOptions = {{ hideAttribution: picture !== undefined }}
          selectionKeyCode = { null }
          zIndexMode = 'manual'
          zoomOnDoubleClick = { false }
          onInit = { (flow) => {
            flowRef.current = flow;
            goalRef.current = undefined;
          } }
          onMove = { handleMove }
          onMoveStart = { handleMove }>
          <Background color = 'var(--desk-dot)' gap = { 22 } size = { 2.2 } />
          { talk ? (
            <Marks
              comments = { talk.comments }
              home = { canvasHome(name) }
              isAway = { isAway }
              open = { open }
              openComment = { talk.openComment }
              rects = { rects }
              routes = { routes }
              seen = { seen }
            />
          ) : null }
          { awake ? (
            <AwakeSheet
              key = { awake.id }
              awake = { awake }
              canPress = { !props.onPoint }
              onEscape = { letBoardGo }
            />
          ) : null }
          { barJSX }
          { line ? <LineHolder at = { line.at }>{ line.node }</LineHolder> : null }
          { picture ? null : (
            <ZoomBar
              canClose = { hasLevels ? open.size > 0 : undefined }
              onCloseAll = { closeAll }
              onFit = { () => fit() }
              onZoom = { (isIn) => zoomBy(isIn ? ZOOM_STEP : 1 / ZOOM_STEP) }
            />
          ) }
        </ReactFlow>
      ) : (
        <p className = 'absolute inset-0 grid place-items-center p-6 text-sm text-desk-ink'>
          nothing is drawn here yet
        </p>
      ) }
      { note === undefined ? null : (
        <output className = 'slab absolute bottom-20 left-1/2 z-20 w-max max-w-[calc(100%-1.5rem)] -translate-x-1/2 rounded-xl px-3.5 py-2.5 text-sm wrap-anywhere'>
          { note.says }
        </output>
      ) }
      <p aria-live = 'polite' className = 'sr-only'>
        { awake
          ? `${ awake.title } is awake, Esc lets it go`
          : lit === undefined
            ? ''
            : nameOf(parts, lit) }
      </p>
    </section>
  );
};

/** the library draws the arrows after it measured the parts, and the letters come last: a picture waits for both */
const usePictureDrawn = (arrows: number | undefined, isAsked: boolean) => {
  const [ isDrawn, setIsDrawn ] = useState(false);
  useEffect(() => {
    if (!isAsked) return;
    // the picture of a board may never come
    const late = setTimeout(() => setIsDrawn(true), LONGEST_MS);

    return () => clearTimeout(late);
  }, [ isAsked ]);
  useEffect(() => {
    if (arrows === undefined) return;
    let frame = 0;
    const look = () => {
      if (document.querySelectorAll('.react-flow__edge').length < arrows)
        frame = requestAnimationFrame(look);
      else
        void Promise.all([
          document.fonts.ready,
          ...[ ...document.images ].map((image) =>
            image.decode().catch(() => undefined),
          ),
        ]).then(() => {
          frame = requestAnimationFrame(() => setIsDrawn(true));
        });
    };
    frame = requestAnimationFrame(look);

    return () => cancelAnimationFrame(frame);
  }, [ arrows ]);

  return isDrawn;
};

/** a call of the browser that waits for it ends after 20 s, and began before this page did */
const LONGEST_MS = 15_000;
/** each of these boards that is there has the picture of this theme */
const isPictured = (
  ids: readonly string[],
  boards: Readonly<Record<string, BoardOnCanvas>> | undefined,
  theme: Theme,
) =>
  ids.length === 0 ||
  (boards !== undefined &&
    ids.every((id) => {
      const board = boards[ id ];

      return !board || 'why' in board || board.pictures[ theme ] !== undefined;
    }));

/**
 * What was made of a part last time, while all it was made from is the same: an
 * edit of one part among thousands then draws that one anew and no other. A read
 * of the canvas keeps the object of every part that did not change.
 */
const keepSame = <Made,>() => {
  const made = new WeakMap<CanvasPart, { from: string; made: Made }>();

  return (part: CanvasPart, from: readonly unknown[], make: () => Made) => {
    const now = JSON.stringify(from);
    const last = made.get(part);
    if (last?.from === now) return last.made;
    const next = make();
    made.set(part, { from: now, made: next });

    return next;
  };
};
const sameNode = keepSame<PartNode>();
const sameEdge = keepSame<ArrowEdge>();

/** the part or the arrow under a press; none on the bare desk */
const idAt = (target: EventTarget) => {
  if (
    !(target instanceof Element) ||
    !target.closest('.react-flow__renderer') ||
    target.closest('[data-bubble]')
  )
    return ELSEWHERE;

  return target.closest<HTMLElement>('[data-id]')?.dataset.id;
};
/** on the zoom bar or a comment's mark, say: no press on the drawing */
const ELSEWHERE = '';

/** an arrow is as large as its way and what it joins */
const boxOf = (
  parts: Parts,
  rects: ReadonlyMap<string, Rect>,
  routes: ReadonlyMap<string, Route>,
  id: string,
) => {
  const part = parts.get(id);
  if (!part || !isArrow(part)) return rects.get(id);
  const route = routes.get(id);

  return (
    route &&
    boundsOf([
      ...linesIn(route.corners),
      ...[ part.from, part.to ].flatMap((end) => rects.get(end) ?? []),
    ])
  );
};

/** the view travels fast enough to be followed and never waited for */
const glideMs = () =>
  matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 200;

/** the card with more about a part and its air, in screen px; in a narrow window it stands below */
const ABOUT_PX = 336;
const NARROW = 768;

/** words of 14 px are 12 px on screen */
const READABLE = 12 / 14;
const ZOOM_STEP = 1.25;
/** a press that moved this far, in screen px, is still a click */
const CLICK_SLOP = 4;

/** sections lie lowest, each over the one around it; then the arrows, then the parts */
const ARROWS = 1000;
const OVER_ARROWS = 2000;
const OVER_ALL = 3000;

const PAN_PX = 120;
const NOTHING_INSIDE = 'nothing inside';
const STEPS: Record<Way, readonly [number, number]> = {
  ArrowDown:  [ 0, PAN_PX ],
  ArrowLeft:  [ -PAN_PX, 0 ],
  ArrowRight: [ PAN_PX, 0 ],
  ArrowUp:    [ 0, -PAN_PX ],
};
const isWay = (key: string): key is Way => key in STEPS;

const partIn = (spot: CanvasSpot | undefined) =>
  spot && 'part' in spot ? spot.part : undefined;
const sectionIn = (spot: CanvasSpot) => ('part' in spot ? undefined : spot.in);
const dotAt = ({ x, y }: Point): Rect => ({ h: 1, w: 1, x, y });

/** how much a closed level holds, on its tile */
const saysHeld = (parts: number, comments: number) =>
  [
    parts === 0 ? 'empty' : `${ parts } ${ parts === 1 ? 'part' : 'parts' }`,
    ...(comments === 0
      ? []
      : [ `${ comments } ${ comments === 1 ? 'comment' : 'comments' }` ]),
  ].join(', ');
/** long enough to be read */
const NOTE_MS = 5000;

/** what a press means a comment for: a section is its title, and the room in it is an empty spot of it */
const spotAt = (
  rects: ReadonlyMap<string, Rect>,
  seen: Seen,
  { x, y }: Point,
  id: string | undefined,
  isOnTitle: boolean,
): CanvasSpot => {
  const section =
    id !== undefined && kindOf(id) === 'section' && !isOnTitle ? id : undefined;
  if (id !== undefined && section === undefined) return { part: id };
  const corner = section === undefined ? undefined : rects.get(section);
  const pressed: [number, number] = [
    x - (corner?.x ?? 0),
    y - (corner?.y ?? 0),
  ];
  const exact = seen.fileAt(section, pressed);
  const near: typeof exact = [ Math.round(exact[ 0 ]), Math.round(exact[ 1 ]) ];
  const back = seen.seenAt(section, near);
  // the last px before what stands aside is still on this side of it
  const whole = (axis: 0 | 1) =>
    Math.abs(back[ axis ] - pressed[ axis ]) > 1
      ? Math.floor(exact[ axis ])
      : near[ axis ];

  return {
    at: [ whole(0), whole(1) ],
    ...(section === undefined ? {} : { in: section }),
  };
};

type Press =
  | {
      id:        string | undefined;
      /** the key of an open level that closes it */
      isOnFold:  boolean;
      isOnTitle: boolean;
      /** what the view was on before it */
      shown:     'all' | 'awake' | 'part' | 'place';
      x:         number;
      y:         number;
    }
  | undefined;

/** what he means with a press of the comment pointer, and where that was on the canvas */
export interface Pointed {
  at:   Point;
  spot: CanvasSpot;
}

interface DrawingProps {
  /** which of the drawings that had this name it is */
  drawing:      number;
  /** more about the picked part stands over it */
  isCovered?:   boolean;
  /** the line he writes a new comment in */
  line?:        (Pointed & { node: ReactNode }) | undefined;
  name:         string;
  /** Esc puts the list beside it away, once nothing is picked; none while it is away */
  onCloseList?: (() => void) | undefined;
  /** the comment pointer is on: a press means a spot, and picks nothing */
  onPoint?:     ((pointed: Pointed) => void) | undefined;
  parts:        Readonly<Record<string, CanvasPart>>;
  /** where a picture needs it: nothing but the drawing then, and it says when it is all there */
  picture?:     PictureView | undefined;
  /** the part the path names, which may be gone */
  selected?:    string | undefined;
  /** what is said on it; a picture is free of it */
  talk?: {
    comments:    readonly CommentView[];
    openComment: number | undefined;
  };
}
