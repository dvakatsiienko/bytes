import { useEffect, useEffectEvent, useRef, useState } from 'react';

import type { AnswerInput, AskView, JobView } from '../../wire/index.ts';
import { hasChoice, hasNotes, isLastOpen, isLocked } from '@/asks/ask-order.ts';
import { useAnswer, useReadJob, useSaving } from '@/asks/client.ts';
import { draftKey, draftOf, dropDraft, settleDraft } from '@/asks/drafts.ts';

/** every way an ask is saved: a pick, a tick, leaving the line, or leaving the ask */
export const useSaveAnswer = (job: JobView, active: AskView | undefined) => {
  const jobName = job.name;
  const answer = useAnswer(jobName);
  const saving = useSaving(jobName);
  const readJob = useReadJob(jobName);
  const [ errors, setErrors ] = useState<Record<string, string>>({});

  /** the line's words go with every save; they stay in the line until the server has them */
  const save = (ask: AskView, change: Change = {}) => {
    const key = draftKey(jobName, ask);
    const typed = draftOf(key);
    if (typed && typed.text.trim() === '') dropDraft(key);
    const draft = typed?.text.trim() ? typed : undefined;
    const { isReady, pick = null, sendNow } = change;
    const isNoteOnly = pick === null && isReady === undefined;
    if (isNoteOnly && !draft) return;
    const option = typeof pick === 'number' ? ask.options[ pick ] : undefined;
    if (typeof pick === 'number' && option === undefined) return;
    answer
      .mutateAsync({
        input: {
          id:       ask.id,
          isReady,
          key:      draft?.key,
          note:     draft?.text ?? '',
          option,
          pick,
          question: ask.question,
          sendNow,
        },
        isInsistent: change.isInsistent ?? !isNoteOnly,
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

  const hasDraft = (ask: AskView) =>
    (draftOf(draftKey(jobName, ask))?.text.trim() ?? '') !== '';

  const isLast = (ask: AskView) =>
    isLastOpen(
      job.asks,
      ask,
      hasDraft,
      (other) => saving.get(other.id)?.isTick === true,
    );

  /** the ask with every press before this one in it; asked anew under the same id, it is another ask */
  const standing = (ask: AskView) =>
    readJob().asks.find(
      (one) => one.id === ask.id && one.question === ask.question,
    ) ?? ask;

  /** picks it, or takes the pick back when it is the one in force */
  const pick = (ask: AskView, choice: number | 'you decide') =>
    save(ask, { pick: choiceOf(standing(ask)) === choice ? 'none' : choice });

  /** what stands is ready; with nothing said yet, the recommendation is */
  const tick = (pressed: AskView, sendNow: boolean) => {
    const ask = standing(pressed);
    const { asks, isTicking } = readJob();
    const isSaid = hasChoice(ask) || hasNotes(ask) || hasDraft(ask);
    if (!isSaid && ask.recommend === undefined) return;
    // the server sees no half-typed words: saved first, they keep their ask open and the round here
    if (isLastOpen(asks, ask, () => false, isTicking))
      for (const other of asks)
        if (other.id !== ask.id && !isLocked(other) && hasDraft(other))
          save(other, { isInsistent: true });

    save(ask, {
      isReady: true,
      pick:    isSaid ? choiceOf(ask) : ask.recommend,
      sendNow: sendNow || undefined,
    });
  };

  const untick = (ask: AskView) => save(ask, { isReady: false });

  // Back, j, k or a link leaves the ask with no blur: its line is saved all the same
  const leftRef = useRef(active);
  const saveLeft = useEffectEvent((ask: AskView) => save(ask));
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
    hasDraft,
    pick,
    save,
    isLast,
    saving,
    tick,
    untick,
  };
};

/** the choice as the page shows it, so a tick means what he sees; null keeps one that is no option any more */
const choiceOf = (ask: AskView) =>
  ask.answer?.youDecide ? 'you decide' : (ask.answer?.pick ?? null);

interface Change {
  isInsistent?: boolean;
  isReady?:     boolean;
  pick?:        AnswerInput[ 'pick' ] | undefined;
  sendNow?:     boolean | undefined;
}
