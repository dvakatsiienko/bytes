'use client';

import { useEffect } from 'react';

import { move } from '@/lib/move';

/** once a page load: the status light comes on and the ticks of the years count up. it lives in the shared layout, so a walk between the pages repeats nothing */
export const FirstMoment = () => {
  useEffect(() => {
    void move(
      document.querySelector('.part-status'),
      { opacity: [ 0.25, 1 ] },
      { duration: 200, ease: 'easeOut', pseudoElement: '::before' },
    );

    for (const years of document.querySelectorAll('.part-years'))
      void move(
        years,
        { clipPath: [ 'inset(0 100% 0 0)', 'inset(0 0% 0 0)' ] },
        { duration: 200, ease: 'linear' },
      );
  }, []);

  return null;
};
