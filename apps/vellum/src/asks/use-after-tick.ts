import { useEffect, useRef } from 'react';

import type { AskView } from '../../wire/index.ts';
import { askPath } from '../../wire/index.ts';
import { isLocked } from '@/asks/ask-order.ts';
import { useReadAsks } from '@/asks/client.ts';
import { draftKey, draftOf, lineOf, typeDraft } from '@/asks/drafts.ts';
import { isTyping, navigate } from '@/nav';

/**
 * Dictated words can come after his Enter, when the next ask is open and no line has the focus, and a paste into nothing is
 * lost. For five seconds they go to the note he just ticked, as words not ticked yet, and that ask opens again.
 */
export const useAfterTick = (job: string) => {
  const readAsks = useReadAsks(job);
  const tickedRef = useRef<{ ask: AskView; at: number }>(undefined);
  const readRef = useRef(readAsks);
  readRef.current = readAsks;

  useEffect(() => {
    const handlePaste = (event: ClipboardEvent) => {
      const ticked = tickedRef.current;
      const text = event.clipboardData?.getData('text/plain').trim();
      if (!ticked || !text || isTyping(event.target)) return;
      if (performance.now() - ticked.at > LATE_MS) return;
      const ask = readRef
        .current()
        .find(
          ({ id, question }) =>
            id === ticked.ask.id && question === ticked.ask.question,
        );
      if (!ask || isLocked(ask)) return;
      event.preventDefault();
      const line = lineOf(ask, draftOf(draftKey(job, ask)));
      typeDraft(job, ask, line.trim() === '' ? text : `${ line }\n${ text }`);
      navigate(askPath(job, ask.id));
      focusLineOf(ask.id);
    };
    window.addEventListener('paste', handlePaste);

    return () => window.removeEventListener('paste', handlePaste);
  }, [ job ]);

  return (ask: AskView) => {
    tickedRef.current = { ask, at: performance.now() };
  };
};

/** the page draws the ask first; the cursor stands after the last word */
const focusLineOf = (ask: string) =>
  requestAnimationFrame(() => {
    const line = document.querySelector<HTMLTextAreaElement>(
      `[data-ask="${ CSS.escape(ask) }"] textarea`,
    );
    line?.focus();
    line?.setSelectionRange(line.value.length, line.value.length);
  });

const LATE_MS = 5000;
