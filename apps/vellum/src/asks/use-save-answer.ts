import { useEffect, useEffectEvent, useRef } from 'react';

import type { AnswerInput, AskView, JobView } from '../../wire/index.ts';
import { askPath } from '../../wire/index.ts';
import {
  hasChoice,
  hasNotes,
  isLastOpen,
  isLocked,
  nextOpenAsk,
} from '@/asks/ask-order.ts';
import { useReadAsks } from '@/asks/client.ts';
import { draftKey, draftOf, dropDraft, settleDraft } from '@/asks/drafts.ts';
import { navigate, UNREAD_MS } from '@/nav';
import { addPress, isPressed, noteAsComment } from '@/outbox';

/** every way an ask is saved: a pick, a tick, leaving the line, or leaving the ask */
export const useSaveAnswer = (job: JobView, active: AskView | undefined) => {
  const jobName = job.name;
  const readAsks = useReadAsks(jobName);

  /** the line's words go with every press, and are the outbox's from then on */
  const save = (ask: AskView, change: Change = {}) => {
    const name = draftKey(jobName, ask);
    const typed = draftOf(name);
    if (typed && typed.text.trim() === '') dropDraft(name);
    const draft =
      typed?.text.trim() && !isPressed(typed.key) ? typed : undefined;
    // locked, it takes no answer: his words are a comment that belongs to it
    if (ask.isMoved) {
      if (draft && job.boards.some(({ file }) => file === ask.board))
        addPress(
          {
            ...noteAsComment({
              ask:      ask.id,
              board:    ask.board,
              id:       draft.key,
              question: ask.question,
              round:    job.round,
              text:     draft.text,
            }),
            job: jobName,
          },
          () => settleDraft(name, draft),
        );

      return;
    }
    const { isReady, pick = null, sendNow } = change;
    if (pick === null && isReady === undefined && !draft) return;
    const option = typeof pick === 'number' ? ask.options[ pick ] : undefined;
    if (typeof pick === 'number' && option === undefined) return;
    const id = draft?.key ?? crypto.randomUUID();
    addPress(
      {
        board: ask.board,
        body:  {
          id:         ask.id,
          isReady,
          key:        id,
          note:       draft?.text ?? '',
          option,
          pick,
          question:   ask.question,
          sawApplied: ask.applied?.in ?? '',
          sendNow,
        },
        call: 'answer',
        id,
        job:  jobName,
        says: saidOf(ask, change, option),
        text: draft?.text,
      },
      draft && (() => settleDraft(name, draft)),
    );
  };

  const hasDraft = (ask: AskView) =>
    (draftOf(draftKey(jobName, ask))?.text.trim() ?? '') !== '';

  const isLast = (ask: AskView) => isLastOpen(job.asks, ask, hasDraft);

  /** the ask with every press before this one in it; asked anew under the same id, it is another ask */
  const standing = (ask: AskView) =>
    readAsks().find(
      (one) => one.id === ask.id && one.question === ask.question,
    ) ?? ask;

  // a tick opens the next ask by itself, and what the same hand still presses or types must not answer that one unread
  const openedRef = useRef({ at: 0, id: '' });
  const isUnread = ({ id }: AskView) =>
    id === openedRef.current.id &&
    performance.now() - openedRef.current.at < UNREAD_MS;

  /** picks it, or takes the pick back when it is the one in force */
  const pick = (ask: AskView, choice: number | 'you decide') => {
    if (isUnread(ask)) return;
    save(ask, { pick: choiceOf(standing(ask)) === choice ? 'none' : choice });
  };

  /** what stands is ready; with nothing said yet, the recommendation is. Then the next one that waits for him opens */
  const tick = (pressed: AskView, sendNow: boolean) => {
    const ask = standing(pressed);
    const asks = readAsks();
    const isSaid = hasChoice(ask) || hasNotes(ask) || hasDraft(ask);
    if (isUnread(ask) || (!isSaid && ask.recommend === undefined)) return;
    // the server sees no half-typed words: saved first, they keep their ask open and the round here
    if (isLastOpen(asks, ask, () => false))
      for (const other of asks)
        if (other.id !== ask.id && !isLocked(other) && hasDraft(other))
          save(other);

    save(ask, {
      isReady: true,
      pick:    isSaid ? choiceOf(ask) : ask.recommend,
      sendNow: sendNow || undefined,
    });
    const next = nextOpenAsk(readAsks(), ask.id);
    if (!next) return;
    openedRef.current = { at: performance.now(), id: next };
    navigate(askPath(jobName, next));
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
    hasDraft,
    pick,
    save,
    isLast,
    tick,
    untick,
  };
};

/** the choice as the page shows it, so a tick means what he sees; null keeps one that is no option any more */
const choiceOf = (ask: AskView) =>
  ask.answer?.youDecide ? 'you decide' : (ask.answer?.pick ?? null);

/** the press in words, for the day it does not land */
const saidOf = (
  { id }: AskView,
  { isReady, pick = null, sendNow }: Change,
  option: string | undefined,
) => {
  const what = option === undefined ? id : `«${ option }» on ${ id }`;
  if (sendNow) return `send ${ what } now`;
  if (isReady !== undefined) return `${ isReady ? 'tick' : 'untick' } ${ what }`;
  if (pick === 'none') return `take the pick off ${ id }`;
  if (pick === 'you decide') return `«you decide» on ${ id }`;

  return pick === null ? `a note on ${ id }` : `pick ${ what }`;
};

interface Change {
  isReady?: boolean;
  pick?:    AnswerInput[ 'pick' ] | undefined;
  sendNow?: boolean | undefined;
}
