import type { AnswerInput, AskView, DesignView } from '../../wire/index.ts';
import { askPath, isSameAsk } from '../../wire/index.ts';
import { hasChoice, isOwnAnswer, nextOpenAsk } from '@/asks/ask-order.ts';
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
import { navigate } from '@/nav';
import { addPress, isPressed, noteAsComment, WAKE_DESIGNER } from '@/outbox';
import { useJustPressed } from '@/tick';
import { offerUndo } from '@/undo';

/** every way an ask is saved: a pick, a tick, and for one with no pin a comment. The words of the line go with the tick alone */
export const useSaveAnswer = (
  design: DesignView,
  onTicked: (ask: AskView, note: string | undefined) => void,
) => {
  const designName = design.name;
  const readAsks = useReadAsks(designName);

  const save = (
    ask: AskView,
    change: Change,
    words?: Pick<Draft, 'key' | 'over' | 'text'>,
  ) => {
    // locked, it takes no answer
    if (ask.isMoved) return;
    const { isReady, pick = null, sendNow } = change;
    const option = typeof pick === 'number' ? ask.options[ pick ] : undefined;
    if (typeof pick === 'number' && option === undefined) return;
    const id = words?.key ?? crypto.randomUUID();
    const note = words?.text.trim() ? words.text : '';
    addPress(
      {
        screen: ask.screen,
        body:   {
          id:         ask.id,
          isReady,
          key:        id,
          note,
          option,
          over:       words?.over && [ ...words.over ],
          pick,
          question:   ask.question,
          sawApplied: ask.applied?.in ?? '',
          sendNow,
        },
        call:   'answer',
        id,
        design: designName,
        says:   change.says ?? saidOf(ask, change, option),
        text:   note || undefined,
      },
      words && (() => settleDraft(draftKey(designName, ask), words)),
    );
  };

  /** the words he typed there, unless a press has them already */
  const typedOn = (ask: AskView) => {
    const draft = draftOf(draftKey(designName, ask));

    return draft && !isPressed(draft.key) ? draft : undefined;
  };

  /** one with no pin takes no answer: his words are a comment that belongs to it */
  const comment = (ask: AskView) => {
    const draft = typedOn(ask);
    if (
      !draft?.text.trim() ||
      !design.screens.some(({ file }) => file === ask.screen)
    )
      return;
    addPress(
      {
        ...noteAsComment({
          ask:      ask.id,
          screen:   ask.screen,
          id:       draft.key,
          question: ask.question,
          round:    design.round,
          text:     draft.text,
        }),
        design: designName,
      },
      () => emptyDraft(draftKey(designName, ask), draft, ask),
    );
  };

  /** words that wait for his tick */
  const hasWords = (ask: AskView) =>
    isUnticked(ask, draftOf(draftKey(designName, ask)));

  /** the ask with every press before this one in it; asked anew under the same id, it is another ask */
  const standing = (ask: AskView) =>
    readAsks().find(
      (one) => isSameAsk(one.id, ask.id) && one.question === ask.question,
    ) ?? ask;

  const { isResting, rest } = useJustPressed();

  /** picks it, or takes the pick back when it is the one in force */
  const pick = (ask: AskView, choice: number | 'you decide') => {
    if (isResting(ask.id)) return;
    const now = standing(ask);
    // his note lit it: taken back, the ask is open and the note stays
    const inLine = draftOf(draftKey(designName, now));
    const isRubbedOut =
      lineOf(now, inLine).trim() === '' &&
      notesBeside(now, inLine).length === 0;
    if (choice === 'you decide' && isOwnAnswer(now) && !isRubbedOut)
      save(now, { isReady: false });
    else save(ask, { pick: choiceOf(now) === choice ? 'none' : choice });
  };

  /** what stands is sent; with nothing said yet, the recommendation is. Then the next one that waits for him opens */
  const tick = (pressed: AskView, sendNow: boolean) => {
    const ask = standing(pressed);
    const name = draftKey(designName, ask);
    const edited = editedIn(ask, draftOf(name));
    // opened to change and left as it was: there is nothing new in it
    const isAsGiven = edited !== undefined && !hasWords(ask);
    if (isAsGiven) dropDraft(name);
    // what is in the line after that was not when he ticked
    const draft = isAsGiven ? undefined : typedOn(ask);
    const inLine = isAsGiven ? undefined : draftOf(name);
    const isSaid =
      hasChoice(ask) ||
      lineOf(ask, inLine).trim() !== '' ||
      notesBeside(ask, inLine).length > 0;
    if (isResting(ask.id) || isResting(tickOf(ask))) return;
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
        pick:    isSaid ? choiceOf(ask) : ask.recommend,
        sendNow: sendNow || undefined,
      },
      draft,
    );
    onTicked(ask, draft?.text.trim() ? draft.key : edited?.id);
    // with no next one the tick stays under his hand; another pick there is one he means
    rest(tickOf(ask));
    const next = nextOpenAsk(readAsks(), ask.id);
    if (!next) return;
    rest(next);
    navigate(askPath(designName, next));
  };

  const untick = (ask: AskView) => {
    if (!isResting(tickOf(ask))) save(ask, { isReady: false });
  };

  /** what «edit», an empty line and a tick do, in one press; an answer that was this note alone is open again */
  const deleteNote = (pressed: AskView, noteId: string) => {
    const ask = standing(pressed);
    const notes = notesOnFile(ask);
    const note = notes.find(({ id }) => id === noteId);
    // the next note comes up under a second click
    if (!note || isResting(notesOf(ask))) return;
    rest(notesOf(ask));
    const wasTicked = ask.state !== 'open';
    const key = crypto.randomUUID();
    save(
      ask,
      {
        isReady: wasTicked && (hasChoice(ask) || notes.length > 1),
        says:    `delete your note on ${ ask.id }`,
      },
      { key, over: [ noteId ], text: '' },
    );
    offerUndo(`your note on ${ ask.id } is deleted`, () => {
      const now = standing(ask);
      const isEmpty = !hasChoice(now) && notesOnFile(now).length === 0;
      save(
        ask,
        {
          // what he said meanwhile and did not tick stays so
          isReady: wasTicked && (now.state !== 'open' || isEmpty),
          says:    `bring back your note on ${ ask.id }`,
        },
        { key: crypto.randomUUID(), over: [ key ], text: note.text },
      );
    });
  };

  return { comment, deleteNote, hasWords, pick, tick, untick };
};

/** without the ones the server refused */
const notesOnFile = (ask: AskView) =>
  (ask.answer?.notes ?? []).filter(({ isSent }) => isSent !== undefined);

/** its tick alone, for what rests a moment */
const tickOf = ({ id }: AskView) => `${ id }/tick`;

const notesOf = ({ id }: AskView) => `${ id }/notes`;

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
  if (sendNow) return `tick ${ what } and ${ WAKE_DESIGNER }`;
  if (isReady !== undefined) return `${ isReady ? 'tick' : 'untick' } ${ what }`;
  if (pick === 'none') return `take the pick off ${ id }`;
  if (pick === 'you decide') return `«you decide» on ${ id }`;

  return `pick ${ what }`;
};

interface Change {
  isReady?: boolean;
  pick?:    AnswerInput[ 'pick' ] | undefined;
  /** the press in words, where they are not what the rest of it says */
  says?:    string;
  sendNow?: boolean | undefined;
}
