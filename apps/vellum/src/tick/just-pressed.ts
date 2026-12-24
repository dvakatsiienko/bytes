import { useRef } from 'react';

import { UNREAD_MS } from '@/nav';

/**
 * What the same hand still presses right after a tick was meant for the tick: it neither answers what opened by itself
 * nor takes back what was just sent. A rest is for one thing by its name, or for the whole list with none.
 */
export const useJustPressed = () => {
  const restsRef = useRef(new Map<string, number>());

  return {
    isResting: (what?: string) =>
      [ LIST, what ].some(
        (one) =>
          one !== undefined &&
          performance.now() -
            (restsRef.current.get(one) ?? Number.NEGATIVE_INFINITY) <
            UNREAD_MS,
      ),
    rest: (what = LIST) => {
      restsRef.current.set(what, performance.now());
    },
  };
};

const LIST = '';
