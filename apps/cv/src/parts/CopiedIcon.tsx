'use client';

import { useLayoutEffect, useRef } from 'react';

import { move } from '@/lib/move';

/** a tick that draws itself */
export const CopiedIcon = () => {
  const tickRef = useRef<SVGPathElement>(null);

  useLayoutEffect(() => {
    void move(
      tickRef.current,
      { strokeDashoffset: [ '1', '0' ] },
      { duration: 160, ease: 'easeOut' },
    );
  }, []);

  return (
    <svg
      aria-hidden
      fill = 'none'
      stroke = 'currentColor'
      strokeLinecap = 'round'
      strokeLinejoin = 'round'
      strokeWidth = '2.4'
      viewBox = '0 0 24 24'>
      <path
        ref = { tickRef }
        d = 'm5 12.5 4.5 4.5L19 7.5'
        pathLength = '1'
        strokeDasharray = '1'
      />
    </svg>
  );
};
