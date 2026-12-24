import { useEffect, useEffectEvent, useRef } from 'react';

import { isTyping } from '@/nav';

/**
 * Dictated words can come after his Enter, when the next one is open and no line has the focus, and a paste into nothing
 * is lost. For five seconds they go to what he just ticked, as words not ticked yet. `take` says false when they can't.
 */
export const useLateWords = <Ticked>(
  take: (ticked: Ticked, words: string) => boolean,
) => {
  const tickedRef = useRef<{ at: number; what: Ticked }>(undefined);
  const handlePaste = useEffectEvent((event: ClipboardEvent) => {
    const ticked = tickedRef.current;
    const words = event.clipboardData?.getData('text/plain').trim();
    if (!ticked || !words || isTyping(event.target)) return;
    if (performance.now() - ticked.at > LATE_MS) return;
    if (take(ticked.what, words)) event.preventDefault();
  });
  useEffect(() => {
    const handle = (event: ClipboardEvent) => handlePaste(event);
    window.addEventListener('paste', handle);

    return () => window.removeEventListener('paste', handle);
  }, []);

  return (what: Ticked) => {
    tickedRef.current = { at: performance.now(), what };
  };
};

const LATE_MS = 5000;
