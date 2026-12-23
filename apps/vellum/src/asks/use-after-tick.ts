import { useEffect, useRef } from 'react';

import type { AskView } from '../../wire/index.ts';
import { askPath } from '../../wire/index.ts';
import { isLocked } from '@/asks/ask-order.ts';
import { useReadAsks } from '@/asks/client.ts';
import {
  draftKey,
  draftOf,
  dropDraft,
  editNote,
  lineOf,
  typeDraft,
} from '@/asks/drafts.ts';
import { focusLineOf } from '@/asks/focus-line.ts';
import { isTyping, navigate } from '@/nav';
import { isPressed } from '@/outbox';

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
      const name = draftKey(job, ask);
      // with no room in the browser a ticked line stays until it lands: its words are the note already
      const typed = draftOf(name);
      if (typed && isPressed(typed.key)) dropDraft(name);
      const draft = draftOf(name);
      const isInNote =
        ticked.note && !draft && editNote(job, ask, ticked.note, text);
      // the server let go of a note that says what the one before it said
      if (!isInNote) {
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
