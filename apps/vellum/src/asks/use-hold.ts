import { useEffect, useRef } from 'react';
import type { PointerEvent } from 'react';

/**
 * A press that tells a tap from a hold, by orbit's own numbers: a short delay,
 * then the fill. Let go before the fill shows, it is a tap; held to its end, it
 * sends; let go in between, he changed his mind and nothing happens. So does
 * another pick mid-hold: `holding` says what the press is about.
 */
export const useHold = (holding: string, on: HoldActs) => {
  const fillRef = useRef<HTMLSpanElement>(null);
  const stopRef = useRef<() => void>(undefined);
  useEffect(() => () => stopRef.current?.(), [ holding ]);

  const handlePointerDown = (event: PointerEvent<HTMLButtonElement>) => {
    if (event.button !== 0) return;
    stopRef.current?.();
    const pressedAt = performance.now();
    const button = event.currentTarget;
    const listeners = new AbortController();
    // an animation of its own: the page's reduced-motion rule would fill it at once, and it shows time
    const fill = fillRef.current?.animate(
      { scale: [ '0 1', '1 1' ] },
      { delay: DELAY_MS, duration: FILL_MS, fill: 'both' },
    );
    const stop = () => {
      clearTimeout(timer);
      fill?.cancel();
      listeners.abort();
    };
    const timer = setTimeout(() => {
      stop();
      on.hold();
    }, DELAY_MS + FILL_MS);
    const { signal } = listeners;
    window.addEventListener(
      'pointerup',
      () => {
        stop();
        if (performance.now() - pressedAt < TAP_MS) on.tap();
      },
      { signal },
    );
    window.addEventListener('pointercancel', stop, { signal });
    window.addEventListener('blur', stop, { signal });
    button.addEventListener('pointerleave', stop, { signal });
    stopRef.current = stop;
  };

  return { fillRef, handlePointerDown };
};

const DELAY_MS = 100;
const FILL_MS = 1000;
/** the fill is seen from 15 % on */
const TAP_MS = DELAY_MS + FILL_MS * 0.15;

interface HoldActs {
  hold: () => void;
  tap:  () => void;
}
