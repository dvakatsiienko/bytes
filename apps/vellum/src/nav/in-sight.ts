import type { RefObject } from 'react';
import { useEffect } from 'react';

/** the open row of a list comes into view when it opens, and stays there when he makes the window smaller */
export const useInSight = (
  rowRef: RefObject<HTMLElement | null>,
  open: boolean | string | undefined,
  /** what else has to be seen of it as it opens; from then on the list lies as he scrolled it */
  settle?: (row: HTMLElement) => void,
) => {
  useEffect(() => {
    if (open === undefined || open === false) return;
    const show = () => rowRef.current?.scrollIntoView({ block: 'nearest' });
    show();
    if (rowRef.current) settle?.(rowRef.current);
    window.addEventListener('resize', show);

    return () => window.removeEventListener('resize', show);
  }, [ open, rowRef, settle ]);
};
