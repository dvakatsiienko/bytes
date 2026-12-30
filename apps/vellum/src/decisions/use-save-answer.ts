import type {
  AnswerInput,
  DecisionView,
  DesignView,
} from '../../wire/index.ts';
import {
  decisionNameOf,
  decisionPath,
  isSameDecision,
} from '../../wire/index.ts';
import { useReadDecisions } from '@/decisions/client.ts';
import {
  hasChoice,
  isOwnAnswer,
  nextOpenDecision,
} from '@/decisions/decision-order.ts';
import type { Draft } from '@/decisions/drafts.ts';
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
} from '@/decisions/drafts.ts';
import { navigate } from '@/nav';
import { addPress, isPressed, noteAsComment, WAKE_DESIGNER } from '@/outbox';
import { useJustPressed } from '@/tick';
import { offerUndo } from '@/undo';

/** every way a decision is saved: a pick, a tick, and for one with no pin a comment. The words of the line go with the tick alone */
export const useSaveAnswer = (
  design: DesignView,
  onTicked: (decision: DecisionView, note: string | undefined) => void,
) => {
  const designName = design.name;
  const readDecisions = useReadDecisions(designName);

  const save = (
    decision: DecisionView,
    change: Change,
    words?: Pick<Draft, 'key' | 'over' | 'text'>,
  ) => {
    // locked, it takes no answer
    if (decision.isMoved) return;
    const { isReady, pick = null, sendNow } = change;
    const option =
      typeof pick === 'number' ? decision.options[ pick ] : undefined;
    if (typeof pick === 'number' && option === undefined) return;
    const id = words?.key ?? crypto.randomUUID();
    const note = words?.text.trim() ? words.text : '';
    addPress(
      {
        screen: decision.screen,
        body:   {
          id:         decision.id,
          isReady,
          key:        id,
          note,
          option,
          over:       words?.over && [ ...words.over ],
          pick,
          question:   decision.question,
          sawApplied: decision.applied?.in ?? '',
          sendNow,
        },
        call:   'answer',
        id,
        design: designName,
        says:   change.says ?? saidOf(decision, change, option),
        text:   note || undefined,
      },
      words && (() => settleDraft(draftKey(designName, decision), words)),
    );
  };

  /** the words he typed there, unless a press has them already */
  const typedOn = (decision: DecisionView) => {
    const draft = draftOf(draftKey(designName, decision));

    return draft && !isPressed(draft.key) ? draft : undefined;
  };

  /** one with no pin takes no answer: his words are a comment that belongs to it */
  const comment = (decision: DecisionView) => {
    const draft = typedOn(decision);
    if (
      !draft?.text.trim() ||
      !design.screens.some(({ file }) => file === decision.screen)
    )
      return;
    addPress(
      {
        ...noteAsComment({
          decision: decision.id,
          screen:   decision.screen,
          id:       draft.key,
          question: decision.question,
          round:    design.round,
          text:     draft.text,
        }),
        design: designName,
      },
      () => emptyDraft(draftKey(designName, decision), draft, decision),
    );
  };

  /** words that wait for his tick */
  const hasWords = (decision: DecisionView) =>
    isUnticked(decision, draftOf(draftKey(designName, decision)));

  /** the decision with every press before this one in it; asked anew under the same id, it is another decision */
  const standing = (decision: DecisionView) =>
    readDecisions().find(
      (one) =>
        isSameDecision(one.id, decision.id) &&
        one.question === decision.question,
    ) ?? decision;

  const { isResting, rest } = useJustPressed();

  /** picks it, or takes the pick back when it is the one in force */
  const pick = (decision: DecisionView, choice: number | 'you decide') => {
    if (isResting(decision.id)) return;
    const now = standing(decision);
    // his note lit it: taken back, the decision is open and the note stays
    const inLine = draftOf(draftKey(designName, now));
    const isRubbedOut =
      lineOf(now, inLine).trim() === '' &&
      notesBeside(now, inLine).length === 0;
    if (choice === 'you decide' && isOwnAnswer(now) && !isRubbedOut)
      save(now, { isReady: false });
    else save(decision, { pick: choiceOf(now) === choice ? 'none' : choice });
  };

  /** what stands is sent; with nothing said yet, the recommendation is. Then the next one that waits for him opens */
  const tick = (pressed: DecisionView, sendNow: boolean) => {
    const decision = standing(pressed);
    const name = draftKey(designName, decision);
    const edited = editedIn(decision, draftOf(name));
    // opened to change and left as it was: there is nothing new in it
    const isAsGiven = edited !== undefined && !hasWords(decision);
    if (isAsGiven) dropDraft(name);
    // what is in the line after that was not when he ticked
    const draft = isAsGiven ? undefined : typedOn(decision);
    const inLine = isAsGiven ? undefined : draftOf(name);
    const isSaid =
      hasChoice(decision) ||
      lineOf(decision, inLine).trim() !== '' ||
      notesBeside(decision, inLine).length > 0;
    if (isResting(decision.id) || isResting(tickOf(decision))) return;
    // an answer he rubbed out is not the recommended one
    if (
      !isSaid &&
      (edited || decision.recommend === undefined || decision.state !== 'open')
    )
      return;
    save(
      decision,
      {
        isReady: true,
        pick:    isSaid ? choiceOf(decision) : decision.recommend,
        sendNow: sendNow || undefined,
      },
      draft,
    );
    onTicked(decision, draft?.text.trim() ? draft.key : edited?.id);
    // with no next one the tick stays under his hand; another pick there is one he means
    rest(tickOf(decision));
    const next = nextOpenDecision(readDecisions(), decision.id);
    if (!next) return;
    rest(next);
    navigate(decisionPath(designName, next));
  };

  const untick = (decision: DecisionView) => {
    if (!isResting(tickOf(decision))) save(decision, { isReady: false });
  };

  /** what «edit», an empty line and a tick do, in one press; an answer that was this note alone is open again */
  const deleteNote = (pressed: DecisionView, noteId: string) => {
    const decision = standing(pressed);
    const notes = notesOnFile(decision);
    const note = notes.find(({ id }) => id === noteId);
    // the next note comes up under a second click
    if (!note || isResting(notesOf(decision))) return;
    rest(notesOf(decision));
    const wasTicked = decision.state !== 'open';
    const key = crypto.randomUUID();
    save(
      decision,
      {
        isReady: wasTicked && (hasChoice(decision) || notes.length > 1),
        says:    `delete your note on ${ decisionNameOf(decision.id) }`,
      },
      { key, over: [ noteId ], text: '' },
    );
    offerUndo(`your note on ${ decisionNameOf(decision.id) } is deleted`, () => {
      const now = standing(decision);
      const isEmpty = !hasChoice(now) && notesOnFile(now).length === 0;
      save(
        decision,
        {
          // what he said meanwhile and did not tick stays so
          isReady: wasTicked && (now.state !== 'open' || isEmpty),
          says:    `bring back your note on ${ decisionNameOf(decision.id) }`,
        },
        { key: crypto.randomUUID(), over: [ key ], text: note.text },
      );
    });
  };

  return { comment, deleteNote, hasWords, pick, tick, untick };
};

/** without the ones the server refused */
const notesOnFile = (decision: DecisionView) =>
  (decision.answer?.notes ?? []).filter(({ isSent }) => isSent !== undefined);

/** its tick alone, for what rests a moment */
const tickOf = ({ id }: DecisionView) => `${ id }/tick`;

const notesOf = ({ id }: DecisionView) => `${ id }/notes`;

/** the choice as the page shows it, so a tick means what he sees; null keeps one that is no option any more */
const choiceOf = (decision: DecisionView) =>
  decision.answer?.youDecide ? 'you decide' : (decision.answer?.pick ?? null);

/** the press in words, for the day it does not land */
const saidOf = (
  { id }: DecisionView,
  { isReady, pick = null, sendNow }: Change,
  option: string | undefined,
) => {
  const name = decisionNameOf(id);
  const what = option === undefined ? name : `«${ option }» on ${ name }`;
  if (sendNow) return `tick ${ what } and ${ WAKE_DESIGNER }`;
  if (isReady !== undefined) return `${ isReady ? 'tick' : 'untick' } ${ what }`;
  if (pick === 'none') return `take the pick off ${ name }`;
  if (pick === 'you decide') return `«you decide» on ${ name }`;

  return `pick ${ what }`;
};

interface Change {
  isReady?: boolean;
  pick?:    AnswerInput[ 'pick' ] | undefined;
  /** the press in words, where they are not what the rest of it says */
  says?:    string;
  sendNow?: boolean | undefined;
}
