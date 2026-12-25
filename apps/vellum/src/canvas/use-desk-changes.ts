import type { RefObject } from 'react';
import { useEffect, useEffectEvent } from 'react';
import type { ReactFlowInstance } from '@xyflow/react';

import { wheelView } from '@/geometry';
import type { Reframe } from '@/nav';
import { REFRAME_EVENT } from '@/nav';

/** the room the drawing has is another size, he follows the link he is at once more, or zooms with ⌘ and the wheel */
export const useDeskChanges = (
  deskRef: RefObject<HTMLElement | null>,
  given: {
    flowRef: RefObject<
      Pick<ReactFlowInstance, 'getViewport' | 'setViewport'> | undefined
    >;
    onAgain:  (isInPlace: boolean) => void;
    onSize:   () => void;
    onZoomed: (event: WheelEvent) => void;
  },
) => {
  const onAgain = useEffectEvent(given.onAgain);
  const onSize = useEffectEvent(given.onSize);
  // the library knows ⌘ by its keydown alone, which a page he comes to with it held never got
  const onWheel = useEffectEvent((event: WheelEvent) => {
    const desk = deskRef.current;
    const flow = given.flowRef.current;
    if (!event.metaKey || event.ctrlKey || !desk || !flow) return;
    event.preventDefault();
    event.stopPropagation();
    const box = desk.getBoundingClientRect();
    const { x, y, zoom } = flow.getViewport();
    const view = wheelView(
      { scale: zoom, x, y },
      {
        ctrlKey:   false,
        deltaMode: event.deltaMode,
        deltaX:    event.deltaX,
        deltaY:    event.deltaY,
        metaKey:   true,
        pointX:    event.clientX - box.left,
        pointY:    event.clientY - box.top,
      },
    );
    flow.setViewport({ x: view.x, y: view.y, zoom: view.scale });
    given.onZoomed(event);
  });
  useEffect(() => {
    const desk = deskRef.current;
    if (!desk) return;
    const size = new ResizeObserver(() => onSize());
    size.observe(desk);
    const again = (event: Event) => {
      onAgain((event as CustomEvent<Reframe>).detail.isInPlace);
    };
    window.addEventListener(REFRAME_EVENT, again);
    const wheel = (event: WheelEvent) => onWheel(event);
    desk.addEventListener('wheel', wheel, { capture: true, passive: false });

    return () => {
      desk.removeEventListener('wheel', wheel, { capture: true });
      size.disconnect();
      window.removeEventListener(REFRAME_EVENT, again);
    };
  }, [ deskRef ]);
};
