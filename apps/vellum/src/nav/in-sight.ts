import type { RefObject } from 'react';
import { useEffect } from 'react';

/** the open row of a list comes into view when it opens, and stays there when he makes the window smaller */
export const useInSight = (
  rowRef: RefObject<HTMLElement | null>,
  open: boolean | string | undefined,
) => {
  useEffect(() => {
    if (open === undefined || open === false) return;
    const show = () => rowRef.current?.scrollIntoView({ block: 'nearest' });
    show();
    window.addEventListener('resize', show);

    return () => window.removeEventListener('resize', show);
  }, [ open, rowRef ]);
};
