import type { RefObject } from 'react';
import { useEffect, useEffectEvent } from 'react';

import type { Reframe } from '@/nav';
import { REFRAME_EVENT } from '@/nav';

/** the room the drawing has is another size, or he follows the link he is at once more */
export const useDeskChanges = (
  deskRef: RefObject<HTMLElement | null>,
  given: { onAgain: (isInPlace: boolean) => void; onSize: () => void },
) => {
  const onAgain = useEffectEvent(given.onAgain);
  const onSize = useEffectEvent(given.onSize);
  useEffect(() => {
    const desk = deskRef.current;
    if (!desk) return;
    const size = new ResizeObserver(() => onSize());
    size.observe(desk);
    const again = (event: Event) => {
      onAgain((event as CustomEvent<Reframe>).detail.isInPlace);
    };
    window.addEventListener(REFRAME_EVENT, again);

    return () => {
      size.disconnect();
      window.removeEventListener(REFRAME_EVENT, again);
    };
  }, [ deskRef ]);
};
