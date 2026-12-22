import { useEffect, useState } from 'react';

import type { Rect } from '@/geometry';

/** how long after a load the pin is re-read, so the runtime's render and late fonts are caught */
const SETTLE_MS = 1500;

/**
 * The pin's box inside its board, in board px. The frame is 1:1 with the
 * board, so the element's rect in the frame's own viewport is its board
 * position; the ring drawn at that box sits over the comp, never inside it.
 */
export const usePinRect = (
  frame: HTMLIFrameElement | null,
  pinId: string | undefined,
) => {
  const [ rect, setRect ] = useState<PinRect | null>(null);

  // a new revision remounts the frame (keyed by rev), so `frame` changes with it
  useEffect(() => {
    if (!(pinId && frame)) {
      setRect(null);

      return;
    }
    let raf = 0;
    let settleUntil = 0;
    const read = () => {
      const pin = frame.contentDocument?.getElementById(pinId);
      if (!pin) return setRect(null);
      const box = pin.getBoundingClientRect();
      const radius =
        Number.parseFloat(getComputedStyle(pin).borderTopLeftRadius) || 0;
      setRect((previous) =>
        previous &&
        previous.x === box.left &&
        previous.y === box.top &&
        previous.w === box.width &&
        previous.h === box.height &&
        previous.radius === radius
          ? previous
          : { h: box.height, radius, w: box.width, x: box.left, y: box.top },
      );
    };
    const settle = () => {
      read();
      if (performance.now() < settleUntil) raf = requestAnimationFrame(settle);
    };
    const handleLoad = () => {
      settleUntil = performance.now() + SETTLE_MS;
      cancelAnimationFrame(raf);
      settle();
      frame.contentWindow?.addEventListener('resize', read);
    };
    frame.addEventListener('load', handleLoad);
    if (frame.contentDocument?.readyState === 'complete') handleLoad();

    return () => {
      cancelAnimationFrame(raf);
      frame.removeEventListener('load', handleLoad);
      frame.contentWindow?.removeEventListener('resize', read);
    };
  }, [ frame, pinId ]);

  return rect;
};

/** the pin's box and corner radius, in board px */
interface PinRect extends Rect {
  radius: number;
}
