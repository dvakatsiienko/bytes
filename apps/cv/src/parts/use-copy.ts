'use client';

import { useLayoutEffect, useState } from 'react';

/** copies a text and says how it went: «copied» only once the browser really did it */
export const useCopy = () => {
  const [ copy, setCopy ] = useState<Copy>({ state: 'rest', until: 0 });

  // a page left behind loses its timer and keeps its state, so the sign goes by the clock: back on it, an old one is gone before it is drawn
  useLayoutEffect(() => {
    if (copy.state === 'rest') return;
    const rest = () => setCopy({ state: 'rest', until: 0 });
    const left = copy.until - Date.now();
    if (left <= 0) return rest();
    const timer = setTimeout(rest, left);

    return () => clearTimeout(timer);
  }, [ copy ]);

  const copyText = async (text: string, whenRefused?: () => void) => {
    // back to rest first, and a new object each time: a second press starts its sign and its words anew
    setCopy({ state: 'rest', until: 0 });
    try {
      await navigator.clipboard.writeText(text);
      setCopy({ state: 'copied', until: Date.now() + 1800 });
    } catch {
      setCopy({ state: 'refused', until: Date.now() + 4000 });
      whenRefused?.();
    }
  };

  return { copy: copy.state, copyText };
};

interface Copy {
  state: 'copied' | 'refused' | 'rest';
  until: number;
}
