'use client';

import type { RefObject } from 'react';
import { useEffect, useRef, useState } from 'react';

import { isFrugal, whenIdle } from './when-idle';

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
      const solid = drawSolid(canvasRef.current, setIsDrawn);
      ({ stop } = solid);
      wakeRef.current = solid.wake;
      solid.wake();
    };
    const cancel = whenIdle(() => void start().catch(() => {}));

    return () => {
      isGone = true;
      cancel();
      stop();
      setIsDrawn(false);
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

interface SolidProps {
  /** what to call once css moves the light */
  wakeRef: RefObject<(() => void) | null>;
}
