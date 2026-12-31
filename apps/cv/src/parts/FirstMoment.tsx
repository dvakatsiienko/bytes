'use client';

import { useEffect } from 'react';

import { move } from '@/lib/move';

/** once a page load: the status light comes on. it lives in the shared layout, so a walk between the pages repeats nothing */
export const FirstMoment = () => {
  useEffect(() => {
    void move(
      document.querySelector('.part-status'),
      { opacity: [ 0.25, 1 ] },
      { duration: 200, ease: 'easeOut', pseudoElement: '::before' },
    );
  }, []);

  return null;
};
