import { useEffect, useRef } from 'react';

import type { AskView } from '../../wire/index.ts';
import { askPath } from '../../wire/index.ts';
import { isLocked } from '@/asks/ask-order.ts';
import { useReadAsks } from '@/asks/client.ts';
import {
  draftKey,
  draftOf,
  editNote,
  lineOf,
  typeDraft,
} from '@/asks/drafts.ts';
import { focusLineOf } from '@/asks/focus-line.ts';
import { isTyping, navigate } from '@/nav';

/**
 * Dictated words can come after his Enter, when the next ask is open and no line has the focus, and a paste into nothing is
 * lost. For five seconds they go to the note he just ticked, as words not ticked yet, and that ask opens again.
 */
export const useAfterTick = (job: string) => {
  const readAsks = useReadAsks(job);
  const tickedRef = useRef<{
    ask:  AskView;
    at:   number;
    note: string | undefined;
  }>(undefined);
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
      const draft = draftOf(draftKey(job, ask));
      if (ticked.note && !draft) editNote(job, ask, ticked.note, text);
      else {
        const line = lineOf(ask, draft);
        typeDraft(job, ask, line.trim() === '' ? text : `${ line }\n${ text }`);
      }
      navigate(askPath(job, ask.id));
      focusLineOf(ask.id);
    };
    window.addEventListener('paste', handlePaste);

    return () => window.removeEventListener('paste', handlePaste);
  }, [ job ]);

  return (ask: AskView, note: string | undefined) => {
    tickedRef.current = { ask, at: performance.now(), note };
  };
};

const LATE_MS = 5000;
