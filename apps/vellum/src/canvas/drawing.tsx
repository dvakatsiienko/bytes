import {
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { CSSProperties, ReactNode } from 'react';
import type { ReactFlowInstance } from '@xyflow/react';
import { Background, ConnectionMode, ReactFlow } from '@xyflow/react';

import { holdWithout, seenWith } from '../../layout/index.ts';
import type { Hold } from '../../layout/index.ts';
import type {
  CanvasPart,
  CanvasSpot,
  CanvasView,
  CommentView,
  PictureView,
} from '../../wire/index.ts';
import {
  canvasHome,
  canvasPath,
  isArrow,
  isLevel,
  isPlaced,
  kindOf,
} from '../../wire/index.ts';
import { isEndInside, setFor } from '@/canvas/arrow-ends.ts';
import type { HeldEnd } from '@/canvas/arrow-ends.ts';
import { AwakeSheet, BoardBar, sheetOf, useAwake } from '@/canvas/awake';
import { idsInView, pictureUrl, shapesOf, useInView } from '@/canvas/boards.ts';
import { editDrawing, useBoards } from '@/canvas/client.ts';
import type { NewShape } from '@/canvas/draw.ts';
import { DrawnArrow } from '@/canvas/drawn-arrow';
import { DrawnShape } from '@/canvas/drawn-shape';
import { EndGrips, EndPoints } from '@/canvas/end-grips';
import type { Hand, Held } from '@/canvas/hand.ts';
import { HeldPlace } from '@/canvas/held-place';
import { keepPlace, takePlace } from '@/canvas/kept-place.ts';
import { LineHolder, Marks } from '@/canvas/marks';
import {
  keepOpenLevels,
  openLevelsNow,
  useOpenLevels,
} from '@/canvas/open-levels.ts';
import { usePartsKept } from '@/canvas/part-drafts.ts';
import { PartPanel } from '@/canvas/part-panel';
import type { ArrowEdge, PartNode } from '@/canvas/parts';
import { edgeTypes, Heads, nodeTypes } from '@/canvas/parts';
import { isPictured, usePictureDrawn } from '@/canvas/picture-drawn.ts';
import type { Parts, Point } from '@/canvas/place.ts';
import {
  arrowAt,
  arrowBeside,
  boxOf,
  closedOver,
  levelsHolding,
  nameOf,
  neededFor,
  partBeside,
  partNear,
  partRead,
  pointOf,
  spotAt,
} from '@/canvas/place.ts';
import { KEYS_OF } from '@/canvas/press.ts';
import type { Press } from '@/canvas/press.ts';
import { SaidNote } from '@/canvas/said-note.tsx';
import {
  NO_PANEL,
  NOT_SAVED,
  NOTHING_INSIDE,
  PART_NOT_SAVED,
  saysDrag,
  saysDrawn,
  saysPut,
  SEVERAL,
  STOPS,
  titleOf,
} from '@/canvas/says.ts';
import { CURSORS, SizeHandles } from '@/canvas/size-handles';
import { TypedPart } from '@/canvas/typed-part';
import { useByTab } from '@/canvas/use-by-tab.ts';
import { useDeskChanges } from '@/canvas/use-desk-changes.ts';
import { useDraw } from '@/canvas/use-draw.ts';
import { useEnds } from '@/canvas/use-ends.ts';
import { useFlow } from '@/canvas/use-flow.ts';
import { useHand } from '@/canvas/use-hand.ts';
import { useHold } from '@/canvas/use-hold.ts';
import { useNote } from '@/canvas/use-note.ts';
import { useNewArrow, usePartLine } from '@/canvas/use-part-line.ts';
import { usePress } from '@/canvas/use-press.ts';
import { useWriting } from '@/canvas/use-writing.ts';
import type { Drawn, Looking, Scene, ViewEvent } from '@/canvas/view.ts';
import {
  drawnWith,
  firstLook,
  holdsOf,
  isWholeAgain,
  lookAfter,
  lookBack,
  targetIn,
} from '@/canvas/view.ts';
import type { Wear } from '@/canvas/wear.ts';
import { grownBy } from '@/canvas/wear.ts';
import { ZoomBar } from '@/canvas/zoom-bar';
import type { Size, View } from '@/geometry';
import { MAX_SCALE, MIN_SCALE } from '@/geometry';
import type { Mode, Way } from '@/keys';
import { useKeys } from '@/keys';
import { isByLink, isInPlace, isSeenBefore, isUnder, leadOn } from '@/nav';
import { isStep, outboxNow } from '@/outbox';
import { useTheme } from '@/theme/index.ts';

/**
 * A drawing to look at: pan, zoom, and one part of it selected, which the path
 * says, or one comment open on what it is about. What his hand moves goes out as an edit of his. What
 * an agent changes shows while he looks, and his place, zoom and part stay.
 */
export const Drawing = (props: DrawingProps) => {
  const { coming, drawing, line, name, picture, selected, talk, unsaved } =
    props;
  const isPanning = props.tool === 'hand';
  const tool = props.tool === 'hand' ? undefined : props.tool;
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
  const writing = useWriting(canvasHome(name), !picture);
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
        ...neededFor(file, writing.spot, false),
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
  const newArrow = useNewArrow(drawn, writing.draft);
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
  const isKept = usePartsKept();
  const theme = useTheme();
  const { awake, letGo, wake, why } = useAwake(name);
  const deskRef = useRef<HTMLElement>(null);
  const isByTab = useByTab(deskRef);
  const flowRef = useRef<ReactFlowInstance<PartNode, ArrowEdge>>(undefined);
  const lookingRef = useRef<Looking>(undefined);
  /** the first view is worked out before anything is drawn, so the drawing never jumps into its place */
  const [ first, setFirst ] = useState<View>();
  const [ note, setNote ] = useNote();

  /** `isInHand`: he put it there himself, so his zoom stays */
  const pick = (id: string | undefined, isInHand = false) => {
    // its number may still be another one's
    if (id !== undefined && coming?.includes(id)) return;
    // said of what he was on; what comes to his hand by itself says its own
    if (!isInHand) setNote(undefined);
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
      target:  newArrow?.target ?? targetIn(made, writing.spot ?? target, free),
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

      return [ opened, line?.spot, writing.spot ].some(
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
  const letBoardGo = (levels: ReadonlySet<string> = open) => {
    letGo();
    tell({ is: 'leaves' }, levels);
  };
  // a wake can fail after the drawing changed, and the view is to know the one that is there then
  const letBoardGoRef = useRef(letBoardGo);
  const keepNow = useEffectEvent(() => {
    const view = viewNow();
    if (lookingRef.current && view) keepPlace(name, lookingRef.current, view);
  });
  useLayoutEffect(() => {
    letBoardGoRef.current = letBoardGo;
  });
  // the browser may bring this very page back, and then no board runs and the view knows it
  useEffect(() => {
    const handleLeave = () => {
      letBoardGoRef.current();
      keepNow();
    };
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
  const start = useEffectEvent(() => {
    const scene = sceneWith(open);
    const { looking, view } =
      lookBack(scene, picture ? undefined : takePlace(name, drawing)) ??
      firstLook(scene, isInPlace(), picture);
    lookingRef.current = looking;
    setFirst(view);
  });
  useLayoutEffect(() => start(), []);

  const keepNeeded = useEffectEvent(() => {
    if (neededBy === kept && !opened) return;
    const now = openLevelsNow(name, drawing);
    const more = needed.split(' ').filter((id) => id && !now.includes(id));
    if (!picture && more.length > 0)
      keepOpenLevels(name, drawing, [ ...now, ...more ]);
    setKept(neededBy);
  });
  useEffect(() => keepNeeded(), [ neededBy ]);

  const redraw = useEffectEvent(() =>
    tell({ is: 'drawn', isHis: coming !== undefined && coming.length > 0 }),
  );
  // before it is painted: what he looks at stays where it was
  useLayoutEffect(() => redraw(), [ drawing, rects ]);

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
  const reopen = (inPlace: boolean) =>
    tell(
      { is: 'shows', isInPlace: inPlace },
      openLevels(neededFor(file, target, true)),
    );
  useDeskChanges(deskRef, {
    flowRef,
    onAgain:  reopen,
    onSize:   () => tell({ is: 'sizes' }),
    onZoomed: (event) => handleMove(event),
  });

  /** of what he sees, on the canvas */
  const middleNow = (): Point => {
    const { scale, x, y } = viewNow() ?? { scale: 1, x: 0, y: 0 };
    const { h, w } = sizeNow();

    return { x: (w / 2 - x) / scale, y: (h / 2 - y) / scale };
  };
  const walk = (way: Way) => {
    // the next Tab is for what he picks here, and not for the page's head
    deskRef.current?.focus({ preventScroll: true });
    if (lit !== undefined && rects.has(lit))
      return pick(partBeside(rects, lit, way) ?? lit);
    // from an arrow to the next arrow, and there is no other way to those by keys
    if (lit !== undefined && routes.has(lit))
      return pick(arrowBeside(routes, lit, way, coming) ?? lit);
    pick(partNear(parts, rects, middleNow()));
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
    if (isComing('part' in spot ? spot.part : spot.in))
      return setNote({ says: PART_NOT_SAVED });
    const corner = cornerOf(spot) ?? at;
    props.onPoint?.({
      at,
      off: { x: at.x - corner.x, y: at.y - corner.y },
      spot,
    });
  };
  const pointAt = (press: NonNullable<Press>) => {
    const at = flowRef.current?.screenToFlowPosition(press);
    if (at) point(at, spotAt(rects, seen, at, press.id, press.isOnTitle));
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
  const isComing = (id: string | null | undefined) =>
    typeof id === 'string' && coming?.includes(id) === true;
  const handlePut = (held: Held) => {
    if (isComing(held.in)) {
      pick(held.id, true);

      return setNote({ of: held.id, says: NOT_SAVED });
    }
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
        { hold: endWith() },
      );
    }
    putRef.current = held.id;
    pick(held.id, true);
    const says = saysPut(file, drawn, held, open);
    if (says) setNote({ of: held.id, says });
    setPut({});
  };
  const handleEnd = (put: HeldEnd, isLeft = false) => {
    const { id, place, taken, why } = put;
    const arrow = file.get(id);
    if (!arrow || !isArrow(arrow)) return;
    if (!isLeft) pick(id, true);
    if (isComing(taken)) return setNote({ of: id, says: PART_NOT_SAVED });
    if (isEndInside(arrow, drawn, put))
      return setNote({
        of:   id,
        says: `back where it was: it ends in there, on ${ nameOf(file, arrow[ put.end ]) }`,
      });
    const set = setFor(arrow, drawn, put);
    if (set)
      editDrawing(name, { does: 'change', part: id, set }, { hold: endWith() });
    if (why) setNote({ of: id, says: why });
    else if (set && !place) setNote({ of: id, says: 'vellum picks the place' });
  };
  const toCanvas = (at: Point) =>
    flowRef.current?.screenToFlowPosition(at, { snapToGrid: false });
  const shapes = useMemo(() => shapesOf(boards, file), [ boards, file ]);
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
    toCanvas,
  });
  const { held } = hand;
  const chosen = selected === undefined ? undefined : file.get(selected);
  /** it stands there by itself and is his to change: one of the many arrows a closed level draws as one is in no hand */
  const isAtHand =
    chosen !== undefined &&
    lit === selected &&
    !seen.bundles.has(selected ?? '') &&
    !isComing(selected) &&
    ![ awake, picture, line, props.onPoint, tool, writing.draft ].some(Boolean);
  const hasGrips = isAtHand && !isPanning && isArrow(chosen);
  /** a design board has nothing to set */
  const hasPanel = isAtHand && !('board' in chosen);
  const wear = (set: Wear) => {
    if (selected === undefined) return;
    const grown = grownBy(file, drawn, selected, set);
    if (openIds && grown) setStill({ hold: grown.hold, openIds });
    editDrawing(name, { does: 'change', part: selected, set });
    setNote(undefined);
  };
  const ends = useEnds({
    drawing,
    drawn,
    // what was said of the last drop is over
    onHeld: () => setNote(undefined),
    onPut:  handleEnd,
    picked: hasGrips ? selected : undefined,
    toCanvas,
  });
  const moved = ends.held?.moved ?? hand.moved;
  const partLine = usePartLine({
    added:     props.added,
    drawn,
    file,
    highest:   props.given ?? {},
    isBusy:    [ awake, held, ends.held, props.onPoint, tool ].some(Boolean),
    name,
    newArrow,
    onEmptied: (id, was) => removePart(id, was),
    onMade:    (id) => {
      if (props.onPoint || line || talk?.openComment !== undefined) return;
      putRef.current = id;
      pick(id, true);
    },
    open,
    openIds,
    selected,
    setStill,
    toDesk: () => deskRef.current?.focus({ preventScroll: true }),
    writing,
  });
  const handleDrawn = (shape: NewShape) => {
    // the section's own number may change yet
    if (isComing(shape.in)) return setNote({ says: NOT_SAVED });
    if (shape.takes.some(isComing)) return setNote({ says: PART_NOT_SAVED });
    const says = saysDrawn(file, shape);
    setNote(says ? { says } : undefined);
    // the others are drawn in a row
    if (shape.kind === 'text') props.onTool?.(undefined);
    partLine.addNew(shape);
  };
  const reword = (id: string | undefined) => {
    if (id === undefined || !file.has(id) || kindOf(id) === 'board' || awake)
      return;
    if (isComing(id)) return setNote({ says: PART_NOT_SAVED });
    if ((seen.bundles.get(seen.drawnAs(id))?.length ?? 1) > 1)
      return setNote({ of: id, says: SEVERAL });
    void partLine.beginOld(id).then((isHis) => {
      if (!isHis)
        setNote({ of: id, says: 'another window of yours writes in it' });
    });
  };
  const pen = useDraw({
    drawn,
    file,
    highest: props.given ?? {},
    lit,
    onArrow: (ends, isByKey) => {
      if (isComing(ends.from) || isComing(ends.to))
        return setNote({ says: PART_NOT_SAVED });
      setNote(undefined);
      partLine.addArrow(ends, isByKey);
    },
    onClosed: (level) => setNote({ says: saysClosed(level) }),
    onDrawn:  handleDrawn,
    onNone:   (why) => setNote({ says: why }),
    open,
    toCanvas,
    tool,
  });
  const placeShape = () => {
    const [ view, { free }] = [ viewNow(), sceneWith(open) ];
    if (view)
      pen.place({
        h: free.h / view.scale,
        w: free.w / view.scale,
        x: -view.x / view.scale,
        y: -view.y / view.scale,
      });
  };
  const arrowOn = lit === undefined ? undefined : arrowAt(drawn, lit, coming);
  /** a level is as large as its title closed, and as what it holds open */
  const canSize =
    isPlaced(chosen) &&
    !isLevel(chosen) &&
    lit === selected &&
    !awake &&
    !picture;
  const putBack = () => {
    hand.putBack();
    ends.putBack();
  };
  const { endWith } = useHold(name, held?.id ?? ends.held?.id, (part) => {
    putBack();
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
    if (selected !== undefined && file.has(selected)) removePart(selected);
  };
  const removePart = (id: string, was?: string) => {
    const arrows = seen.bundles.get(seen.drawnAs(id))?.length ?? 1;
    if (arrows > 1)
      return setNote({
        of:   id,
        says: `${ arrows } arrows run as one here: open the part they lead into to delete one`,
      });
    if (openIds) setStill({ hold: holdWithout(file, open, id, seen), openIds });
    const edit = editDrawing(name, { does: 'delete', part: id, was });
    if (isUnder(canvasPath(name))) pick(undefined);
    setNote({ onUndo: () => step('undo', edit), says: 'deleted' });
  };
  const step = (does: 'redo' | 'undo', edit?: string) => {
    // «deleted» is over once it is back
    setNote(undefined);
    steppedRef.current = selected;
    editDrawing(name, { does, ...(edit !== undefined && { edit }) });
    if (edit !== undefined) deskRef.current?.focus({ preventScroll: true });
  };
  /** the part that was picked as he took a step back */
  const steppedRef = useRef<string>(undefined);
  const letGoOfGone = useEffectEvent(() => {
    const stepped = steppedRef.current;
    // once no step of his is on its way it goes by another's hand, and that is told
    if (!outboxNow().presses.some(isStep)) steppedRef.current = undefined;
    if (selected === undefined || stepped !== selected) return;
    if (!file.has(selected)) pick(undefined);
  });
  useEffect(() => letGoOfGone(), [ file ]);
  const [ put, setPut ] = useState<object>();
  // its place may be outside of his window
  const showPut = useEffectEvent(() => {
    if (putRef.current !== undefined) show(true);
  });
  useEffect(() => showPut(), [ put ]);
  // one a closed page left may lie outside of his window
  const showLine = useEffectEvent(() => {
    if (writing.line === undefined) return;
    partLine.standAt(middleNow());
    tell({ is: 'shows', isInPlace: true, isPut: true });
  });
  useEffect(() => showLine(), [ writing.line ]);

  useKeys('drawing', {
    does: {
      closeAll,
      closeOne,
      fit:       () => tell({ is: 'fits' }),
      goToPanel: () => {
        const now = deskRef.current?.querySelector<HTMLElement>(
          '[data-panel] [aria-pressed=true]',
        );
        if (now) now.focus();
        else if (selected) setNote({ of: selected, says: NO_PANEL });
      },
      leavePanel: () => deskRef.current?.focus({ preventScroll: true }),
      freeEnd:    ends.free,
      goIn,
      goToArrow:  () => pick(arrowOn),
      goToEnd:    (end) => {
        deskRef.current?.focus({ preventScroll: true });
        ends.goTo(end === 'none' ? undefined : end);
      },
      letBoardGo,
      moveEnd:      ends.moveBy,
      nudge,
      openOver:     () => lit !== undefined && openLevel(lit),
      paintNothing: () => undefined,
      pan,
      pointAtPicked,
      putBack,
      putEnd:       () => {
        ends.goTo(ends.on);
        putRef.current = selected;
        setPut({});
      },
      redo:   () => step('redo'),
      remove,
      reword: () => reword(selected),
      stepOut,
      stretch,
      undo:   () => step('undo'),
      wake:   () => selected !== undefined && wakeBoard(selected),
      walk,
      zoom,
    },
    is: {
      end:       hasGrips ? (ends.on ?? 'none') : undefined,
      hasArrows: [
        arrowOn !== undefined,
        !awake,
        !line,
        // a comment stays open though its list is folded
        talk?.openComment === undefined,
      ].every(Boolean),
      hasPanel,
      isAwake:   awake !== undefined,
      isHolding: held !== undefined || ends.held !== undefined,
      picked:
        selected === undefined
          ? undefined
          : isCovered
            ? 'covered'
            : KEYS_OF[ kindOf(selected) ],
    },
  });

  useKeys('tools', {
    does: {
      drop:      () => props.onTool?.(undefined),
      dropShape: pen.drop,
      pick:      (next) => props.onTool?.(next),
      place:     placeShape,
    },
    is: { isDrawing: pen.isDrawing, isHand: isPanning, tool },
  });

  const { handleMouse, handlePress, handleRelease } = usePress({
    awake:     awake?.id,
    closeLevel,
    deskRef,
    ends,
    file,
    hand,
    isComing,
    isPanning,
    isPicture: picture !== undefined,
    letBoardGo,
    open,
    openLevel,
    pen,
    pick,
    pointAt:   props.onPoint && pointAt,
    reword:    (id) => {
      setNote(undefined);
      // a press beside the line is to end it, and not to draw
      props.onTool?.(undefined);
      reword(id);
    },
    sayDrag:  (hasWords) => setNote({ says: saysDrag(hasWords) }),
    selected,
    shownNow: () => lookingRef.current?.shown ?? 'all',
    tell,
    tool,
  });
  /** one notch of a wheel has a start and no move after it, a long drag has moves long after its start */
  const handleMove = (event: unknown) => {
    // a glide of ours has no event
    const { goal, shown } = lookingRef.current ?? {};
    // it comes with every frame of a pan, and says something new once
    if (event && (goal || shown !== 'place')) tell({ is: 'moves' });
    // what he holds or draws stays under his mouse
    hand.move();
    ends.move();
    pen.move();
  };
  const hasLevels = useMemo(() => [ ...file.values() ].some(isLevel), [ file ]);
  const { edges, nodes } = useFlow({
    awake:    awake?.id,
    boards,
    comments: talk?.comments,
    drawn,
    file,
    hasLevels,
    held,
    lit,
    moved,
    name,
    open,
    theme,
    unsaved,
    written:  partLine.hidden,
  });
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
  const route = routesNow.get(selected ?? '');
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
  const { shape } = pen;
  const marks = talk && {
    before:      held?.resize && rects,
    comments:    talk.comments,
    home:        canvasHome(name),
    isAway,
    open,
    openComment: talk.openComment,
    rects:       rectsNow,
    routes:      routesNow,
    seen,
  };
  const arrow = pen.arrow ?? newArrow;
  const closed = held?.closed ?? shape?.closed;
  const says = closed
    ? saysClosed(closed)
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
      className = 'drawing absolute inset-0 -outline-offset-2 outline-ring not-data-by-tab:outline-none data-by-tab:outline-2'
      data-by-tab = { isByTab ? '' : undefined }
      data-hand = { isPanning ? '' : undefined }
      data-in-hand = { held || ends.held ? '' : undefined }
      data-picture = { isDrawn ? 'drawn' : undefined }
      data-pointing = { props.onPoint ? '' : undefined }
      data-stands-aside = { hold && open.size > 0 ? '' : undefined }
      data-tool = { tool }
      role = 'application'
      // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex
      tabIndex = { 0 }
      style = {
        held?.resize &&
        ({ '--in-hand': CURSORS[ held.resize.side ] } as CSSProperties)
      }
      onBlur = { (event) => {
        if (event.target === event.currentTarget) ends.goTo(undefined);
      } }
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
      onLostPointerCapture = { () => {
        hand.letGo();
        ends.letGo();
        pen.drop();
      } }
      onMouseDownCapture = { handleMouse }
      onPointerCancel = { () => {
        putBack();
        pen.drop();
      } }
      onPointerDown = { handlePress }
      onPointerMove = { (event) => {
        hand.move(event);
        ends.move(event);
        pen.move(event);
      } }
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
          // else a drag or a wheel that begins on an arrow moves nothing
          noPanClassName = ''
          panActivationKeyCode = { null }
          panOnScrollSpeed = { 1 }
          proOptions = {{ hideAttribution: picture !== undefined }}
          selectionKeyCode = { null }
          zIndexMode = 'manual'
          zoomActivationKeyCode = { null }
          zoomOnDoubleClick = { false }
          onInit = { (flow) => {
            flowRef.current = flow;
          } }
          onMove = { handleMove }
          onMoveStart = { handleMove }>
          <Background color = 'var(--desk-dot)' gap = { 22 } size = { 2.2 } />
          { marks ? <Marks { ...marks } /> : null }
          { held ? <HeldPlace held = { held } /> : null }
          { shape && shape.closed === undefined ? (
            <>
              <HeldPlace held = { shape } />
              <DrawnShape kind = { shape.kind } rect = { shape.rect } />
            </>
          ) : null }
          { arrow ? <DrawnArrow arrow = { arrow } drawn = { drawn } /> : null }
          { canSize &&
          sizeRect &&
          !line &&
          !props.onPoint &&
          !props.tool &&
          !writing.draft ? (
            <SizeHandles rect = { sizeRect } />
          ) : null }
          { hasGrips && route ? (
            <EndGrips corners = { route.corners } on = { ends.on } />
          ) : null }
          { hasPanel && selected !== undefined && !ends.held && !held ? (
            <PartPanel
              id = { selected }
              isCovered = { props.isCovered === true }
              marks = { marks }
              part = { chosen }
              rects = { rects }
              route = { route }
              onLeave = { () => deskRef.current?.focus({ preventScroll: true }) }
              onSet = { wear }
            />
          ) : null }
          { ends.held ? (
            <>
              <DrawnArrow
                arrow = {{ ends: ends.held.taken ? [ ends.held.taken ] : [] }}
                drawn = { drawn }
              />
              <EndPoints points = { ends.held.points } />
            </>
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
          { partLine.line ? (
            <TypedPart
              key = { writing.line }
              { ...partLine.line }
              isKept = { isKept }
              onLeave = { partLine.leave }
              onType = { (text) => writing.change({ text }) }
            />
          ) : null }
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
      ) : null }
      { isEmpty && !shape && !writing.draft ? (
        <p className = 'pointer-events-none absolute inset-0 grid place-items-center p-6 text-sm text-desk-ink'>
          <span>
            nothing is drawn here yet
            <span className = 'pointer-coarse:hidden'>
              : take a tool below, and drag
            </span>
          </span>
        </p>
      ) : null }
      { says === undefined ? null : <SaidNote note = { note } says = { says } /> }
      <p aria-live = 'polite' className = 'sr-only'>
        { awake
          ? `${ awake.title } is awake, Esc lets it go`
          : lit === undefined
            ? ''
            : (ends.says ?? nameOf(parts, lit)) }
      </p>
    </section>
  );
};

/** the view travels fast enough to be followed and never waited for */
const glideMs = () =>
  matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 200;

/** the card with more about a part and its air, in screen px; in a narrow window it stands below */
const ABOUT_PX = 336;
const NARROW = 768;

const partIn = (spot: CanvasSpot | undefined) =>
  spot && 'part' in spot ? spot.part : undefined;
const sectionIn = (spot: CanvasSpot) => ('part' in spot ? undefined : spot.in);

/** what he means with a press of the comment pointer, and where that was on the canvas */
export interface Pointed {
  /** once what it is on is gone, the line stays there */
  at:   Point;
  /** how far from the corner of what it is on he pressed: that may be moved while he writes */
  off:  Point;
  spot: CanvasSpot;
}

interface DrawingProps {
  /** the parts his last new ones got, by the id of the edit */
  added?:     CanvasView[ 'added' ] | undefined;
  /** what he drew and the server has not told of */
  coming?:    readonly string[] | undefined;
  /** which of the drawings that had this name it is */
  drawing:    number;
  /** more about the picked part stands over it */
  isCovered?: boolean;
  /** the numbers that were given before */
  given?:     CanvasView[ 'given' ] | undefined;
  /** the line he writes a new comment in */
  line?:      (Pointed & { node: ReactNode }) | undefined;
  name:       string;
  /** the comment pointer is on: a press means a spot, and picks nothing */
  onPoint?:   ((pointed: Pointed) => void) | undefined;
  onTool?:    ((tool: Mode | undefined) => void) | undefined;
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
  /** what he draws with; none is the hand that picks */
  tool?:    Mode | undefined;
  /** the parts with an edit of his that is held up */
  unsaved?: ReadonlySet<string> | undefined;
}
