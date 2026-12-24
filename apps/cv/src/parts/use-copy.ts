'use client';

import { useEffect, useState } from 'react';

/** copies a text and says how it went: «copied» only once the browser really did it */
export const useCopy = () => {
  const [ copy, setCopy ] = useState<{ state: CopyState }>({ state: 'rest' });

  useEffect(() => {
    if (copy.state === 'rest') return;
    const timer = setTimeout(
      () => setCopy({ state: 'rest' }),
      copy.state === 'copied' ? 1800 : 4000,
    );

    return () => clearTimeout(timer);
  }, [ copy ]);

  const copyText = async (text: string, whenRefused?: () => void) => {
    // back to rest first, and a new object each time: a second press starts its sign and its words anew
    setCopy({ state: 'rest' });
    try {
      await navigator.clipboard.writeText(text);
      setCopy({ state: 'copied' });
    } catch {
      setCopy({ state: 'refused' });
      whenRefused?.();
    }
  };

  return { copy: copy.state, copyText };
};

type CopyState = 'copied' | 'refused' | 'rest';
