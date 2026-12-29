import {
  useEffect,
  useEffectEvent,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { CSSProperties } from 'react';
import type { ReactFlowInstance } from '@xyflow/react';
import { Background, ConnectionMode, ReactFlow } from '@xyflow/react';
import { flushSync } from 'react-dom';

import { seenWith } from '../../layout/index.ts';
import type { BlueprintSpot, CommentView } from '../../wire/index.ts';
import {
  blueprintHome,
  blueprintPath,
  isArrow,
  isLevel,
  isPlaced,
  kindOf,
} from '../../wire/index.ts';
import { isEndInside, setFor } from '@/blueprint/arrow-ends.ts';
import type { HeldEnd } from '@/blueprint/arrow-ends.ts';
import { AwakeSheet, ScreenBar, sheetOf, useAwake } from '@/blueprint/awake';
import { editDrawing, useScreens } from '@/blueprint/client.ts';
import type { NewShape } from '@/blueprint/draw.ts';
import type { DrawingProps } from '@/blueprint/drawing-props.ts';
import { DrawnArrow, EndInHand } from '@/blueprint/drawn-arrow';
import { DrawnShape } from '@/blueprint/drawn-shape';
import { EndGrips } from '@/blueprint/end-grips';
import type { Along, Hand, Held } from '@/blueprint/hand.ts';
import { withMoved } from '@/blueprint/hand.ts';
import { HeldPlace } from '@/blueprint/held-place';
import { keepPlace, takePlace } from '@/blueprint/kept-place.ts';
import { LineHolder, Marks } from '@/blueprint/marks';
import { keepOpenLevels } from '@/blueprint/open-levels.ts';
import { usePartsKept } from '@/blueprint/part-drafts.ts';
import { PartPanel } from '@/blueprint/part-panel';
import type { ArrowEdge, PartNode } from '@/blueprint/parts';
import { edgeTypes, Heads, nodeTypes } from '@/blueprint/parts';
import { PickingFrame } from '@/blueprint/picking-frame';
import { isPictured, usePictureDrawn } from '@/blueprint/picture-drawn.ts';
import type { Parts, Point } from '@/blueprint/place.ts';
import {
  arrowAt,
  boxOf,
  closedOver,
  nameOf,
  neededFor,
  partRead,
  pointOf,
  spotAt,
} from '@/blueprint/place.ts';
import { ELSEWHERE, idAt, KEYS_OF } from '@/blueprint/press.ts';
import type { Press } from '@/blueprint/press.ts';
import { SaidNote } from '@/blueprint/said-note.tsx';
import {
  CLOSED,
  NO_PANEL,
  NOT_SAVED,
  PART_NOT_SAVED,
  saysDrag,
  saysPut,
  SEVERAL,
  STEP_NOT_SAVED,
  STOPS,
} from '@/blueprint/says.ts';
import {
  idsInView,
  pictureUrl,
  shapesOf,
  useInView,
} from '@/blueprint/screens.ts';
import { cursorOf, SizeHandles } from '@/blueprint/size-handles';
import { TypedPart } from '@/blueprint/typed-part';
import { useByTab } from '@/blueprint/use-by-tab.ts';
import { useCopies } from '@/blueprint/use-copies.ts';
import { useDeskChanges } from '@/blueprint/use-desk-changes.ts';
import { useDraw } from '@/blueprint/use-draw.ts';
import { useEnds } from '@/blueprint/use-ends.ts';
import { useFlow } from '@/blueprint/use-flow.ts';
import { useFrame } from '@/blueprint/use-frame.ts';
import { useHand } from '@/blueprint/use-hand.ts';
import { useHold } from '@/blueprint/use-hold.ts';
import { useNote } from '@/blueprint/use-note.ts';
import { useOpen } from '@/blueprint/use-open.ts';
import { useNewArrow, usePartLine } from '@/blueprint/use-part-line.ts';
import type { NewPart } from '@/blueprint/use-part-line.ts';
import { usePress } from '@/blueprint/use-press.ts';
import { useRemove } from '@/blueprint/use-remove.ts';
import { useSeveral } from '@/blueprint/use-several.ts';
import { useWriting } from '@/blueprint/use-writing.ts';
import type { Drawn, Looking, Scene, ViewEvent } from '@/blueprint/view.ts';
import {
  drawnWith,
  firstLook,
  freeIn,
  holdsOf,
  isWholeAgain,
  lookAfter,
  lookBack,
  targetIn,
} from '@/blueprint/view.ts';
import { walksOf } from '@/blueprint/walks.ts';
import type { Wear } from '@/blueprint/wear.ts';
import { grownBy } from '@/blueprint/wear.ts';
import { ZoomBar } from '@/blueprint/zoom-bar';
import type { Rect, Size, View } from '@/geometry';
import { MAX_SCALE, MIN_SCALE } from '@/geometry';
import type { Way } from '@/keys';
import { spokenOf, useKeys } from '@/keys';
import { isInPlace, leadOn } from '@/nav';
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
  const target: BlueprintSpot | undefined =
    selected === undefined ? opened : { part: selected };
  /** as the file has them, with every level closed */
  const file: Parts = useMemo(
    () => new Map(Object.entries(props.parts)),
    [ props.parts ],
  );
  const writing = useWriting(blueprintHome(name), !picture);
  const { hold, holdStill, open, openIds } = useOpen({
    drawing,
    file,
    isComment: opened !== undefined,
    name,
    only:      picture?.open,
    target,
    written:   [ line?.spot, writing.spot ],
  });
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
  const isAway = (spot: BlueprintSpot) =>
    closedOver(file, seen, open, spot) !== undefined;
  const screenRects = useMemo(
    () => new Map([ ...rects ].filter(([ id ]) => kindOf(id) === 'screen')),
    [ rects ],
  );
  const screens = useScreens(name, screenRects.size > 0);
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
  const [ severalIds, setSeveralIds ] = useState<readonly string[]>([]);

  const newRef = useRef<NewPart>(undefined);
  /** `isInHand`: he put it there himself, so his zoom stays */
  const pick = (id: string | undefined, isInHand = false) => {
    // its number may still be another one's
    if (id !== undefined && coming?.includes(id)) return;
    // said of what he was on; what comes to his hand by itself says its own
    if (!isInHand) setNote(undefined);
    if (severalIds.length > 0) setSeveralIds([]);
    newRef.current = undefined;
    // a comment that is open is let go of like a part
    if (id !== selected || talk?.openComment !== undefined)
      leadOn(blueprintPath(name, id), isInHand);
  };
  const isOver = selected !== undefined || talk?.openComment !== undefined;
  if (isOver && severalIds.length > 0) setSeveralIds([]);
  const several = useSeveral({
    coming,
    drawn,
    file,
    ids:    severalIds,
    isOver,
    name,
    onWait: () => {
      setNote({ says: STEP_NOT_SAVED });
    },
    open,
    pick,
    picked: lit === selected && isPlaced(file.get(lit ?? '')) ? lit : undefined,
    selected,
    setIds: setSeveralIds,
  });
  const toDesk = () => deskRef.current?.focus({ preventScroll: true });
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
    const free = freeIn(size, props.isCovered);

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
            says: line
              ? `${ file.get(first)?.text || first } stays open: you write a comment in it`
              : 'a comment is open here',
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
    if (isWhole && selected !== undefined) leadOn(blueprintPath(name));
    else
      leadOn(
        over === undefined ? location.pathname : blueprintPath(name, over),
      );
    keepOpenLevels(name, drawing, left);

    return left;
  };
  const closeLevel = (id: string) => closeLevels([ id ], id);
  const closeAll = () => {
    // the whole is what he asked for, and no screen stands over that
    if (awake) letScreenGo();
    tell({ is: 'fits' }, closeLevels([ ...open ]));
    // its button rests now, and a key pressed next is for the drawing
    deskRef.current?.focus({ preventScroll: true });
  };
  const wakeScreen = (id: string) => {
    const screen = screens?.[ id ];
    const rect = rects.get(id);
    if (!screen || !('file' in screen) || !rect || awake?.id === id) return;
    const sheet = sheetOf(rect, screen);
    const image = pictureUrl(name, id, screen, theme);
    void wake({ ...screen, id, image, sheet }).then((isDone) => {
      if (!isDone) letScreenGoRef.current();
    });
    tell({ screen: { id, sheet }, is: 'wakes' });
  };
  const letScreenGo = (levels: ReadonlySet<string> = open) => {
    letGo();
    tell({ is: 'leaves' }, levels);
  };
  // a wake can fail after the drawing changed, and the view is to know the one that is there then
  const letScreenGoRef = useRef(letScreenGo);
  const keepNow = useEffectEvent(() => {
    const view = viewNow();
    if (lookingRef.current && view) keepPlace(name, lookingRef.current, view);
  });
  useLayoutEffect(() => {
    letScreenGoRef.current = letScreenGo;
  });
  // the browser may bring this very page back, and then no screen runs and the view knows it
  useEffect(() => {
    const handleLeave = () => {
      letScreenGoRef.current();
      keepNow();
    };
    window.addEventListener('pagehide', handleLeave);

    return () => window.removeEventListener('pagehide', handleLeave);
  }, []);
  const zoom = (isIn: boolean) => tell({ is: 'zooms', isIn });

  useInView(name, screenRects, theme, () => ({
    size: sizeNow(),
    view: viewNow(),
  }));

  // a screen he is in stays, whatever becomes of the drawing
  const start = useEffectEvent(() => {
    const scene = sceneWith(open);
    const { looking, view } =
      lookBack(scene, picture ? undefined : takePlace(name, drawing)) ??
      firstLook(scene, isInPlace(), picture);
    lookingRef.current = looking;
    setFirst(view);
  });
  useLayoutEffect(() => start(), []);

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
  const pan = (way: Way) => tell({ is: 'pans', way });
  const { closeOne, goIn, stepOut, walk } = walksOf({
    at:   several.ids[ 0 ] ?? picked ?? (target && sectionIn(target)),
    closeLevel,
    coming,
    drawn,
    file,
    from: several.ids[ 0 ] ?? lit,
    middleNow,
    open,
    openLevel,
    pick,
    selected,
    toDesk,
  });
  /** the corner of what a spot is on, now */
  const cornerOf = (
    spot: BlueprintSpot,
    now: Pick<Drawn, 'rects' | 'routes'> = drawn,
  ): Point | undefined =>
    'part' in spot
      ? boxOf(parts, now.rects, now.routes, seen.drawnAs(spot.part))
      : pointOf(now.rects, seen, spot);
  const point = (at: Point, spot: BlueprintSpot) => {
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
  const isComing = (id: string | null | undefined) =>
    typeof id === 'string' && coming?.includes(id) === true;
  const handlePutAll = (held: Held, others: readonly Along[]) => {
    if ([ held, ...others ].some((one) => isComing(one.in)))
      return setNote({ says: NOT_SAVED });
    if (held.closed) return setNote({ says: CLOSED });
    if (!held.isPut) return;
    holdStill(held.hold);
    several.put(held, endWith());
  };
  const handlePut = (held: Held) => {
    if (held.isCopy)
      return held.closed ? setNote({ says: CLOSED }) : copies.drop(held);
    if (held.others) return handlePutAll(held, held.others);
    if (isComing(held.in)) {
      pick(held.id, true);

      return setNote({ of: held.id, says: NOT_SAVED });
    }
    if (held.closed) {
      pick(held.id, true);

      return setNote({ of: held.id, says: CLOSED });
    }
    if (held.isPut) {
      holdStill(held.hold);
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
    const { id, taken, why } = put;
    const arrow = file.get(id);
    if (!arrow || !isArrow(arrow)) return;
    if (!isLeft) pick(id, true);
    if (isComing(taken)) return setNote({ of: id, says: PART_NOT_SAVED });
    if (isEndInside(arrow, drawn, put))
      return setNote({
        of:   id,
        says: 'it still ends in there',
      });
    const set = setFor(arrow, drawn, put);
    if (set)
      editDrawing(name, { does: 'change', part: id, set }, { hold: endWith() });
    if (why) setNote({ of: id, says: why });
  };
  const toCanvas = (at: Point) =>
    flowRef.current?.screenToFlowPosition(at, { snapToGrid: false });
  const shapes = useMemo(() => shapesOf(screens, file), [ screens, file ]);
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
  const frame = useFrame({
    drawn,
    file,
    had:      several.had,
    isComing,
    onPicked: several.pickAll,
    open,
    toCanvas,
  });
  const isBusy = [
    awake,
    picture,
    line,
    props.onPoint,
    tool,
    writing.draft,
    frame.rect,
  ].some(Boolean);
  /** it stands there by itself and is his to change: one of the many arrows a closed level draws as one is in no hand */
  const isAtHand =
    chosen !== undefined &&
    lit === selected &&
    !seen.bundles.has(selected ?? '') &&
    !isComing(selected) &&
    !isBusy;
  const hasGrips = isAtHand && !isPanning && isArrow(chosen);
  /** a design's screen has nothing to set */
  const worn = (several.ids.length > 0 ? several.ids : [ selected ?? '' ]).filter(
    (id) => file.has(id) && kindOf(id) !== 'screen',
  );
  const canWear =
    worn.length > 0 && (several.ids.length > 0 ? !isBusy : isAtHand);
  /** the picked part whose panel he asked for, though there is something to read on it; it goes with the pick */
  const [ askedOn, setAskedOn ] = useState<string>();
  if (askedOn !== undefined && askedOn !== selected) setAskedOn(undefined);
  const isToRead =
    several.ids.length === 0 &&
    isPlaced(chosen) &&
    (Boolean(chosen.description) || isLevel(chosen));
  const hasPanel = canWear && (!isToRead || askedOn === selected);
  const wear = (set: Wear) => {
    newRef.current = undefined;
    if (several.ids.length > 0) return several.wear(set);
    if (selected === undefined) return;
    const grown = grownBy(file, drawn, selected, set);
    if (grown) holdStill(grown.hold);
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
  const moved = ends.held?.moved ?? (held?.isCopy ? undefined : hand.moved);
  /** what he made by keys comes to his hand once it has its number */
  const pickMade = (ids: readonly string[]) => {
    if (props.onPoint || line || talk?.openComment !== undefined) return;
    if (ids.length > 1) return several.pickAll(ids);
    [ putRef.current ] = ids;
    pick(ids[ 0 ], true);
  };
  const partLine = usePartLine({
    added:     props.added,
    drawn,
    file,
    highest:   props.given ?? {},
    holdStill,
    isBusy:    [ awake, held, ends.held, props.onPoint, tool ].some(Boolean),
    name,
    newArrow,
    newRef,
    onEmptied: (id, was) => removePart(id, was),
    onMade:    (id) => {
      pickMade([ id ]);
      newRef.current = { on: id };
    },
    open,
    openIds,
    selected,
    toDesk,
    writing,
  });
  const select = () => {
    const isNew = newRef.current && newRef.current.on === selected;
    newRef.current = undefined;
    // a comment he has open is no part, and stays
    if (isNew && talk?.openComment === undefined) pick(undefined, true);
    props.onTool?.(undefined);
  };
  useImperativeHandle(props.ref, () => ({ select }));
  const handleDrawn = (shape: NewShape) => {
    // the section's own number may change yet
    if (isComing(shape.in)) return setNote({ says: NOT_SAVED });
    if (shape.takes.some(isComing)) return setNote({ says: PART_NOT_SAVED });
    setNote(undefined);
    // the others are drawn in a row
    if (shape.kind === 'text') props.onTool?.(undefined);
    partLine.addNew(shape);
  };
  const reword = (id: string | undefined) => {
    if (id === undefined || !file.has(id) || kindOf(id) === 'screen' || awake)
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
    onClosed: () => setNote({ says: CLOSED }),
    onDrawn:  handleDrawn,
    onNone:   (why) => setNote({ says: why }),
    open,
    toCanvas,
    tool,
  });
  /** what he sees with nothing over it, on the canvas */
  const sightNow = (): Rect => {
    const { free } = sceneWith(open);
    const { scale, x, y } = viewNow() ?? { scale: 1, x: 0, y: 0 };

    return {
      h: free.h / scale,
      w: free.w / scale,
      x: -x / scale,
      y: -y / scale,
    };
  };
  const placeShape = () => {
    if (viewNow()) pen.place(sightNow());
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
  const heldId = held?.isCopy ? undefined : (held?.id ?? ends.held?.id);
  const { endWith } = useHold(name, heldId, (part) => {
    putBack();
    const isAlone = part === selected;
    setNote({
      ...(isAlone && { of: part }),
      says: `another window of yours holds ${ isAlone ? 'it' : 'one of them' }`,
    });
  });
  /** as it is drawn, with the part he holds under his hand */
  const [ rectsNow, routesNow ] = useMemo(
    () => withMoved(drawn, moved),
    [ moved, drawn ],
  );
  const nudge = (way: Way) => {
    const [ first, ...others ] = several.roots;
    if (first !== undefined) {
      if (!held) several.take();
      hand.nudge(first, way, others);
    } else if (selected !== undefined && isPlaced(file.get(selected)))
      hand.nudge(selected, way);
  };
  const stretch = (way: Way) => {
    if (canSize && selected !== undefined) hand.stretch(selected, way);
  };
  /** where his mouse is in the window; none beside the drawing or on what lies over it */
  const mouseRef = useRef<Point>(undefined);
  const copies = useCopies({
    copied:    props.copied,
    drawing,
    drawn,
    file,
    highest:   props.given ?? {},
    holdStill,
    ids:       several.ids.length > 0 ? several.ids : [ selected ?? '' ],
    isComing,
    mouseNow:  () => mouseRef.current,
    move:      several.move,
    name,
    onMade:    pickMade,
    open,
    sayClosed: () => setNote({ says: CLOSED }),
    setNote,
    sightNow,
    toCanvas,
  });
  const { remove, removePart, step } = useRemove({
    drawn,
    file,
    holdStill,
    name,
    open,
    pick,
    selected,
    setNote,
    several,
    toDesk,
  });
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
      copy:      copies.copy,
      cut:       copies.cut,
      duplicate: copies.duplicate,
      endCut:    copies.endCut,
      fit:       () => tell({ is: 'fits' }),
      goToPanel: () => {
        // it has to stand there before it can take the focus
        flushSync(() => setAskedOn(selected));
        const panel = deskRef.current?.querySelector('[data-panel]');
        // several of other colours have none that is pressed
        const now =
          panel?.querySelector<HTMLElement>('[aria-pressed=true]') ??
          panel?.querySelector('button');
        if (now) now.focus();
        else setNote({ ...(selected && { of: selected }), says: NO_PANEL });
      },
      leavePanel: toDesk,
      freeEnd:    ends.free,
      goIn,
      goToArrow:  () => pick(arrowOn),
      goToEnd:    (end) => {
        deskRef.current?.focus({ preventScroll: true });
        ends.goTo(end === 'none' ? undefined : end);
      },
      letScreenGo,
      moveEnd:      ends.moveBy,
      nudge,
      openOver:     () => lit !== undefined && openLevel(lit),
      paintNothing: () => undefined,
      pan,
      paste:        copies.paste,
      pickAll:      several.level,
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
      wake:   () => selected !== undefined && wakeScreen(selected),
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
      hasCut:    copies.cutNow.size > 0,
      hasPanel:  canWear,
      isAwake:   awake !== undefined,
      isHolding: held !== undefined || ends.held !== undefined,
      picked:
        selected === undefined
          ? several.ids.length > 0
            ? 'several'
            : undefined
          : isCovered
            ? 'covered'
            : KEYS_OF[ kindOf(selected) ],
    },
  });

  useKeys('tools', {
    does: {
      drop:      () => props.onTool?.(undefined),
      dropShape: () => {
        pen.drop();
        frame.drop();
      },
      pick:  (next) => props.onTool?.(next),
      place: placeShape,
      select,
    },
    is: {
      isDrawing: pen.isDrawing || frame.rect !== undefined,
      isHand:    isPanning,
      tool,
    },
  });

  const { handleMouse, handlePress, handleRelease } = usePress({
    askPanel:  setAskedOn,
    awake:     awake?.id,
    closeLevel,
    deskRef,
    ends,
    file,
    frame,
    hand,
    isComing,
    isPanning,
    isPicture: picture !== undefined,
    letScreenGo,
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
    several,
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
    frame.move();
  };
  const shownIds = frame.ids ?? several.ids;
  const litAll = new Set(
    shownIds.length > 0 || lit === undefined ? shownIds : [ lit ],
  );
  const hasLevels = useMemo(() => [ ...file.values() ].some(isLevel), [ file ]);
  const { edges, nodes } = useFlow({
    awake:    awake?.id,
    screens,
    comments: talk?.hasNumbers ? talk.comments : undefined,
    copy:     held?.isCopy ? hand.moved : undefined,
    cut:      copies.cutNow,
    drawn,
    file,
    hasLevels,
    held,
    lit:      litAll,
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
    (awake || screens?.[ barId ]) &&
    !picture &&
    !line &&
    !props.onPoint ? (
      <ScreenBar
        isAwake = { awake !== undefined }
        isCovered = { props.isCovered === true }
        rect = { barRect }
        screen = { screens?.[ barId ] }
        why = { why?.id === barId ? why.says : undefined }
        from = {{
          blueprint: name,
          comments:
            talk?.comments.filter(
              ({ spot, state }) => partIn(spot) === barId && state === 'open',
            ).length ?? 0,
          part: barId,
        }}
        onLetGo = { () => letScreenGo() }
        onWake = { () => wakeScreen(barId) }
      />
    ) : null;
  const isNoted =
    note !== undefined &&
    (note.of === undefined ||
      note.of === selected ||
      note.of === `comment ${ talk?.openComment }`);
  const isSaid = isNoted ? note.says : undefined;
  const { shape } = pen;
  const { comments = NONE, hasNumbers, openComment } = talk ?? {};
  const numbered = useMemo(
    () =>
      hasNumbers
        ? comments
        : comments.filter(({ number }) => number === openComment),
    [ comments, hasNumbers, openComment ],
  );
  const marks = talk && {
    before:      held?.resize && rects,
    comments:    numbered,
    home:        blueprintHome(name),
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
    ? CLOSED
    : held?.resize?.stop
      ? STOPS[ held.resize.stop ]
      : isSaid;
  const isDrawn = usePictureDrawn(
    picture &&
      isPictured(
        // one outside of it is not asked for, so its picture may never come
        idsInView(screenRects, picture, { h: innerHeight, w: innerWidth }),
        screens,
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
        held ? ({ '--in-hand': cursorOf(held) } as CSSProperties) : undefined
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
        const isBusy =
          awake ||
          line ||
          several.ids.length > 0 ||
          talk?.openComment !== undefined;
        if (lit === undefined && !isBusy && !props.onPoint)
          pick(partRead(parts, rects));
      } }
      onLostPointerCapture = { () => {
        hand.letGo();
        ends.letGo();
        pen.drop();
        frame.drop();
      } }
      onMouseDownCapture = { handleMouse }
      onPointerCancel = { () => {
        putBack();
        pen.drop();
        frame.drop();
      } }
      onPointerDown = { handlePress }
      onPointerLeave = { () => {
        mouseRef.current = undefined;
      } }
      onPointerMove = { (event) => {
        mouseRef.current =
          event.pointerType === 'touch' || idAt(event.target) === ELSEWHERE
            ? undefined
            : { x: event.clientX, y: event.clientY };
        hand.move(event);
        ends.move(event);
        pen.move(event);
        frame.move(event);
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
          { frame.rect ? <PickingFrame rect = { frame.rect } /> : null }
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
          !frame.rect &&
          !writing.draft ? (
            <SizeHandles rect = { sizeRect } />
          ) : null }
          { hasGrips && route ? (
            <EndGrips corners = { route.corners } on = { ends.on } />
          ) : null }
          { hasPanel && !ends.held && !held ? (
            <PartPanel
              ids = { worn }
              isCovered = { props.isCovered === true }
              isGroup = { several.ids.length > 0 }
              marks = { marks }
              parts = { worn.flatMap((id) => file.get(id) ?? []) }
              rects = { rects }
              route = { route }
              routes = { routesNow }
              onLeave = { toDesk }
              onSet = { wear }
            />
          ) : null }
          { ends.held ? <EndInHand drawn = { drawn } held = { ends.held } /> : null }
          { awake ? (
            <AwakeSheet
              key = { awake.id }
              awake = { awake }
              canPress = { !props.onPoint }
              onEscape = { () => letScreenGo() }
            />
          ) : null }
          { barJSX }
          { partLine.line ? (
            <TypedPart
              key = { writing.line }
              { ...partLine.line }
              beside = { writing.draft?.beside }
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
      { says === undefined ? null : <SaidNote note = { note } says = { says } /> }
      <p aria-live = 'polite' className = 'sr-only'>
        { awake
          ? `${ awake.title } is awake, ${ spokenOf('back') } lets it go`
          : lit === undefined
            ? several.ids.length > 0
              ? `${ several.ids.length } parts picked`
              : ''
            : (ends.says ?? nameOf(parts, lit)) }
      </p>
    </section>
  );
};

/** the view travels fast enough to be followed and never waited for */
const glideMs = () =>
  matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 200;

const NONE: readonly CommentView[] = [];
const partIn = (spot: BlueprintSpot | undefined) =>
  spot && 'part' in spot ? spot.part : undefined;
const sectionIn = (spot: BlueprintSpot) =>
  'part' in spot ? undefined : spot.in;
