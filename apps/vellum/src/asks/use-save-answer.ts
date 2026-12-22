import { useEffect, useEffectEvent, useRef, useState } from 'react';

import type { AskView } from '../../wire/index.ts';
import { useAnswer } from '@/asks/client.ts';
import { draftKey, draftOf, dropDraft, settleDraft } from '@/asks/drafts.ts';

/** every way an ask is saved: a pick, an Enter, leaving the line, or leaving the ask */
export const useSaveAnswer = (jobName: string, active: AskView | undefined) => {
  const answer = useAnswer(jobName);
  const [ errors, setErrors ] = useState<Record<string, string>>({});

  /** saves the line's words, with a pick or alone; they stay in the line until the server has them */
  const save = (ask: AskView, how: { index?: number; isAnswer: boolean }) => {
    const key = draftKey(jobName, ask);
    const typed = draftOf(key);
    if (typed && typed.text.trim() === '') dropDraft(key);
    const draft = typed?.text.trim() ? typed : undefined;
    const option = how.index === undefined ? undefined : ask.options[ how.index ];
    if (how.index !== undefined && option === undefined) return;
    const hasNotes = (ask.answer?.notes.length ?? 0) > 0;
    const isEnterOnNotes =
      how.isAnswer && hasNotes && ask.state === 'open' && !draft;
    if (option === undefined && !draft && !isEnterOnNotes) return;
    answer
      .mutateAsync({
        id:       ask.id,
        isReady:  how.isAnswer || undefined,
        key:      draft?.key,
        note:     draft?.text ?? '',
        option,
        pick:     how.index ?? null,
        question: ask.question,
      })
      .then(
        () => {
          if (draft) settleDraft(key, draft);
          setErrors(({ [ key ]: _solved, ...rest }) => rest);
        },
        (error: unknown) =>
          setErrors((before) => ({
            ...before,
            [ key ]: error instanceof Error ? error.message : String(error),
          })),
      );
  };

  // Back, j, k or a link leaves the ask with no blur: its line is saved all the same
  const leftRef = useRef(active);
  const saveLeft = useEffectEvent((ask: AskView) =>
    save(ask, { isAnswer: false }),
  );
  useEffect(() => {
    const left = leftRef.current;
    leftRef.current = active;
    if (left && left.id !== active?.id) saveLeft(left);
  }, [ active ]);
  // the list of jobs, or another job, takes the whole panel away
  const saveLast = useEffectEvent(() => {
    if (leftRef.current) saveLeft(leftRef.current);
  });
  useEffect(() => () => saveLast(), []);

  return {
    /** why the last save of an ask failed, by its draft key */
    errors,
    savingId: answer.isPending ? answer.variables.id : undefined,
    save,
  };
};
