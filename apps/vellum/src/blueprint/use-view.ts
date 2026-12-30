import type { RefObject } from 'react';
import {
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import type { ReactFlowInstance } from '@xyflow/react';

import type { BlueprintSpot, PictureView } from '../../wire/index.ts';
import { keepPlace, takePlace } from '@/blueprint/kept-place.ts';
import type { ArrowEdge, PartNode } from '@/blueprint/parts';
import type { Parts, Point } from '@/blueprint/place.ts';
import type {
  Drawn,
  Looking,
  Scene,
  Shown,
  ViewEvent,
} from '@/blueprint/view.ts';
import {
  drawnWith,
  firstLook,
  freeIn,
  holdsOf,
  isNarrow,
  isWholeAgain,
  lookAfter,
  lookBack,
  targetIn,
} from '@/blueprint/view.ts';
import type { Rect, Size, View } from '@/geometry';
import { isInPlace } from '@/nav';

/** the view on the drawing as the page has it: what happened is told here, `lookAfter` alone says where it goes, and the library moves there */
export const useView = (given: Given) => {
  const { cornerRef, deskRef, drawing, drawn, file, flowRef } = given;
  const { name, newTarget, open, openComment, picture, putRef, selected } =
    given;
  const lookingRef = useRef<Looking>(undefined);
  /** whether room was kept for the card when the view was last told of it */
  const roomRef = useRef(false);
  /** the first view is worked out before anything is drawn, so the drawing never jumps into its place */
  const [ first, setFirst ] = useState<View>();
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
  /** a card beside its part needs none */
  const keepsRoom = (is?: ViewEvent[ 'is' ]) =>
    given.isCovered &&
    (isNarrow(sizeNow()) ||
      is === 'wakes' ||
      (given.isAwake && is !== 'leaves') ||
      (selected !== undefined && cornerRef.current === selected));
  const sceneWith = (
    levels: ReadonlySet<string>,
    is?: ViewEvent[ 'is' ],
  ): Scene => {
    const made = levels === open ? drawn : drawnWith(file, levels);
    const size = sizeNow();
    const free = freeIn(size, keepsRoom(is));

    return {
      all:     made.all,
      drawing,
      file,
      free,
      hasOpen: levels.size > 0,
      holds:   holdsOf(file, made.seen, given.held),
      rects:   made.rects,
      size,
      target:  newTarget ?? targetIn(made, given.target, free),
    };
  };
  const tell = (event: ViewEvent, levels: ReadonlySet<string> = open) => {
    const at = viewNow();
    if (!lookingRef.current || !at || picture) return;
    // he asked for another view than the one that made room
    if (event.is === 'fits' || event.is === 'leaves')
      cornerRef.current = undefined;
    // these find his place anew, with that room or without; with nothing to show it stays, and the room that is free again is told
    if (
      [ 'fits', 'leaves', 'wakes' ].includes(event.is) ||
      (event.is === 'shows' && given.target)
    )
      roomRef.current = keepsRoom(event.is);
    const { looking, moves } = lookAfter(
      lookingRef.current,
      event,
      sceneWith(levels, event.is),
      at,
    );
    lookingRef.current = looking;

    for (const { isGlide, view } of moves)
      flowRef.current?.setViewport(
        { x: view.x, y: view.y, zoom: view.scale },
        { duration: isGlide ? glideMs() : 0 },
      );
  };
  /** the library is there a moment after the page: the way it was told of till then went nowhere */
  const begin = (flow: Flow) => {
    flowRef.current = flow;
    const { goal } = lookingRef.current ?? {};
    if (goal) flow.setViewport({ x: goal.x, y: goal.y, zoom: goal.scale });
  };
  const keep = () => {
    const view = viewNow();
    if (lookingRef.current && view) keepPlace(name, lookingRef.current, view);
  };

  // a screen he is in stays, whatever becomes of the drawing
  const start = useEffectEvent(() => {
    const scene = sceneWith(open);
    const { looking, view } =
      lookBack(scene, picture ? undefined : takePlace(name, drawing)) ??
      firstLook(scene, isInPlace(), picture);
    lookingRef.current = looking;
    roomRef.current = keepsRoom();
    setFirst(view);
  });
  useLayoutEffect(() => start(), []);

  const redraw = useEffectEvent(() =>
    tell({ is: 'drawn', isHis: given.isDrawnByHim }),
  );
  // before it is painted: what he looks at stays where it was
  useLayoutEffect(() => redraw(), [ drawing, drawn.rects ]);

  const show = (inPlace: boolean) => {
    const isPut = selected !== undefined && putRef.current === selected;
    tell({ is: 'shows', isInPlace: inPlace, isPut });
    if (isPut) putRef.current = undefined;
    // another pick has its own room, and so has this one the next time
    if (cornerRef.current !== selected) cornerRef.current = undefined;
  };
  const showPicked = useEffectEvent(() => show(isInPlace()));
  useEffect(() => showPicked(), [ selected, openComment ]);
  /** the card took room of the drawing, or gave it back */
  const cover = () => {
    const isCovered = keepsRoom();
    if (isCovered === roomRef.current) return;
    roomRef.current = isCovered;
    tell({ is: 'covers', isCovered });
  };
  const coverNow = useEffectEvent(cover);
  useEffect(() => coverNow(), [ given.isCovered ]);

  /** of what he sees, on the drawing */
  const middleNow = (): Point => {
    const { scale, x, y } = viewNow() ?? { scale: 1, x: 0, y: 0 };
    const { h, w } = sizeNow();

    return { x: (w / 2 - x) / scale, y: (h / 2 - y) / scale };
  };
  /** what he sees with nothing over it, on the drawing */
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
  const shownNow = (): Shown => lookingRef.current?.shown ?? 'all';
  /** with nothing of these open he is back at the whole he began with */
  const isBackAtWhole = (levels: ReadonlySet<string>) =>
    lookingRef.current !== undefined &&
    isWholeAgain(lookingRef.current, { hasOpen: levels.size > 0 });
  /** a wheel, a drag or a pinch of his moves the view, unless it is a glide of ours */
  const handleMoved = (event: unknown) => {
    const { goal, shown } = lookingRef.current ?? {};
    // it comes with every frame of a pan, and says something new once
    if (event && (goal || shown !== 'place')) tell({ is: 'moves' });
  };

  return {
    begin,
    cover,
    first,
    handleMoved,
    isBackAtWhole,
    keep,
    middleNow,
    show,
    shownNow,
    sightNow,
    sizeNow,
    tell,
    viewNow,
  };
};

/** the view travels fast enough to be followed and never waited for */
const glideMs = () =>
  matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 200;

type Flow = ReactFlowInstance<PartNode, ArrowEdge>;

interface Given {
  /** the pick whose card found no spot beside it */
  cornerRef:    RefObject<string | undefined>;
  deskRef:      RefObject<HTMLElement | null>;
  drawing:      number;
  drawn:        Drawn;
  file:         Parts;
  flowRef:      RefObject<Flow | undefined>;
  /** what he writes on or has picked: an edit leaves it where he sees it */
  held:         BlueprintSpot | undefined;
  isAwake:      boolean;
  /** there is a card about the picked part */
  isCovered:    boolean;
  /** he drew something the server has not told of */
  isDrawnByHim: boolean;
  name:         string;
  /** where the words of a new arrow come */
  newTarget:    Scene[ 'target' ];
  open:         ReadonlySet<string>;
  openComment:  number | undefined;
  picture:      PictureView | undefined;
  /** what he has just put somewhere, until the view was told */
  putRef:       RefObject<string | undefined>;
  selected:     string | undefined;
  target:       BlueprintSpot | undefined;
}
