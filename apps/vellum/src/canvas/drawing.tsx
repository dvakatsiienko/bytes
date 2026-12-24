import {
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { CSSProperties, MouseEvent, PointerEvent, ReactNode } from 'react';
import type { ReactFlowInstance } from '@xyflow/react';
import { Background, ConnectionMode, Position, ReactFlow } from '@xyflow/react';

import {
  goneWith,
  holdWithout,
  MOST_PARTS,
  seenWith,
} from '../../layout/index.ts';
import type { Hold, Seen, Stop } from '../../layout/index.ts';
import type {
  BoardOnCanvas,
  CanvasPart,
  CanvasSpot,
  CanvasView,
  CommentView,
  PictureView,
  Side,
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
import { editDrawing, useBoards } from '@/canvas/client.ts';
import { canHold } from '@/canvas/hand.ts';
import type { Hand, Held } from '@/canvas/hand.ts';
import { HeldPlace } from '@/canvas/held-place';
import { LineHolder, Marks } from '@/canvas/marks';
import {
  keepOpenLevels,
  openLevelsNow,
  useOpenLevels,
} from '@/canvas/open-levels.ts';
import type { ArrowEdge, PartNode } from '@/canvas/parts';
import { edgeTypes, Heads, nodeTypes } from '@/canvas/parts';
import type { Parts, Point } from '@/canvas/place.ts';
import {
  boxOf,
  closedOver,
  depthOf,
  levelsHolding,
  nameOf,
  neededFor,
  partBeside,
  partNear,
  partRead,
  pointOf,
} from '@/canvas/place.ts';
import { CURSORS, SizeHandles } from '@/canvas/size-handles';
import { SLOP, useHand } from '@/canvas/use-hand.ts';
import { useHold } from '@/canvas/use-hold.ts';
import type { Drawn, Looking, Scene, Shown, ViewEvent } from '@/canvas/view.ts';
import {
  drawnWith,
  firstLook,
  holdsOf,
  isWholeAgain,
  lookAfter,
  targetIn,
} from '@/canvas/view.ts';
import { ZoomBar } from '@/canvas/zoom-bar';
import { dayOf } from '@/clock';
import type { Rect, Size, View } from '@/geometry';
import { MAX_SCALE, MIN_SCALE } from '@/geometry';
import type { Way } from '@/keys';
import { useKeys } from '@/keys';
import type { Reframe } from '@/nav';
import {
  isByLink,
  isInPlace,
  isSeenBefore,
  leadOn,
  leaveLine,
  REFRAME_EVENT,
} from '@/nav';

/**
 * A drawing to look at: pan, zoom, and one part of it selected, which the path
 * says, or one comment open on what it is about. What his hand moves goes out as an edit of his. What
 * an agent changes shows while he looks, and his place, zoom and part stay.
 */
export const Drawing = (props: DrawingProps) => {
  const { drawing, line, name, picture, selected, talk, unsaved } = props;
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
  /** how all of it stood aside for the open levels when he put a part somewhere: nothing else moves for that */
  const [ still, setStill ] = useState<{ hold: Hold; openIds: string }>();
  // it lasts until a level opens or closes, and the same ones open again are no reason to have it back
  if (still && still.openIds !== openIds) setStill(undefined);
  const hold = still?.openIds === openIds ? still.hold : undefined;
  /** as he sees it */
  const [ inHand, setInHand ] = useState<Hand>();
  const isInHand = inHand !== undefined;
  const drawn = useMemo(
    () => drawnWith(file, open, hold, isInHand),
    [ file, hold, isInHand, open ],
  );
  const { parts, rects, routes, seen } = drawn;
  /** the part that is shown as picked: the one he writes on comes first */
  const picked = partIn(line?.spot) ?? partIn(target);
  const lit = picked === undefined ? undefined : seen.drawnAs(picked);
  const isAway = (spot: CanvasSpot) =>
    closedOver(file, seen, open, spot) !== undefined;
  const boardRects = useMemo(
    () => new Map([ ...rects ].filter(([ id ]) => kindOf(id) === 'board')),
    [ rects ],
  );
  const boards = useBoards(name, boardRects.size > 0);
  const theme = useSystemTheme();
  const { awake, letGo, wake, why } = useAwake(name);
  const deskRef = useRef<HTMLElement>(null);
  const flowRef = useRef<ReactFlowInstance<PartNode, ArrowEdge>>(undefined);
  const lookingRef = useRef<Looking>(undefined);
  /** the first view is worked out before anything is drawn, so the drawing never jumps into its place */
  const [ first, setFirst ] = useState<View>();
  const pressRef = useRef<Press>(undefined);
  const [ note, setNote ] = useState<{
    /** what it is said of: a part he picked, or the comment that is open; none for one that is gone */
    of?:  string;
    says: string;
  }>();

  /** `isInHand`: he put it there himself, so his zoom stays */
  const pick = (id: string | undefined, isInHand = false) => {
    // said of what he was on
    setNote(undefined);
    // a comment that is open is let go of like a part
    if (id !== selected || talk?.openComment !== undefined)
      leadOn(canvasPath(name, id), isInHand);
  };
  const sizeNow = (): Size => ({
    h: deskRef.current?.clientHeight ?? 1,
    w: deskRef.current?.clientWidth ?? 1,
  });
  const viewNow = (): View | undefined => {
    const view = flowRef.current?.getViewport();

    return (
      lookingRef.current?.goal ??
      (view && { scale: view.zoom, x: view.x, y: view.y })
    );
  };
  const sceneWith = (levels: ReadonlySet<string>): Scene => {
    const made = levels === open ? drawn : drawnWith(file, levels);
    const size = sizeNow();
    const free = !props.isCovered
      ? size
      : size.w < NARROW
        ? { h: size.h * 0.53, w: size.w }
        : { h: size.h, w: size.w - ABOUT_PX };

    return {
      all:     made.all,
      drawing,
      file,
      free,
      hasOpen: levels.size > 0,
      holds:   holdsOf(file, made.seen, line?.spot ?? target),
      rects:   made.rects,
      size,
      target:  targetIn(made, target, free),
    };
  };
  /** what happened to the view: `lookAfter` alone says where it goes */
  const tell = (event: ViewEvent, levels: ReadonlySet<string> = open) => {
    const at = viewNow();
    if (!lookingRef.current || !at || picture) return;
    const { looking, moves } = lookAfter(
      lookingRef.current,
      event,
      sceneWith(levels),
      at,
    );
    lookingRef.current = looking;

    for (const { isGlide, view } of moves)
      flowRef.current?.setViewport(
        { x: view.x, y: view.y, zoom: view.scale },
        { duration: isGlide ? glideMs() : 0 },
      );
  };
  const openLevels = (ids: readonly string[]) => {
    const more = ids.filter((id) => !open.has(id));
    const last = more.at(-1);
    if (last === undefined) return open;
    const levels = new Set([ ...open, ...more ]);
    tell({ is: 'opens', level: last }, levels);
    keepOpenLevels(name, drawing, levels);

    return levels;
  };
  const openLevel = (id: string) => openLevels([ id ]);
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
            of:   `comment ${ talk?.openComment }`,
            says: `${ file.get(first)?.text || first } stays open: ${ line ? 'you write a comment in it' : 'a comment in it is open' }`,
          },
    );
    if (left.size === open.size) return open;
    const isWhole =
      level === undefined ||
      (lookingRef.current !== undefined &&
        isWholeAgain(lookingRef.current, { hasOpen: left.size > 0 }));
    tell({ is: 'closes', level: isWhole ? undefined : level }, left);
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

    return left;
  };
  const closeLevel = (id: string) => closeLevels([ id ], id);
  const closeAll = () => {
    // the whole is what he asked for, and no board stands over that
    if (awake) letBoardGo();
    tell({ is: 'fits' }, closeLevels([ ...open ]));
    // its button rests now, and a key pressed next is for the drawing
    deskRef.current?.focus({ preventScroll: true });
  };
  const wakeBoard = (id: string) => {
    const board = boards?.[ id ];
    const rect = rects.get(id);
    if (!board || !('file' in board) || !rect || awake?.id === id) return;
    const sheet = sheetOf(rect, board);
    const image = pictureUrl(name, id, board, theme);
    void wake({ ...board, id, image, sheet }).then((isDone) => {
      if (!isDone) letBoardGoRef.current();
    });
    tell({ board: { id, sheet }, is: 'wakes' });
  };
  const letBoardGo = (levels = open) => {
    letGo();
    tell({ is: 'leaves' }, levels);
  };
  // a wake can fail after the drawing changed, and the view is to know the one that is there then
  const letBoardGoRef = useRef(letBoardGo);
  useLayoutEffect(() => {
    letBoardGoRef.current = letBoardGo;
  });
  // the browser may bring this very page back, and then no board runs and the view knows it
  useEffect(() => {
    const handleLeave = () => letBoardGoRef.current();
    window.addEventListener('pagehide', handleLeave);

    return () => window.removeEventListener('pagehide', handleLeave);
  }, []);
  const zoom = (isIn: boolean) => tell({ is: 'zooms', isIn });

  useInView(name, boardRects, theme, () => ({
    size: sizeNow(),
    view: viewNow(),
  }));

  // a board he is in stays, whatever becomes of the drawing
  const isEmpty = rects.size === 0 && !awake;
  // once all is deleted, what is drawn next may stand anywhere
  const start = useEffectEvent(() => {
    const { looking, view } = firstLook(sceneWith(open), isInPlace(), picture);
    lookingRef.current = isEmpty ? undefined : looking;
    setFirst(isEmpty ? undefined : view);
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

  const redraw = useEffectEvent(() => tell({ is: 'drawn' }));
  // before it is painted: what he looks at stays where it was
  useLayoutEffect(() => redraw(), [ drawing, rects ]);
  useEffect(() => {
    if (note === undefined) return;
    const late = setTimeout(() => setNote(undefined), NOTE_MS);

    return () => clearTimeout(late);
  }, [ note ]);

  /** what he has just put somewhere, until the view was told */
  const putRef = useRef<string>(undefined);
  const show = useEffectEvent((inPlace: boolean) => {
    const isPut = selected !== undefined && putRef.current === selected;
    tell({ is: 'shows', isInPlace: inPlace, isPut });
    if (isPut) putRef.current = undefined;
  });
  useEffect(() => show(isInPlace()), [ selected, talk?.openComment ]);
  const cover = useEffectEvent((isCovered: boolean) =>
    tell({ is: 'covers', isCovered }),
  );
  useEffect(() => cover(props.isCovered === true), [ props.isCovered ]);

  /** the same link once more: a level he closed since opens again */
  const reopen = useEffectEvent((inPlace: boolean) =>
    tell(
      { is: 'shows', isInPlace: inPlace },
      openLevels(neededFor(file, target, true)),
    ),
  );
  const refit = useEffectEvent(() => tell({ is: 'sizes' }));
  useEffect(() => {
    const desk = deskRef.current;
    if (!desk) return;
    const size = new ResizeObserver(() => refit());
    size.observe(desk);
    const again = (event: Event) => {
      reopen((event as CustomEvent<Reframe>).detail.isInPlace);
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
  const pan = (way: Way) => tell({ is: 'pans', way });
  const closeOne = () => {
    const at = picked ?? (target && sectionIn(target));
    const level =
      (at !== undefined &&
        [ ...levelsHolding(file, at), at ].findLast((id) => open.has(id))) ||
      // he is in none: the one he opened last
      [ ...open ].at(-1);
    if (level) closeLevel(level);
  };
  const goIn = () => {
    if (selected === undefined) return;
    // in a closed one nothing is seen yet, but where each stands in it is known
    const isClosed = isLevel(file.get(selected)) && !open.has(selected);
    const within = isClosed
      ? drawnWith(file, new Set([ ...open, selected ]))
      : drawn;
    const rect = within.rects.get(selected);
    const inner = rect && partNear(within.parts, within.rects, rect, selected);
    // said anew each time, so a second press keeps it as long as the first
    if (!inner)
      return (
        selected in props.parts &&
        setNote({ of: selected, says: NOTHING_INSIDE })
      );
    if (isClosed) openLevel(selected);
    pick(inner);
  };
  const stepOut = () => {
    const part = selected === undefined ? undefined : file.get(selected);
    pick(isPlaced(part) ? part.in : undefined);
  };
  /** the corner of what a spot is on, now */
  const cornerOf = (
    spot: CanvasSpot,
    now: Pick<Drawn, 'rects' | 'routes'> = drawn,
  ): Point | undefined =>
    'part' in spot
      ? boxOf(parts, now.rects, now.routes, seen.drawnAs(spot.part))
      : pointOf(now.rects, seen, spot);
  const point = (at: Point, spot: CanvasSpot) => {
    const corner = cornerOf(spot) ?? at;
    props.onPoint?.({
      at,
      off: { x: at.x - corner.x, y: at.y - corner.y },
      spot,
    });
  };
  const pointAtPicked = () => {
    if (selected === undefined) return;
    const at = boxOf(parts, rects, routes, lit ?? selected);
    if (at) point({ x: at.x, y: at.y }, { part: selected });
  };
  // closed over what he picked, in another tab maybe
  const isCovered =
    lit !== undefined && lit !== selected && isLevel(file.get(lit));
  const saysClosed = (level: string) =>
    `${ titleOf(file, level) } is closed and takes nothing: open it first`;
  const handlePut = (held: Held) => {
    if (held.closed) {
      pick(held.id, true);

      return setNote({ of: held.id, says: saysClosed(held.closed) });
    }
    if (held.isPut) {
      if (openIds) setStill({ hold: held.hold, openIds });
      editDrawing(
        name,
        held.resize
          ? {
              does: 'resize',
              part: held.id,
              side: held.resize.side,
              size: held.resize.size,
              ...(held.resize.isEven && { isEven: true }),
            }
          : { at: held.at, does: 'move', in: held.in, part: held.id },
        endWith(),
      );
    }
    putRef.current = held.id;
    pick(held.id, true);
    const full = held.isPut && !held.resize && fullIn(file, held);
    if (held.resize?.stop)
      setNote({ of: held.id, says: STOPS[ held.resize.stop ] });
    else if (full) setNote({ of: held.id, says: full });
    setPut({});
  };
  const shapes = useMemo(
    () =>
      new Map(
        Object.entries(boards ?? {}).flatMap(([ id, board ]) => {
          const part = file.get(id);

          return part && 'board' in part && 'file' in board
            ? [ [ part.board, [ board.w, board.h ]] as const ]
            : [];
        }),
      ),
    [ boards, file ],
  );
  const hand = useHand({
    drawing,
    drawn,
    file,
    hand:    inHand,
    onPut:   handlePut,
    open,
    setHand: (next) => {
      // what was said of the last drop is over
      if (next) setNote(undefined);
      setInHand(next);
    },
    shapes,
    toCanvas: (at) =>
      flowRef.current?.screenToFlowPosition(at, { snapToGrid: false }),
  });
  const { held, moved } = hand;
  const chosen = selected === undefined ? undefined : file.get(selected);
  /** a level is as large as its title closed, and as what it holds open */
  const canSize =
    isPlaced(chosen) &&
    !isLevel(chosen) &&
    lit === selected &&
    !awake &&
    !picture;
  const { endWith } = useHold(name, held?.id, (part) => {
    hand.putBack();
    setNote({ of: part, says: 'another window of yours holds it' });
  });
  /** as it is drawn, with the part he holds under his hand */
  const [ rectsNow, routesNow ] = useMemo(
    () =>
      moved
        ? [
            new Map([ ...rects, ...moved.rects ]),
            new Map([ ...routes, ...moved.routes ]),
          ]
        : [ rects, routes ],
    [ moved, rects, routes ],
  );
  const nudge = (way: Way) => {
    if (selected !== undefined && isPlaced(file.get(selected)))
      hand.nudge(selected, way);
  };
  const stretch = (way: Way) => {
    if (canSize && selected !== undefined) hand.stretch(selected, way);
  };
  const remove = () => {
    if (selected === undefined || !file.has(selected)) return;
    const arrows = seen.bundles.get(seen.drawnAs(selected))?.length ?? 1;
    if (arrows > 1)
      return setNote({
        of:   selected,
        says: `${ arrows } arrows run as one here: open the part they lead into to delete one`,
      });
    if (openIds)
      setStill({ hold: holdWithout(file, open, selected, seen), openIds });
    editDrawing(name, { does: 'delete', part: selected });
    pick(undefined);
    setNote({ says: saysGone(file, selected) });
  };
  const step = (does: 'redo' | 'undo') => {
    // «⌘Z brings it back» is over once it does
    setNote(undefined);
    editDrawing(name, { does });
  };
  const [ put, setPut ] = useState<object>();
  // its place may be outside of his window
  const showPut = useEffectEvent(() => {
    if (putRef.current !== undefined) show(true);
  });
  useEffect(() => showPut(), [ put ]);

  useKeys('drawing', {
    does: {
      closeAll,
      closeOne,
      fit:      () => tell({ is: 'fits' }),
      goIn,
      letBoardGo,
      nudge,
      openOver: () => lit !== undefined && openLevel(lit),
      pan,
      pointAtPicked,
      putBack:  hand.putBack,
      redo:     () => step('redo'),
      remove,
      stepOut,
      stretch,
      undo:     () => step('undo'),
      wake:     () => selected !== undefined && wakeBoard(selected),
      walk,
      zoom,
    },
    is: {
      isAwake:   awake !== undefined,
      isHolding: held !== undefined,
      picked:
        selected === undefined
          ? undefined
          : isCovered
            ? 'covered'
            : kindOf(selected) === 'board'
              ? 'board'
              : 'part',
    },
  });

  // the library takes a hand that shakes by one px for a drag; its own click never comes then
  const handlePress = (event: PointerEvent) => {
    const side =
      event.target instanceof Element
        ? event.target.closest<HTMLElement>('[data-size]')?.dataset.size
        : undefined;
    // far out its handles lie over the parts beside it: a press alone means that one
    const under = side && partUnder(event);
    const isBeside =
      under &&
      (kindOf(under) === 'section'
        ? isLevel(file.get(under)) && !open.has(under)
        : kindOf(under) !== 'arrow');
    const id = side ? (isBeside ? under : selected) : idAt(event.target);
    // no move tells of it
    const shown = lookingRef.current?.shown ?? 'all';
    if (id !== ELSEWHERE) {
      tell({ is: 'presses' });
      leaveLine();
    }
    const isOnFold =
      event.target instanceof Element &&
      event.target.closest('[data-fold]') !== null;
    const isOnTitle =
      event.target instanceof Element &&
      event.target.closest('.part-section > span, .part-closed') !== null;
    const isOnEdge =
      event.target instanceof Element &&
      event.target.closest('[data-edge]') !== null;
    const isHeld =
      !!id &&
      !props.onPoint &&
      !picture &&
      // a finger pans, and ⌃ with a press is the browser's menu
      event.pointerType !== 'touch' &&
      event.button === 0 &&
      !event.ctrlKey &&
      !isOnFold &&
      id !== awake?.id &&
      (side !== undefined || canHold(file, open, id, isOnTitle || isOnEdge));
    if (isHeld)
      hand.grip(side ? (selected ?? id) : id, event, side as Side | undefined);
    // a second finger is a pinch
    pressRef.current =
      event.button === 0 && event.isPrimary
        ? {
            id,
            isHeld,
            isOnFold,
            isOnTitle,
            shown,
            x: event.clientX,
            y: event.clientY,
          }
        : undefined;
  };
  /** the library pans with a press of the mouse and lets no words be selected: a part he takes, and a double press on words, it never hears of */
  const handleMouse = (event: MouseEvent) => {
    const press = pressRef.current;
    if (!press || !(event.target instanceof Element)) return;
    press.isSelecting =
      event.detail > 1 &&
      !props.onPoint &&
      event.target.closest('[data-words]') !== null;
    if (press.isSelecting) hand.putBack();
    // what is selected would be dragged along as text
    else getSelection()?.removeAllRanges();
    if (press.isSelecting || press.isHeld) event.stopPropagation();
  };
  useEffect(() => {
    const desk = deskRef.current;
    const handleSelect = (event: Event) => {
      const press = pressRef.current;
      if (press?.isHeld && !press.isSelecting) event.preventDefault();
    };
    desk?.addEventListener('selectstart', handleSelect);

    return () => desk?.removeEventListener('selectstart', handleSelect);
  }, []);
  const handleRelease = (event: PointerEvent) => {
    const press = pressRef.current;
    pressRef.current = undefined;
    hand.letGo({ x: event.clientX, y: event.clientY });
    if (!press || press.id === ELSEWHERE) return;
    const far = Math.hypot(event.clientX - press.x, event.clientY - press.y);
    if (far >= SLOP) return;
    tell({ is: 'clicks', shown: press.shown });
    if (!props.onPoint) {
      if (awake && press.id === awake.id) return;
      if (press.isOnFold && press.id !== undefined) {
        // the level first: it is no way back to the whole while a board runs, so his pick stays
        const left = closeLevel(press.id);
        if (awake) letBoardGo(left);

        return;
      }
      if (awake) {
        letBoardGo();
        // beside it is no part: he only leaves the board
        if (press.id === undefined) return;
      }
      if (
        press.id !== undefined &&
        isLevel(file.get(press.id)) &&
        !open.has(press.id)
      )
        openLevel(press.id);

      return pick(press.id);
    }
    const at = flowRef.current?.screenToFlowPosition(press);
    if (at) point(at, spotAt(rects, seen, at, press.id, press.isOnTitle));
  };
  /** one notch of a wheel has a start and no move after it, a long drag has moves long after its start */
  const handleMove = (event: unknown) => {
    // a glide of ours has no event
    const { goal, shown } = lookingRef.current ?? {};
    // it comes with every frame of a pan, and says something new once
    if (event && (goal || shown !== 'place')) tell({ is: 'moves' });
    // what he holds stays under his mouse
    hand.move();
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
        const isUnsaved = unsaved?.has(id) === true;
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
            [
              id,
              rect,
              isSelected,
              zIndex,
              image,
              isAwake,
              gone,
              isTop,
              isUnsaved,
              level,
            ],
            () => ({
              data:     { gone, image, isSelected, isTop, isUnsaved, level, part },
              handles:  HANDLES,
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
      unsaved,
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
  // what he holds is drawn anew at every move, and the thousands beside it are not looked at
  const nodesNow = useMemo(
    () =>
      moved
        ? nodes.map((node): PartNode => {
            const rect = moved.rects.get(node.id);

            return rect
              ? {
                  ...node,
                  position: { x: rect.x, y: rect.y },
                  ...(held?.resize && {
                    data: {
                      ...node.data,
                      part: { ...node.data.part, size: [ rect.w, rect.h ] },
                    },
                    height: rect.h,
                    width:  rect.w,
                  }),
                  // over all it is carried past; one he resizes stays under what stands in it
                  zIndex: (node.zIndex ?? 0) + (held?.resize ? 0 : OVER_ALL),
                }
              : node;
          })
        : nodes,
    [ held?.resize, moved, nodes ],
  );
  const edgesNow = useMemo(
    () =>
      moved
        ? edges.map((edge): ArrowEdge => {
            const route = moved.routes.get(edge.id);

            return route && edge.data
              ? { ...edge, data: { ...edge.data, route } }
              : edge;
          })
        : edges,
    [ edges, moved ],
  );
  const lineCorner =
    line && cornerOf(line.spot, { rects: rectsNow, routes: routesNow });
  const lineAt = lineCorner && {
    x: lineCorner.x + line.off.x,
    y: lineCorner.y + line.off.y,
  };
  // the part he writes on can be deleted meanwhile: his line stays where it was last
  const [ lineWas, setLineWas ] = useState(lineAt);
  if (lineAt && (lineAt.x !== lineWas?.x || lineAt.y !== lineWas.y))
    setLineWas(lineAt);
  // one that is carried shows none, and the one he holds goes with his hand
  const sizeRect =
    held && !held.resize ? undefined : rectsNow.get(selected ?? '');
  const barId = awake?.id ?? selected;
  const barRect = awake?.sheet ?? rectsNow.get(selected ?? '');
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
        onLetGo = { () => letBoardGo() }
        onWake = { () => wakeBoard(barId) }
      />
    ) : null;
  const isNoted =
    note !== undefined &&
    (note.of === undefined ||
      note.of === selected ||
      note.of === `comment ${ talk?.openComment }`);
  const isSaid = isNoted ? note.says : undefined;
  const says = held?.closed
    ? saysClosed(held.closed)
    : held?.resize?.stop
      ? STOPS[ held.resize.stop ]
      : isSaid;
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
      data-in-hand = { held ? '' : undefined }
      data-picture = { isDrawn ? 'drawn' : undefined }
      data-pointing = { props.onPoint ? '' : undefined }
      role = 'application'
      // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex
      tabIndex = { 0 }
      style = {
        held?.resize &&
        ({ '--in-hand': CURSORS[ held.resize.side ] } as CSSProperties)
      }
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
      onLostPointerCapture = { () => hand.letGo() }
      onMouseDownCapture = { handleMouse }
      onPointerCancel = { hand.putBack }
      onPointerDown = { handlePress }
      onPointerMove = { hand.move }
      onPointerUp = { handleRelease }>
      <Heads />
      { first ? (
        <ReactFlow
          disableKeyboardA11y
          panOnScroll
          connectionMode = { ConnectionMode.Loose }
          defaultViewport = {{ x: first.x, y: first.y, zoom: first.scale }}
          deleteKeyCode = { null }
          edges = { edgesNow }
          edgesFocusable = { false }
          edgeTypes = { edgeTypes }
          elementsSelectable = { false }
          maxZoom = { MAX_SCALE }
          minZoom = { MIN_SCALE }
          multiSelectionKeyCode = { null }
          nodes = { nodesNow }
          nodesConnectable = { false }
          nodesDraggable = { false }
          nodesFocusable = { false }
          nodeTypes = { nodeTypes }
          // else a drag or a wheel that begins on an arrow moves nothing
          noPanClassName = ''
          panActivationKeyCode = { null }
          panOnScrollSpeed = { 1 }
          proOptions = {{ hideAttribution: picture !== undefined }}
          selectionKeyCode = { null }
          zIndexMode = 'manual'
          zoomOnDoubleClick = { false }
          onInit = { (flow) => {
            flowRef.current = flow;
          } }
          onMove = { handleMove }
          onMoveStart = { handleMove }>
          <Background color = 'var(--desk-dot)' gap = { 22 } size = { 2.2 } />
          { talk ? (
            <Marks
              before = { held?.resize && rects }
              comments = { talk.comments }
              home = { canvasHome(name) }
              isAway = { isAway }
              open = { open }
              openComment = { talk.openComment }
              rects = { rectsNow }
              routes = { routesNow }
              seen = { seen }
            />
          ) : null }
          { held ? <HeldPlace held = { held } /> : null }
          { canSize && sizeRect && !line && !props.onPoint ? (
            <SizeHandles rect = { sizeRect } />
          ) : null }
          { awake ? (
            <AwakeSheet
              key = { awake.id }
              awake = { awake }
              canPress = { !props.onPoint }
              onEscape = { () => letBoardGo() }
            />
          ) : null }
          { barJSX }
          { line ? (
            <LineHolder at = { lineAt ?? lineWas ?? line.at }>
              { line.node }
            </LineHolder>
          ) : null }
          { picture ? null : (
            <ZoomBar
              canClose = { hasLevels ? open.size > 0 : undefined }
              steps = { props.steps ?? { redo: false, undo: false } }
              onCloseAll = { closeAll }
              onFit = { () => tell({ is: 'fits' }) }
              onStep = { step }
              onZoom = { zoom }
            />
          ) }
        </ReactFlow>
      ) : (
        <p className = 'absolute inset-0 grid place-items-center p-6 text-sm text-desk-ink'>
          nothing is drawn here yet
        </p>
      ) }
      { says === undefined ? null : (
        <output className = 'slab absolute bottom-20 left-1/2 z-20 w-max max-w-[calc(100%-1.5rem)] -translate-x-1/2 rounded-xl px-3.5 py-2.5 text-sm wrap-anywhere'>
          { says }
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
/** what lies under a handle */
const partUnder = ({ clientX, clientY }: PointerEvent) => {
  const under = document
    .elementsFromPoint(clientX, clientY)
    .find((one) => !one.closest('[data-size]'));

  return under && idAt(under);
};
/** on the zoom bar or a comment's mark, say: no press on the drawing */
const ELSEWHERE = '';

/** the view travels fast enough to be followed and never waited for */
const glideMs = () =>
  matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 200;

/** the card with more about a part and its air, in screen px; in a narrow window it stands below */
const ABOUT_PX = 336;
const NARROW = 768;

/** sections lie lowest, each over the one around it; then the arrows, then the parts */
const ARROWS = 1000;
const OVER_ARROWS = 2000;
const OVER_ALL = 3000;

const titleOf = (file: Parts, id: string) => file.get(id)?.text || id;
/** he may put as much into a level as he likes, and hears when it is more than a look takes in */
const fullIn = (file: Parts, { id, in: level }: Held) => {
  if (level === null || !isLevel(file.get(level))) return undefined;
  const others = [ ...file ].filter(
    ([ one, part ]) => one !== id && isPlaced(part) && part.in === level,
  ).length;

  return others < MOST_PARTS
    ? undefined
    : `${ titleOf(file, level) } holds ${ others + 1 } parts now, and one look takes in ${ MOST_PARTS }`;
};

/** why it goes no further */
const STOPS = {
  inside: 'no smaller: what stands in it needs this room',
  title:  'no narrower: its title needs this room',
  words:  'no smaller: its words need this room',
} as const satisfies Record<Stop, string>;
/** told beforehand: a part made anew at each step of a drag has none until it is measured, and the library draws no arrow to it */
const HANDLES = [
  { position: Position.Top, type: 'source' as const, x: 0, y: 0 },
];
const NOTHING_INSIDE = 'nothing inside';
const partIn = (spot: CanvasSpot | undefined) =>
  spot && 'part' in spot ? spot.part : undefined;
const sectionIn = (spot: CanvasSpot) => ('part' in spot ? undefined : spot.in);

/** how much a closed level holds, on its tile */
const saysHeld = (parts: number, comments: number) =>
  [
    parts === 0 ? 'empty' : `${ parts } ${ parts === 1 ? 'part' : 'parts' }`,
    ...(comments === 0
      ? []
      : [ `${ comments } ${ comments === 1 ? 'comment' : 'comments' }` ]),
  ].join(', ');
/** what went with a part he deleted, and the way back */
const saysGone = (file: Parts, id: string) => {
  const gone = [ ...goneWith(new Map(file), id) ].filter((one) => one !== id);
  const arrows = gone.filter((one) => kindOf(one) === 'arrow').length;
  const parts = gone.length - arrows;
  const more = [
    ...(parts > 0 ? [ `${ parts } ${ parts === 1 ? 'part' : 'parts' } in it` ] : []),
    ...(arrows > 0 ? [ `${ arrows } ${ arrows === 1 ? 'arrow' : 'arrows' }` ] : []),
  ].join(' and ');
  const [ words = '' ] = (file.get(id)?.text || id).split('\n');

  return `deleted: ${ words.length > 40 ? `${ words.slice(0, 40).trim() }…` : words }${ more && `, with ${ more }` }. ⌘Z brings it back`;
};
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
      id:           string | undefined;
      /** a drag from there moves the part, and not the desk */
      isHeld:       boolean;
      /** the key of an open level that closes it */
      isOnFold:     boolean;
      isOnTitle:    boolean;
      /** the second press of a double one, on words */
      isSelecting?: boolean;
      /** what the view was on before it */
      shown:        Shown;
      x:            number;
      y:            number;
    }
  | undefined;

/** what he means with a press of the comment pointer, and where that was on the canvas */
export interface Pointed {
  /** once what it is on is gone, the line stays there */
  at:   Point;
  /** how far from the corner of what it is on he pressed: that may be moved while he writes */
  off:  Point;
  spot: CanvasSpot;
}

interface DrawingProps {
  /** which of the drawings that had this name it is */
  drawing:    number;
  /** more about the picked part stands over it */
  isCovered?: boolean;
  /** the line he writes a new comment in */
  line?:      (Pointed & { node: ReactNode }) | undefined;
  name:       string;
  /** the comment pointer is on: a press means a spot, and picks nothing */
  onPoint?:   ((pointed: Pointed) => void) | undefined;
  parts:      Readonly<Record<string, CanvasPart>>;
  /** where a picture needs it: nothing but the drawing then, and it says when it is all there */
  picture?:   PictureView | undefined;
  /** the part the path names, which may be gone */
  selected?:  string | undefined;
  /** whether he can take his last edit back, and do one again */
  steps?:     CanvasView[ 'steps' ] | undefined;
  /** what is said on it; a picture is free of it */
  talk?: {
    comments:    readonly CommentView[];
    openComment: number | undefined;
  };
  /** the parts with an edit of his that is held up */
  unsaved?: ReadonlySet<string> | undefined;
}
