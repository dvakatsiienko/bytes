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

import type { CommentView, ElementBox, ScreenView } from '../../wire/index.ts';
import type { Rect, Size, View, WheelRun } from '@/geometry';
import {
  boundsOf,
  frameElement,
  frameRect,
  isFarTrip,
  MAX_SCALE,
  MIN_SCALE,
  revealRect,
  wheelRun,
  wheelView,
} from '@/geometry';
import { useKeys } from '@/keys';
import type { Reframe } from '@/nav';
import { isInPlace, REFRAME_EVENT } from '@/nav';
import type { Spot } from '@/screen';
import {
  BUBBLE_PX,
  bubbleSpots,
  MOVED_EVENT,
  Screen,
  shortTitles,
} from '@/screen';
import { keepView, takeView } from '@/surface/kept-view.ts';

/**
 * Every screen it is given on one pan / zoom surface, placed where
 * `canvas.json` places it. A screen is a cover until clicked; a click makes it live (hover,
 * play), Esc or a click on the desk makes it a cover again.
 */
export const Surface = (props: SurfaceProps) => {
  const zoomRef = useRef<ReactZoomPanPinchContentRef>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<HTMLDivElement>(null);
  const deskRef = useRef<HTMLDivElement>(null);
  /** worked out before anything is drawn, so the screens never slide into place */
  const [ first, setFirst ] = useState<View>();
  const mapPressRef = useRef<MapPress | null>(null);
  const [ liveScreen, setLiveScreen ] = useState<string | null>(null);
  // the zoom in steps of a fifth: enough to say which bubbles touch, and no render for every wheel event
  const [ zoomStep, setZoomStep ] = useState(0);
  /** where the comments' elements are, as each screen says it */
  const [ boxes, setBoxes ] = useState<
    ReadonlyMap<string, ReadonlyMap<number, ElementBox>>
  >(new Map());
  const handleBoxes = (screen: string, now: ReadonlyMap<number, ElementBox>) =>
    setBoxes((all) =>
      now.size === 0 && !all.has(screen) ? all : new Map(all).set(screen, now),
    );
  const bounds = useMemo(() => boundsOf(props.screens), [ props.screens ]);

  const shorts = useMemo(
    () => shortTitles(props.screens.map(({ title }) => title)),
    [ props.screens ],
  );

  const target = props.pin?.id ?? props.openComment?.toString();
  const targetRef = useRef<Target | undefined>(undefined);
  /** the element that is still to be shown: a screen that loads has it later, and its fonts and pictures can push it away */
  const wantedRef = useRef<Wanted | undefined>(undefined);

  /** the view that shows an element in a surface of this size; nothing when it is in sight */
  const viewOf = (box: Rect, view: View | undefined, size?: Size) => {
    const wrapper = zoomRef.current?.instance.wrapperComponent;
    const screen = props.screens.find(({ name }) => name === props.framed);
    if (!(wrapper && screen)) return null;
    const x = screen.x - bounds.x;
    const y = screen.y - bounds.y;

    return frameElement(
      { h: box.h, w: box.w, x: x + box.x, y: y + box.y },
      { h: screen.h, w: screen.w, x, y },
      view,
      size ?? sizeOf(wrapper),
      [
        mapRef.current?.closest('.lens-map'),
        wrapper.closest('main')?.querySelector('header[data-over]'),
      ].flatMap((over) => coverOf(over, wrapper) ?? []),
    );
  };
  /** where the view is on its way to, or stands since; none once his hand is on it */
  const goalRef = useRef<View>(undefined);
  /** the screens on their way out before a far trip */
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

  /** when he last asked to be taken somewhere: a scroll from before that ends nothing any more */
  const askedAtRef = useRef(0);
  /** shows what the path opened: an element with its screen around it, a screen, or all of them */
  const showPlace = (from: View | undefined) => {
    askedAtRef.current = performance.now();
    wantedRef.current = undefined;
    isByHandRef.current = false;
    clearTimeout(screenFirstRef.current);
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
    // a screen out of reach is no live frame yet, so it comes first; one that is there tells at once
    screenFirstRef.current = setTimeout(
      () => {
        if (wanted.isShown) return;
        frameNow();
        // it is judged from the screen it finds itself on, not from where he came
        wanted.from = undefined;
      },
      from ? SCREEN_FIRST_MS : 0,
    );
  };
  const screenFirstRef = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(screenFirstRef.current), []);
  /** the view is one he made himself, and no screen or place asked for since */
  const isByHandRef = useRef(false);
  /** his own hand on the view ends all that would still move it */
  const letGo = () => {
    isByHandRef.current = true;
    goalRef.current = undefined;
    stay();
    wantedRef.current = undefined;
    clearTimeout(screenFirstRef.current);
  };

  /** the view of the screen the path opened, or of them all */
  const framedIn = (size: Size) => {
    const screen = props.screens.find(({ name }) => name === props.framed);

    return frameRect(
      screen
        ? {
            h: screen.h,
            w: screen.w,
            x: screen.x - bounds.x,
            y: screen.y - bounds.y,
          }
        : { ...bounds, x: 0, y: 0 },
      size,
    );
  };
  // frames on a new target only: an answer refetches the design, and the view must not jump for it
  const frameNow = (ms = glideMs()) => {
    const wrapper = zoomRef.current?.instance.wrapperComponent;
    if (wrapper) goTo(framedIn(sizeOf(wrapper)), ms);
  };
  const revealScreen = (name: string) => {
    const zoom = zoomRef.current;
    const wrapper = zoom?.instance.wrapperComponent;
    const screen = props.screens.find((candidate) => candidate.name === name);
    if (!(zoom && wrapper && screen)) return;
    letGo();
    const { positionX, positionY, scale } = zoom.instance.state;
    const view = revealRect(
      {
        h: screen.h,
        w: screen.w,
        x: screen.x - bounds.x,
        y: screen.y - bounds.y,
      },
      { scale, x: positionX, y: positionY },
      sizeOf(wrapper),
    );
    if (!view) return;
    askedAtRef.current = performance.now();
    goTo(view, glideMs());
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
    askedAtRef.current = performance.now();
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
    const kept = takeView(props.design, bounds, size);
    const view = kept?.view ?? framedIn(size);
    goalRef.current = view;
    isByHandRef.current = kept?.isByHand === true;
    // its screen tells where the element is once it runs; back where he was it is in sight, and nothing moves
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
        design:   props.design,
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
    if (isPointing) setLiveScreen(null);
  }, [ isPointing ]);

  // the library's wheel zoom adds to the scale (one notch could jump from 0.5 to the floor); this one multiplies
  const [ wrapper, setWrapper ] = useState<HTMLDivElement | null>(null);
  useEffect(() => {
    if (!wrapper) return;
    let run: WheelRun | undefined;
    const handleWheel = (event: WheelEvent) => {
      const zoom = zoomRef.current;
      if (!zoom) return;
      event.preventDefault();
      run = wheelRun(run, event.timeStamp);
      const isZoom = event.ctrlKey || event.metaKey;
      // it ends the trip, so what he scrolls next has nothing to spare
      if (isZoom) askedAtRef.current = 0;
      else if (run.began < askedAtRef.current) return;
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
    // screen off its transform; the pan is ours (revealScreen), so the wrapper never scrolls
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

  useKeys('screens', {
    does: { letGo: () => setLiveScreen(null) },
    is:   { isLive: liveScreen !== null },
  });

  const zoom = 2 ** (zoomStep / 4);
  const spots = useMemo(
    () =>
      bubbleSpots({
        boxes,
        // with them off he sees the one he opened from the list
        comments: props.comments.filter(
          ({ number }) => props.hasNumbers || number === props.openComment,
        ),
        screens: props.screens,
        size:    BUBBLE_PX,
        zoom,
      }),
    [
      boxes,
      props.comments,
      props.hasNumbers,
      props.openComment,
      props.screens,
      zoom,
    ],
  );
  const screenListJSX = props.screens.map((screen, index) => {
    return (
      <Screen
        key = { screen.file }
        comments = { props.comments.filter((one) => one.screen === screen.file) }
        design = { props.design }
        files = { props.screenFiles }
        isLive = { liveScreen === screen.name }
        isPointing = { isPointing }
        isTied = { props.isTied }
        left = { screen.x - bounds.x }
        line = { props.line?.screen === screen.file ? props.line : undefined }
        openComment = { props.openComment }
        pinId = { props.pin?.screen === screen.file ? props.pin.id : undefined }
        screen = { screen }
        shortTitle = { shorts[ index ] }
        spots = { spots }
        top = { screen.y - bounds.y }
        zoom = { zoom }
        onBoxes = { handleBoxes }
        onDrawn = { props.onDrawn }
        onLive = { setLiveScreen }
        onReveal = { revealScreen }
        onSpot = { props.onSpot }
        onTarget = { handleTarget }
        onTie = { props.onTie }
      />
    );
  });

  const miniListJSX = props.screens.map((screen) => {
    const isFramed = screen.name === props.framed;

    return (
      <div
        key = { screen.file }
        className = {
          isFramed
            ? 'absolute bg-muted-foreground/60'
            : 'absolute bg-muted-foreground/30'
        }
        style = {{
          height: screen.h,
          left:   screen.x - bounds.x,
          top:    screen.y - bounds.y,
          width:  screen.w,
          ...(screen.change && {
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
      panning = {{ excluded: [ 'lens-screen-live', 'lens-line' ] }}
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
        wrapperClass = { `lens-surface !h-full !w-full ${ isPointing ? 'lens-pointing' : '' }` }
        wrapperProps = {{
          'aria-label':  `${ props.title }, the screens`,
          // a press anywhere but on the live screen, the desk past the screens included, ends it
          onPointerDown: (event) => {
            letGo();
            if (!(event.target as Element).closest('.lens-screen-live'))
              setLiveScreen(null);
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
          { screenListJSX }
        </div>
      </TransformComponent>
      <div
        // in a window this narrow it would lie over the panel
        className = 'slab lens-map absolute bottom-3 left-3 overflow-hidden rounded-2xl p-2 max-md:hidden'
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

/** a screen that loads, its late fonts and pictures: so long its element is still brought into sight */
const WANTED_MS = 4000;
/** a screen that is live already tells where its element is in less than this */
const SCREEN_FIRST_MS = 60;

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

/** a press that moved this far, in window px, is still a click */
const CLICK_SLOP = 4;

/** a press on the minimap: where the pointer was, and the spot of the canvas under it */
interface MapPress {
  pointX: number;
  pointY: number;
  x:      number;
  y:      number;
}

/** the open decision's pin or the open comment's element, and its box in the screen's own px */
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
  /** where the design's screens are served */
  screenFiles: string;
  screens:     readonly ScreenView[];
  /** the ones that show a bubble */
  comments:    readonly CommentView[];
  /** the screen to frame, by name; none frames them all */
  framed:      string | undefined;
  /** a click on a screen picks an element for a comment */
  isPointing:  boolean;
  /** the open comment has its line and outline */
  isTied:      boolean;
  design:      string;
  line:        (Spot & { node: ReactNode }) | undefined;
  onDrawn:     (drawn: ReadonlyMap<number, boolean>) => void;
  /** a press anywhere on the desk or a screen */
  onPress:     () => void;
  onSpot:      (spot: Spot) => void;
  /** a press on the number of the open comment */
  onTie:       (() => void) | undefined;
  /** off, the screens have the open one's alone */
  hasNumbers:  boolean;
  openComment: number | undefined;
  /** the element to ring, and the file of its screen */
  pin:         { screen: string; id: string } | undefined;
  /** what the path opened; a new one frames again */
  place:       string;
  title:       string;
}
