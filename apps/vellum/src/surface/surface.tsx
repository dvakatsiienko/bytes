import type { CSSProperties, PointerEvent, ReactNode } from 'react';
import {
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { ReactZoomPanPinchContentRef } from 'react-zoom-pan-pinch';
import {
  MiniMap,
  TransformComponent,
  TransformWrapper,
} from 'react-zoom-pan-pinch';

import type { BoardView, CommentView } from '../../wire/index.ts';
import type { Spot } from '@/board';
import { Board, MOVED_EVENT, shortTitles } from '@/board';
import type { Rect, Size, View } from '@/geometry';
import {
  boundsOf,
  frameElement,
  frameRect,
  isFarTrip,
  MAX_SCALE,
  MIN_SCALE,
  revealRect,
  wheelView,
} from '@/geometry';
import type { Reframe } from '@/nav';
import { isInPlace, REFRAME_EVENT } from '@/nav';
import { keepView, takeView } from '@/surface/kept-view.ts';

/**
 * Every board it is given on one pan / zoom surface, placed where the canvas
 * places it. A board is a cover until clicked; a click makes it live (hover,
 * play), Esc or a click on the desk makes it a cover again.
 */
export const Surface = (props: SurfaceProps) => {
  const zoomRef = useRef<ReactZoomPanPinchContentRef>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<HTMLDivElement>(null);
  const deskRef = useRef<HTMLDivElement>(null);
  /** worked out before anything is drawn, so the boards never slide into place */
  const [ first, setFirst ] = useState<View>();
  const mapPressRef = useRef<MapPress | null>(null);
  const [ liveBoard, setLiveBoard ] = useState<string | null>(null);
  // the zoom in steps of a fifth: enough to say which bubbles touch, and no render for every wheel event
  const [ zoomStep, setZoomStep ] = useState(0);
  const bounds = useMemo(() => boundsOf(props.boards), [ props.boards ]);

  const shorts = useMemo(
    () => shortTitles(props.boards.map(({ title }) => title)),
    [ props.boards ],
  );

  const target = props.pin?.id ?? props.openComment?.toString();
  const targetRef = useRef<Target | undefined>(undefined);
  /** the element that is still to be shown: a board that loads has it later, and its fonts and pictures can push it away */
  const wantedRef = useRef<Wanted | undefined>(undefined);

  /** the view that shows an element in a surface of this size; nothing when it is in sight */
  const viewOf = (box: Rect, view: View | undefined, size?: Size) => {
    const wrapper = zoomRef.current?.instance.wrapperComponent;
    const board = props.boards.find(({ name }) => name === props.framed);
    if (!(wrapper && board)) return null;
    const x = board.x - bounds.x;
    const y = board.y - bounds.y;

    return frameElement(
      { h: box.h, w: box.w, x: x + box.x, y: y + box.y },
      { h: board.h, w: board.w, x, y },
      view,
      size ?? sizeOf(wrapper),
      coverOf(mapRef.current?.closest('.loupe-map'), wrapper),
    );
  };
  /** where the view is on its way to, or stands since; none once his hand is on it */
  const goalRef = useRef<View>(undefined);
  /** the boards on their way out before a far trip */
  const fadeRef = useRef<Animation>(undefined);
  /** a glide that still runs would write over a view set at once: only another one, of a frame, ends it */
  const land = ({ scale, x, y }: View, ms: number) => {
    const { current: zoom } = zoomRef;
    const isGliding = Boolean(zoom?.instance.animation);
    zoom?.setTransform(x, y, scale, ms === 0 && isGliding ? 1 : ms, 'easeOut');
  };
  /** near it glides; a far place fades over where it is, for a glide would show all that lies between */
  const goTo = (view: View, ms: number) => {
    const { current: zoom } = zoomRef;
    const from = viewNow();
    const wrapper = zoom?.instance.wrapperComponent;
    if (!(zoom && from && wrapper)) return;
    goalRef.current = view;
    if (ms > 0 && fadeRef.current) return;
    const content = contentRef.current;
    if (!content || ms === 0 || !isFarTrip(from, view, sizeOf(wrapper))) {
      land(view, ms);

      return;
    }
    const out = content.animate(
      { opacity: 0 },
      { duration: FADE_OUT_MS, easing: 'ease-in', fill: 'forwards' },
    );
    fadeRef.current = out;
    out.onfinish = () => {
      fadeRef.current = undefined;
      // where he asked to go meanwhile, maybe
      const { current: goal = view } = goalRef;
      land(goal, 0);
      out.cancel();
      content.animate(
        { opacity: [ 0, 1 ] },
        { duration: GLIDE_MS - FADE_OUT_MS, easing: 'ease-out' },
      );
    };
  };
  const stay = () => {
    fadeRef.current?.cancel();
    fadeRef.current = undefined;
  };
  useEffect(() => stay, []);
  const frameTarget = (box: Rect, view: View | undefined, ms: number) => {
    const next = viewOf(box, view);
    if (next) goTo(next, ms);

    return next ?? view;
  };
  const viewNow = (): View | undefined => {
    const state = zoomRef.current?.instance.state;

    return (
      state && { scale: state.scale, x: state.positionX, y: state.positionY }
    );
  };
  const handleTarget = (key: string, box: Rect) => {
    targetRef.current = { box, key };
    const wanted = wantedRef.current;
    if (wanted?.key !== key || performance.now() > wanted.until) return;
    // measured from where the view is going: on its way there it has a zoom nobody chose
    wanted.from = frameTarget(box, wanted.from, glideMs());
    wanted.isShown = true;
  };

  /** shows what the path opened: an element with its board around it, a board, or all of them */
  const showPlace = (from: View | undefined) => {
    wantedRef.current = undefined;
    isByHandRef.current = false;
    clearTimeout(boardFirstRef.current);
    if (!target) return frameNow();
    const wanted = {
      from,
      isShown: false,
      key:     target,
      until:   performance.now() + WANTED_MS,
    };
    wantedRef.current = wanted;
    if (targetRef.current?.key === target)
      return handleTarget(target, targetRef.current.box);
    // a board out of reach is no live frame yet, so it comes first; one that is there tells at once
    boardFirstRef.current = setTimeout(
      () => {
        if (wanted.isShown) return;
        frameNow();
        // it is judged from the board it finds itself on, not from where he came
        wanted.from = undefined;
      },
      from ? BOARD_FIRST_MS : 0,
    );
  };
  const boardFirstRef = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(boardFirstRef.current), []);
  /** the view is one he made himself, and no board or place asked for since */
  const isByHandRef = useRef(false);
  /** his own hand on the view ends all that would still move it */
  const letGo = () => {
    isByHandRef.current = true;
    goalRef.current = undefined;
    stay();
    wantedRef.current = undefined;
    clearTimeout(boardFirstRef.current);
  };

  /** the view of the board the path opened, or of them all */
  const framedIn = (size: Size) => {
    const board = props.boards.find(({ name }) => name === props.framed);

    return frameRect(
      board
        ? {
            h: board.h,
            w: board.w,
            x: board.x - bounds.x,
            y: board.y - bounds.y,
          }
        : { ...bounds, x: 0, y: 0 },
      size,
    );
  };
  // frames on a new target only: an answer refetches the job, and the view must not jump for it
  const frameNow = (ms = glideMs()) => {
    const wrapper = zoomRef.current?.instance.wrapperComponent;
    if (wrapper) goTo(framedIn(sizeOf(wrapper)), ms);
  };
  const revealBoard = (name: string) => {
    const zoom = zoomRef.current;
    const wrapper = zoom?.instance.wrapperComponent;
    const board = props.boards.find((candidate) => candidate.name === name);
    if (!(zoom && wrapper && board)) return;
    letGo();
    const { positionX, positionY, scale } = zoom.instance.state;
    const view = revealRect(
      { h: board.h, w: board.w, x: board.x - bounds.x, y: board.y - bounds.y },
      { scale, x: positionX, y: positionY },
      sizeOf(wrapper),
    );
    if (view) goTo(view, glideMs());
  };

  // the spot is read at the press: a hand that shakes moves the view, and the map refits to it under the pointer
  const handleMapPress = (event: PointerEvent) => {
    const map = mapRef.current;
    letGo();
    if (!map || event.button !== 0) return;
    const box = map.getBoundingClientRect();
    const scale = box.width / bounds.w;
    mapPressRef.current = {
      pointX: event.clientX,
      pointY: event.clientY,
      x:      (event.clientX - box.left) / scale,
      y:      (event.clientY - box.top) / scale,
    };
  };
  // the library reads any move at all as a drag, so a click with an unsteady hand never reached a click of its own
  const handleMapRelease = (event: PointerEvent) => {
    const press = mapPressRef.current;
    mapPressRef.current = null;
    const zoom = zoomRef.current;
    const wrapper = zoom?.instance.wrapperComponent;
    if (!(press && zoom && wrapper)) return;
    const moved = Math.hypot(
      event.clientX - press.pointX,
      event.clientY - press.pointY,
    );
    if (moved > CLICK_SLOP) return;
    const { scale } = zoom.instance.state;
    goTo(
      {
        scale,
        x: wrapper.clientWidth / 2 - press.x * scale,
        y: wrapper.clientHeight / 2 - press.y * scale,
      },
      glideMs(),
    );
  };
  /** the window has another size: what is open stays in sight */
  const refit = (before: Size) => {
    const known = targetRef.current;
    if (target && known?.key === target) {
      // he had moved on to something else: that stays
      if (isByHandRef.current && viewOf(known.box, viewNow(), before)) return;
      frameTarget(known.box, viewNow(), 0);
    } else if (!isByHandRef.current) frameNow(0);
  };
  const viewRef = useRef({ letGo, refit, showPlace });
  viewRef.current = { letGo, refit, showPlace };
  const start = useEffectEvent(() => {
    if (!deskRef.current) return;
    const size = sizeOf(deskRef.current);
    const kept = takeView(props.job, bounds, size);
    const view = kept?.view ?? framedIn(size);
    goalRef.current = view;
    isByHandRef.current = kept?.isByHand === true;
    // its board tells where the element is once it runs; back where he was it is in sight, and nothing moves
    if (target && !isByHandRef.current)
      wantedRef.current = {
        from:    kept?.view,
        isShown: false,
        key:     target,
        until:   performance.now() + WANTED_MS,
      };
    setZoomStep(stepOf(view));
    setFirst(view);
  });
  useLayoutEffect(() => start(), []);
  const keepNow = useEffectEvent(() => {
    const wrapper = zoomRef.current?.instance.wrapperComponent;
    const view = goalRef.current ?? viewNow();
    if (wrapper && view)
      keepView({
        corner:   { x: bounds.x, y: bounds.y },
        isByHand: isByHandRef.current,
        job:      props.job,
        size:     sizeOf(wrapper),
        view,
      });
  });
  useEffect(() => {
    const handleLeave = () => keepNow();
    window.addEventListener('pagehide', handleLeave);

    return () => window.removeEventListener('pagehide', handleLeave);
  }, []);
  const isPlacedRef = useRef(false);
  useEffect(() => {
    // the surface places itself once it stands
    if (!isPlacedRef.current) return;
    if (isInPlace()) viewRef.current.letGo();
    else viewRef.current.showPlace(goalRef.current ?? viewNow());
  }, [ props.place ]);

  const { isPointing } = props;
  useEffect(() => {
    if (isPointing) setLiveBoard(null);
  }, [ isPointing ]);

  // the library's wheel zoom adds to the scale (one notch could jump from 0.5 to the floor); this one multiplies
  const [ wrapper, setWrapper ] = useState<HTMLDivElement | null>(null);
  useEffect(() => {
    if (!wrapper) return;
    const handleWheel = (event: WheelEvent) => {
      const zoom = zoomRef.current;
      if (!zoom) return;
      event.preventDefault();
      viewRef.current.letGo();
      const box = wrapper.getBoundingClientRect();
      const { positionX, positionY, scale } = zoom.instance.state;
      const view = wheelView(
        { scale, x: positionX, y: positionY },
        {
          ctrlKey:   event.ctrlKey,
          deltaMode: event.deltaMode,
          deltaX:    event.deltaX,
          deltaY:    event.deltaY,
          metaKey:   event.metaKey,
          pointX:    event.clientX - box.left,
          pointY:    event.clientY - box.top,
        },
      );
      zoom.setTransform(view.x, view.y, view.scale, 0);
    };
    // a focused cover makes the browser scroll the clipped wrapper to it, which shifts every
    // board off its transform; the pan is ours (revealBoard), so the wrapper never scrolls
    const handleScroll = () => wrapper.scrollTo(0, 0);
    wrapper.addEventListener('wheel', handleWheel, { passive: false });
    wrapper.addEventListener('scroll', handleScroll);
    // a window made smaller or larger keeps what is open in sight; the first call is the size it has
    let isFirst = true;
    let again: ReturnType<typeof setTimeout> | undefined;
    let last = sizeOf(wrapper);
    const size = new ResizeObserver(() => {
      const before = last;
      last = sizeOf(wrapper);
      if (!isFirst) {
        viewRef.current.refit(before);
        // a glide on its way still ends where the old size put it
        clearTimeout(again);
        again = setTimeout(() => viewRef.current.refit(last), GLIDE_MS + 20);
      }
      isFirst = false;
    });
    size.observe(wrapper);

    return () => {
      wrapper.removeEventListener('wheel', handleWheel);
      wrapper.removeEventListener('scroll', handleScroll);
      size.disconnect();
      clearTimeout(again);
    };
  }, [ wrapper ]);

  useEffect(() => {
    // asked for again, it is shown as if he came from nowhere
    const handleReframe = (event: Event) => {
      if (!(event as CustomEvent<Reframe>).detail.isInPlace)
        viewRef.current.showPlace(undefined);
    };
    window.addEventListener(REFRAME_EVENT, handleReframe);

    return () => window.removeEventListener(REFRAME_EVENT, handleReframe);
  }, []);

  useEffect(() => {
    if (!liveBoard) return;
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setLiveBoard(null);
    };
    window.addEventListener('keydown', handleKey);

    return () => window.removeEventListener('keydown', handleKey);
  }, [ liveBoard ]);

  const boardListJSX = props.boards.map((board, index) => {
    return (
      <Board
        key = { board.file }
        board = { board }
        comments = { props.comments.filter((one) => one.board === board.file) }
        files = { props.boardFiles }
        isLive = { liveBoard === board.name }
        isPointing = { isPointing }
        job = { props.job }
        left = { board.x - bounds.x }
        line = { props.line?.board === board.file ? props.line : undefined }
        openComment = { props.openComment }
        pinId = { props.pin?.board === board.file ? props.pin.id : undefined }
        shortTitle = { shorts[ index ] }
        top = { board.y - bounds.y }
        zoom = { 2 ** (zoomStep / 4) }
        onDrawn = { props.onDrawn }
        onLive = { setLiveBoard }
        onReveal = { revealBoard }
        onSpot = { props.onSpot }
        onTarget = { handleTarget }
      />
    );
  });

  const miniListJSX = props.boards.map((board) => {
    const isFramed = board.name === props.framed;

    return (
      <div
        key = { board.file }
        className = {
          isFramed
            ? 'absolute bg-muted-foreground/60'
            : 'absolute bg-muted-foreground/30'
        }
        style = {{
          height: board.h,
          left:   board.x - bounds.x,
          top:    board.y - bounds.y,
          width:  board.w,
          ...(board.change && {
            boxShadow: `inset 0 0 0 ${ bounds.w / 130 }px var(--foreground)`,
          }),
        }}
      />
    );
  });

  if (!first) return <div ref = { deskRef } className = 'size-full' />;

  return (
    <TransformWrapper
      ref = { zoomRef }
      doubleClick = {{ disabled: true }}
      initialPositionX = { first.x }
      initialPositionY = { first.y }
      initialScale = { first.scale }
      limitToBounds = { false }
      maxScale = { MAX_SCALE }
      minScale = { MIN_SCALE }
      panning = {{ excluded: [ 'loupe-board-live', 'loupe-line' ] }}
      wheel = {{ disabled: true }}
      velocityAnimation = {{
        animationTime:    glideMs(),
        disabled:         glideMs() === 0,
        maxAnimationTime: GLIDE_MS,
      }}
      onInit = { (ref) => {
        setWrapper(ref.instance.wrapperComponent);
        isPlacedRef.current = true;
        window.dispatchEvent(new Event(MOVED_EVENT));
      } }
      onTransform = { (_ref, state) => {
        contentRef.current?.style.setProperty('--zoom', String(state.scale));
        setZoomStep(stepOf(state));
        window.dispatchEvent(new Event(MOVED_EVENT));
      } }>
      <TransformComponent
        infinite
        wrapperClass = { `loupe-surface !h-full !w-full ${ isPointing ? 'loupe-pointing' : '' }` }
        wrapperProps = {{
          'aria-label':  `${ props.title }, the boards`,
          // a press anywhere but on the live board, the desk past the boards included, ends it
          onPointerDown: (event) => {
            letGo();
            if (!(event.target as Element).closest('.loupe-board-live'))
              setLiveBoard(null);
            props.onPress();
          },
        }}>
        <div
          ref = { contentRef }
          className = 'relative'
          style = {
            {
              '--zoom': first.scale,
              height:   bounds.h,
              width:    bounds.w,
            } as CSSProperties
          }>
          { boardListJSX }
        </div>
      </TransformComponent>
      <div
        // in a window this narrow it would lie over the panel
        className = 'slab loupe-map absolute bottom-3 left-3 overflow-hidden rounded-2xl p-2 max-md:hidden'
        onPointerDown = { handleMapPress }
        onPointerUp = { handleMapRelease }>
        <MiniMap
          borderColor = 'var(--foreground)'
          height = { 120 }
          maskColor = 'color-mix(in srgb, var(--background) 45%, transparent)'
          width = { Math.round(
            Math.min(200, Math.max(80, (120 * bounds.w) / bounds.h)),
          ) }>
          <div
            ref = { mapRef }
            className = 'relative'
            style = {{ height: bounds.h, width: bounds.w }}>
            { miniListJSX }
          </div>
        </MiniMap>
      </div>
    </TransformWrapper>
  );
};

const sizeOf = ({ clientHeight, clientWidth }: Element): Size => ({
  h: clientHeight,
  w: clientWidth,
});

/** the zoom in steps of a fifth */
const stepOf = ({ scale }: Pick<View, 'scale'>) =>
  Math.round(Math.log2(scale) * 4);

/** the view travels fast enough to be followed and never waited for */
const glideMs = () =>
  matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : GLIDE_MS;
const GLIDE_MS = 200;
/** of a far trip, the rest of it fades in */
const FADE_OUT_MS = 80;

/** a board that loads, its late fonts and pictures: so long its element is still brought into sight */
const WANTED_MS = 4000;
/** a board that is live already tells where its element is in less than this */
const BOARD_FIRST_MS = 60;

/** where something lies over the surface, in its own px; nothing when it is not drawn */
const coverOf = (
  over: Element | null | undefined,
  surface: Element,
): Rect | undefined => {
  const box = over?.getBoundingClientRect();
  if (!box || box.width === 0) return undefined;
  const { left, top } = surface.getBoundingClientRect();

  return { h: box.height, w: box.width, x: box.left - left, y: box.top - top };
};

/** a press that moved this far, in screen px, is still a click */
const CLICK_SLOP = 4;

/** a press on the minimap: where the pointer was, and the spot of the canvas under it */
interface MapPress {
  pointX: number;
  pointY: number;
  x:      number;
  y:      number;
}

/** the open ask's pin or the open comment's element, and its box in board px */
interface Target {
  box: Rect;
  key: string;
}

interface Wanted {
  /** his view when he asked for it, then the one it got; none when it is shown from anew */
  from:    View | undefined;
  isShown: boolean;
  key:     string;
  until:   number;
}

interface SurfaceProps {
  /** where the job's boards are served */
  boardFiles:  string;
  boards:      readonly BoardView[];
  /** the ones that show a bubble */
  comments:    readonly CommentView[];
  /** the board to frame, by name; none frames them all */
  framed:      string | undefined;
  /** a click on a board picks an element for a comment */
  isPointing:  boolean;
  job:         string;
  line:        (Spot & { node: ReactNode }) | undefined;
  onDrawn:     (drawn: ReadonlyMap<number, boolean>) => void;
  /** a press anywhere on the desk or a board */
  onPress:     () => void;
  onSpot:      (spot: Spot) => void;
  openComment: number | undefined;
  /** the element to ring, and the file of its board */
  pin:         { board: string; id: string } | undefined;
  /** what the path opened; a new one frames again */
  place:       string;
  title:       string;
}
