'use client';

import type { RefObject } from 'react';
import { useEffect, useRef, useState } from 'react';

/** the 3d record over the still one, once the page is read and the browser has nothing better to do */
export const Solid = ({ wakeRef }: SolidProps) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [ isDrawn, setIsDrawn ] = useState(false);

  useEffect(() => {
    if (isFrugal()) return;
    let isGone = false;
    let stop = () => {};
    const start = async () => {
      const { drawSolid } = await import('./draw-solid');
      if (isGone || !canvasRef.current) return;
      const solid = drawSolid(canvasRef.current, () => setIsDrawn(true));
      ({ stop } = solid);
      wakeRef.current = solid.wake;
      solid.wake();
    };
    const cancel = whenIdle(() => void start().catch(() => {}));

    return () => {
      isGone = true;
      cancel();
      stop();
      wakeRef.current = null;
    };
  }, [ wakeRef ]);

  return (
    <canvas
      ref = { canvasRef }
      className = 'part-record-solid'
      data-drawn = { isDrawn }
    />
  );
};

/** three.js never comes to a visitor who asks for less data or less motion */
const isFrugal = () => {
  const { connection } = navigator as Navigator & {
    connection?: { saveData?: boolean };
  };

  return (
    connection?.saveData ||
    matchMedia('(prefers-reduced-motion: reduce)').matches
  );
};

/** after `load`, in a quiet moment. safari has no idle callback: a second later there */
const whenIdle = (run: () => void) => {
  const leaving = new AbortController();
  let cancel = () => {};
  const wait = () => {
    if ('requestIdleCallback' in window) {
      const id = requestIdleCallback(run);
      cancel = () => cancelIdleCallback(id);
    } else {
      const id = setTimeout(run, 1000);
      cancel = () => clearTimeout(id);
    }
  };
  if (document.readyState === 'complete') wait();
  else addEventListener('load', wait, { once: true, signal: leaving.signal });

  return () => {
    leaving.abort();
    cancel();
  };
};

interface SolidProps {
  /** what to call once css moves the light */
  wakeRef: RefObject<(() => void) | null>;
}
