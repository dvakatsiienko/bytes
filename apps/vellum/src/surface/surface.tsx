import { useEffect, useMemo, useRef, useState } from 'react';
import type { ReactZoomPanPinchContentRef } from 'react-zoom-pan-pinch';
import {
  MiniMap,
  TransformComponent,
  TransformWrapper,
} from 'react-zoom-pan-pinch';

import type { JobView } from '../../server/store/job.ts';
import { Board } from '@/board/board';
import type { Rect } from '@/geometry/view.ts';
import {
  boundsOf,
  frameRect,
  MAX_SCALE,
  MIN_SCALE,
  revealRect,
  wheelView,
} from '@/geometry/view.ts';
import type { Route } from '@/nav/route.ts';
import { askIdOf, REFRAME_EVENT } from '@/nav/route.ts';

/**
 * Every board of the job on one pan / zoom surface, placed where the canvas
 * places it. A board is a cover until clicked; a click makes it live (hover,
 * play), Esc or a click on the desk makes it a cover again.
 */
export const Surface = (props: SurfaceProps) => {
  const zoomRef = useRef<ReactZoomPanPinchContentRef>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const [ liveBoard, setLiveBoard ] = useState<string | null>(null);
  const bounds = useMemo(() => boundsOf(props.job.boards), [ props.job.boards ]);

  const askId = askIdOf(props.target);
  const activeAsk = props.job.asks.find((ask) => ask.id === askId);
  const framedBoard =
    props.target.kind === 'board'
      ? props.target.board
      : props.job.boards.find((board) => board.file === activeAsk?.board)?.name;

  // frames on a new target only: an answer refetches the job, and the view must not jump for it
  const frameKey = askId ?? framedBoard ?? 'overview';
  const frameNow = () => {
    const zoom = zoomRef.current;
    const wrapper = zoom?.instance.wrapperComponent;
    if (!(zoom && wrapper)) return;
    const board = props.job.boards.find(
      (candidate) => candidate.name === framedBoard,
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
    const board = props.job.boards.find((candidate) => candidate.name === name);
    if (!(zoom && wrapper && board)) return;
    const { positionX, positionY, scale } = zoom.instance.state;
    const view = revealRect(
      { h: board.h, w: board.w, x: board.x - bounds.x, y: board.y - bounds.y },
      { scale, x: positionX, y: positionY },
      { h: wrapper.clientHeight, w: wrapper.clientWidth },
    );
    if (view) zoom.setTransform(view.x, view.y, view.scale, 300, 'easeOut');
  };
  const frameRef = useRef(frameNow);
  frameRef.current = frameNow;
  useEffect(() => {
    frameRef.current();
  }, [ frameKey ]);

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

  const boardListJSX = props.job.boards.map((board) => {
    const pinId =
      activeAsk && !activeAsk.isMoved && activeAsk.board === board.file
        ? activeAsk.id
        : undefined;

    return (
      <Board
        key = { board.file }
        board = { board }
        isLive = { liveBoard === board.name }
        left = { board.x - bounds.x }
        pinId = { pinId }
        top = { board.y - bounds.y }
        onLive = { setLiveBoard }
        onReveal = { revealBoard }
      />
    );
  });

  const miniListJSX = props.job.boards.map((board) => {
    const isFramed = board.name === framedBoard;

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
          'aria-label':  `${ props.job.title } — the boards`,
          // a press anywhere but on the live board, the desk past the boards included, ends it
          onPointerDown: (event) => {
            if (!(event.target as Element).closest('.loupe-board-live'))
              setLiveBoard(null);
            // the surface swallows the press, so the note line would keep the focus and its words unsaved
            if (document.activeElement instanceof HTMLTextAreaElement)
              document.activeElement.blur();
          },
        }}>
        <div
          ref = { contentRef }
          className = 'relative'
          style = {{ height: bounds.h, width: bounds.w }}>
          { boardListJSX }
        </div>
      </TransformComponent>
      <div className = 'absolute bottom-4 left-4 overflow-hidden rounded-lg border bg-background/90 p-1.5 shadow-sm'>
        <MiniMap
          borderColor = 'var(--loupe)'
          height = { 120 }
          width = { Math.round(
            Math.min(200, Math.max(80, (120 * bounds.w) / bounds.h)),
          ) }>
          <div
            className = 'relative'
            style = {{ height: bounds.h, width: bounds.w }}>
            { miniListJSX }
          </div>
        </MiniMap>
      </div>
    </TransformWrapper>
  );
};

interface SurfaceProps {
  job:    JobView;
  target: Route;
}
