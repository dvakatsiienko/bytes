import type { RefObject } from 'react';
import { useEffect } from 'react';

/** the open row of a list comes into view when it opens, and stays there when he makes the window smaller */
export const useInSight = (
  rowRef: RefObject<HTMLElement | null>,
  open: boolean | string | undefined,
  /** what else has to be seen of it, once it is in view */
  settle?: (row: HTMLElement) => void,
) => {
  useEffect(() => {
    if (open === undefined || open === false) return;
    const show = () => {
      const { current: row } = rowRef;
      if (!row) return;
      row.scrollIntoView({ block: 'nearest' });
      settle?.(row);
    };
    show();
    window.addEventListener('resize', show);

    return () => window.removeEventListener('resize', show);
  }, [ open, rowRef, settle ]);
};
