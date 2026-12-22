import type { PointerEvent } from 'react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { ReactZoomPanPinchContentRef } from 'react-zoom-pan-pinch';
import {
  MiniMap,
  TransformComponent,
  TransformWrapper,
} from 'react-zoom-pan-pinch';

import type { BoardView } from '../../wire/index.ts';
import { Board } from '@/board';
import type { Rect } from '@/geometry';
import {
  boundsOf,
  frameRect,
  MAX_SCALE,
  MIN_SCALE,
  revealRect,
  wheelView,
} from '@/geometry';
import { REFRAME_EVENT } from '@/nav';

/**
 * Every board it is given on one pan / zoom surface, placed where the canvas
 * places it. A board is a cover until clicked; a click makes it live (hover,
 * play), Esc or a click on the desk makes it a cover again.
 */
export const Surface = (props: SurfaceProps) => {
  const zoomRef = useRef<ReactZoomPanPinchContentRef>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<HTMLDivElement>(null);
  const mapPressRef = useRef<MapPress | null>(null);
  const [ liveBoard, setLiveBoard ] = useState<string | null>(null);
  const bounds = useMemo(() => boundsOf(props.boards), [ props.boards ]);

  // frames on a new target only: an answer refetches the job, and the view must not jump for it
  const frameNow = () => {
    const zoom = zoomRef.current;
    const wrapper = zoom?.instance.wrapperComponent;
    if (!(zoom && wrapper)) return;
    const board = props.boards.find(
      (candidate) => candidate.name === props.framed,
    );
    const rect: Rect = board
      ? { h: board.h, w: board.w, x: board.x - bounds.x, y: board.y - bounds.y }
      : { ...bounds, x: 0, y: 0 };
    const view = frameRect(rect, {
      h: wrapper.clientHeight,
      w: wrapper.clientWidth,
    });
    zoom.setTransform(view.x, view.y, view.scale, 420, 'easeOut');
  };
  const revealBoard = (name: string) => {
    const zoom = zoomRef.current;
    const wrapper = zoom?.instance.wrapperComponent;
    const board = props.boards.find((candidate) => candidate.name === name);
    if (!(zoom && wrapper && board)) return;
    const { positionX, positionY, scale } = zoom.instance.state;
    const view = revealRect(
      { h: board.h, w: board.w, x: board.x - bounds.x, y: board.y - bounds.y },
      { scale, x: positionX, y: positionY },
      { h: wrapper.clientHeight, w: wrapper.clientWidth },
    );
    if (view) zoom.setTransform(view.x, view.y, view.scale, 300, 'easeOut');
  };

  // the spot is read at the press: a hand that shakes moves the view, and the map refits to it under the pointer
  const handleMapPress = (event: PointerEvent) => {
    const map = mapRef.current;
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
    zoom.setTransform(
      wrapper.clientWidth / 2 - press.x * scale,
      wrapper.clientHeight / 2 - press.y * scale,
      scale,
      300,
      'easeOut',
    );
  };
  const frameRef = useRef(frameNow);
  frameRef.current = frameNow;
  useEffect(() => {
    frameRef.current();
  }, [ props.place ]);

  // the library's wheel zoom adds to the scale (one notch could jump from 0.5 to the floor); this one multiplies
  const [ wrapper, setWrapper ] = useState<HTMLDivElement | null>(null);
  useEffect(() => {
    if (!wrapper) return;
    const handleWheel = (event: WheelEvent) => {
      const zoom = zoomRef.current;
      if (!zoom) return;
      event.preventDefault();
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

    return () => {
      wrapper.removeEventListener('wheel', handleWheel);
      wrapper.removeEventListener('scroll', handleScroll);
    };
  }, [ wrapper ]);

  useEffect(() => {
    const handleReframe = () => frameRef.current();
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

  const boardListJSX = props.boards.map((board) => {
    return (
      <Board
        key = { board.file }
        board = { board }
        isLive = { liveBoard === board.name }
        job = { props.job }
        left = { board.x - bounds.x }
        pinId = { props.pin?.board === board.file ? props.pin.id : undefined }
        top = { board.y - bounds.y }
        onLive = { setLiveBoard }
        onReveal = { revealBoard }
      />
    );
  });

  const miniListJSX = props.boards.map((board) => {
    const isFramed = board.name === props.framed;

    return (
      <div
        key = { board.file }
        className = {
          isFramed ? 'absolute bg-loupe' : 'absolute bg-muted-foreground/45'
        }
        style = {{
          height: board.h,
          left:   board.x - bounds.x,
          top:    board.y - bounds.y,
          width:  board.w,
        }}
      />
    );
  });

  return (
    <TransformWrapper
      ref = { zoomRef }
      doubleClick = {{ disabled: true }}
      limitToBounds = { false }
      maxScale = { MAX_SCALE }
      minScale = { MIN_SCALE }
      panning = {{ excluded: [ 'loupe-board-live' ] }}
      wheel = {{ disabled: true }}
      onInit = { (ref) => {
        setWrapper(ref.instance.wrapperComponent);
        frameRef.current();
      } }
      onTransform = { (_ref, state) => {
        contentRef.current?.style.setProperty('--zoom', String(state.scale));
      } }>
      <TransformComponent
        infinite
        wrapperClass = 'loupe-surface !h-full !w-full'
        wrapperProps = {{
          'aria-label':  `${ props.title } — the boards`,
          // a press anywhere but on the live board, the desk past the boards included, ends it
          onPointerDown: (event) => {
            if (!(event.target as Element).closest('.loupe-board-live'))
              setLiveBoard(null);
            props.onPress();
          },
        }}>
        <div
          ref = { contentRef }
          className = 'relative'
          style = {{ height: bounds.h, width: bounds.w }}>
          { boardListJSX }
        </div>
      </TransformComponent>
      <div
        className = 'absolute bottom-4 left-4 overflow-hidden rounded-lg border bg-background/90 p-1.5 shadow-sm'
        onPointerDown = { handleMapPress }
        onPointerUp = { handleMapRelease }>
        <MiniMap
          borderColor = 'var(--loupe)'
          height = { 120 }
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

/** a press that moved this far, in screen px, is still a click */
const CLICK_SLOP = 4;

/** a press on the minimap: where the pointer was, and the spot of the canvas under it */
interface MapPress {
  pointX: number;
  pointY: number;
  x:      number;
  y:      number;
}

interface SurfaceProps {
  boards:  readonly BoardView[];
  /** the board to frame, by name; none frames them all */
  framed:  string | undefined;
  job:     string;
  /** a press anywhere on the desk or a board */
  onPress: () => void;
  /** the element to ring, and the file of its board */
  pin:     { board: string; id: string } | undefined;
  /** what the path opened; a new one frames again */
  place:   string;
  title:   string;
}
