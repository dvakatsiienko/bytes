'use client';

import { useEffect, useState } from 'react';

/** copies a text and says how it went: «copied» only once the browser really did it */
export const useCopy = () => {
  const [ copy, setCopy ] = useState<CopyState>('rest');

  useEffect(() => {
    if (copy === 'rest') return;
    const timer = setTimeout(
      () => setCopy('rest'),
      copy === 'copied' ? 1800 : 4000,
    );

    return () => clearTimeout(timer);
  }, [ copy ]);

  const copyText = async (text: string, whenRefused?: () => void) => {
    // back to rest first: a second press starts its sign and its words anew
    setCopy('rest');
    try {
      await navigator.clipboard.writeText(text);
      setCopy('copied');
    } catch {
      setCopy('refused');
      whenRefused?.();
    }
  };

  return { copy, copyText };
};

type CopyState = 'copied' | 'refused' | 'rest';
