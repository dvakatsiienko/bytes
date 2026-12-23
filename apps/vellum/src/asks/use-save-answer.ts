import { useRef } from 'react';

import type { AnswerInput, AskView, JobView } from '../../wire/index.ts';
import { askPath } from '../../wire/index.ts';
import {
  hasChoice,
  isLastOpen,
  isLocked,
  isOwnAnswer,
  nextOpenAsk,
} from '@/asks/ask-order.ts';
import { useReadAsks } from '@/asks/client.ts';
import type { Draft } from '@/asks/drafts.ts';
import {
  draftKey,
  draftOf,
  dropDraft,
  editedIn,
  emptyDraft,
  isUnticked,
  lineOf,
  notesBeside,
  settleDraft,
} from '@/asks/drafts.ts';
import { navigate, UNREAD_MS } from '@/nav';
import { addPress, isPressed, noteAsComment } from '@/outbox';

/** every way an ask is saved: a pick, a tick, and for one with no pin a comment. The words of the line go with the tick alone */
export const useSaveAnswer = (
  job: JobView,
  onTicked: (ask: AskView, note: string | undefined) => void,
) => {
  const jobName = job.name;
  const readAsks = useReadAsks(jobName);

  const save = (ask: AskView, change: Change, draft?: Draft) => {
    // locked, it takes no answer
    if (ask.isMoved) return;
    const { isReady, isRoundKept, pick = null, sendNow } = change;
    const option = typeof pick === 'number' ? ask.options[ pick ] : undefined;
    if (typeof pick === 'number' && option === undefined) return;
    const id = draft?.key ?? crypto.randomUUID();
    const note = draft?.text.trim() ? draft.text : '';
    addPress(
      {
        board: ask.board,
        body:  {
          id:         ask.id,
          isReady,
          isRoundKept,
          key:        id,
          note,
          option,
          over:       draft?.over && [ ...draft.over ],
          pick,
          question:   ask.question,
          sawApplied: ask.applied?.in ?? '',
          sendNow,
        },
        call: 'answer',
        id,
        job:  jobName,
        says: saidOf(ask, change, option),
        text: note || undefined,
      },
      draft && (() => settleDraft(draftKey(jobName, ask), draft)),
    );
  };

  /** the words he typed there, unless a press has them already */
  const typedOn = (ask: AskView) => {
    const draft = draftOf(draftKey(jobName, ask));

    return draft && !isPressed(draft.key) ? draft : undefined;
  };

  /** one with no pin takes no answer: his words are a comment that belongs to it */
  const comment = (ask: AskView) => {
    const draft = typedOn(ask);
    if (
      !draft?.text.trim() ||
      !job.boards.some(({ file }) => file === ask.board)
    )
      return;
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
      () => emptyDraft(draftKey(jobName, ask), draft, ask),
    );
  };

  /** words that wait for his tick */
  const hasWords = (ask: AskView) =>
    isUnticked(ask, draftOf(draftKey(jobName, ask)));

  const isLast = (ask: AskView) => isLastOpen(job.asks, ask, hasWords);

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
  // with no next one the tick stays under his hand, and its second press must not take back what the first one sent
  const tickedRef = useRef({ at: Number.NEGATIVE_INFINITY, id: '' });
  const isJustTicked = ({ id }: AskView) =>
    id === tickedRef.current.id &&
    performance.now() - tickedRef.current.at < UNREAD_MS;

  /** picks it, or takes the pick back when it is the one in force */
  const pick = (ask: AskView, choice: number | 'you decide') => {
    if (isUnread(ask)) return;
    const now = standing(ask);
    // his note lit it: taken back, the ask is open and the note stays
    const inLine = draftOf(draftKey(jobName, now));
    const isRubbedOut =
      lineOf(now, inLine).trim() === '' &&
      notesBeside(now, inLine).length === 0;
    if (choice === 'you decide' && isOwnAnswer(now) && !isRubbedOut)
      save(now, { isReady: false });
    else save(ask, { pick: choiceOf(now) === choice ? 'none' : choice });
  };

  /** what stands is ready; with nothing said yet, the recommendation is. Then the next one that waits for him opens */
  const tick = (pressed: AskView, sendNow: boolean) => {
    const ask = standing(pressed);
    const asks = readAsks();
    const name = draftKey(jobName, ask);
    const edited = editedIn(ask, draftOf(name));
    // opened to change and left as it was: there is nothing new in it
    if (edited && !hasWords(ask)) dropDraft(name);
    const draft = typedOn(ask);
    const inLine = draftOf(name);
    const isSaid =
      hasChoice(ask) ||
      lineOf(ask, inLine).trim() !== '' ||
      notesBeside(ask, inLine).length > 0;
    if (isUnread(ask) || isJustTicked(ask)) return;
    // an answer he rubbed out is not the recommended one
    if (
      !isSaid &&
      (edited || ask.recommend === undefined || ask.state !== 'open')
    )
      return;
    save(
      ask,
      {
        isReady: true,
        // the server knows nothing of words typed under another one
        isRoundKept:
          asks.some(
            (other) =>
              other.id !== ask.id && !isLocked(other) && hasWords(other),
          ) || undefined,
        pick:    isSaid ? choiceOf(ask) : ask.recommend,
        sendNow: sendNow || undefined,
      },
      draft,
    );
    onTicked(ask, draft?.text.trim() ? draft.key : edited?.id);
    tickedRef.current = { at: performance.now(), id: ask.id };
    const next = nextOpenAsk(readAsks(), ask.id);
    if (!next) return;
    openedRef.current = { at: performance.now(), id: next };
    navigate(askPath(jobName, next));
  };

  const untick = (ask: AskView) => {
    if (!isJustTicked(ask)) save(ask, { isReady: false });
  };

  return { comment, hasWords, isLast, pick, tick, untick };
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

  return `pick ${ what }`;
};

interface Change {
  isReady?:     boolean;
  isRoundKept?: boolean | undefined;
  pick?:        AnswerInput[ 'pick' ] | undefined;
  sendNow?:     boolean | undefined;
}
