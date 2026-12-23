import type { AskView } from '../../wire/index.ts';
import { isLocked } from '@/asks/ask-order.ts';
import { createDrafts } from '@/drafts';

/**
 * What he said on an ask stands in its line, and changing it there makes a draft: words not ticked yet, that go with its tick
 * and with nothing else. Until then what he gave before stands. The key carries the question:
 * an id used again for another question never shows the old words as its own.
 */

// it outlives the app's name, so the name is not in it
const notes = createDrafts<Draft>('unsaved-notes');

export const useDrafts = notes.use;
export const draftOf = notes.get;
export const dropDraft = notes.drop;
export const settleDraft = notes.settle;
export const restoreDraft = notes.restore;

export const draftKey = (job: string, ask: { id: string; question: string }) =>
  `${ job }/${ ask.id }/${ ask.question }`;

/** new words get a new key, so the server takes them even when an earlier try landed unheard */
export const typeDraft = (job: string, ask: AskView, text: string) => {
  const name = draftKey(job, ask);
  const before = draftOf(name);
  const over = before ? before.over : inLine(ask).map(({ id }) => id);
  // as they were, there is nothing to tick; words he rubbed out must not come again
  if (text === lineOf(ask, undefined) && isAllInLine(ask, over))
    dropDraft(name);
  else
    notes.set(name, {
      ask:      ask.id,
      board:    ask.board,
      job,
      key:      crypto.randomUUID(),
      ...(over?.length ? { over } : {}),
      question: ask.question,
      text,
    });
};

/** they went as a comment; the notes they began as stay out of the line, unless they were given with a tick and stand */
export const emptyDraft = (name: string, draft: Draft, ask: AskView) => {
  if (draftOf(name)?.key !== draft.key) return;
  if (draft.over && ask.state === 'open')
    notes.set(name, { ...draft, key: crypto.randomUUID(), text: '' });
  else dropDraft(name);
};

/** what he said on an ask he can answer; one the server refused is not among them */
const inLine = (ask: AskView) =>
  isLocked(ask)
    ? []
    : (ask.answer?.notes ?? []).filter(({ isSent }) => isSent !== undefined);

const isAllInLine = (ask: AskView, over: readonly string[] = []) => {
  const now = inLine(ask);

  return now.length === over.length && now.every(({ id }) => over.includes(id));
};

/** words in the line that wait for his tick: typed, said with no tick, or a given note he rubbed out */
export const isUnticked = (ask: AskView, draft: Draft | undefined) => {
  if (draft)
    return draft.text.trim() !== '' || (ask.state !== 'open' && !isLocked(ask));

  return (
    ask.state === 'open' &&
    inLine(ask).some(({ isSent, text }) => !isSent && text.trim() !== '')
  );
};

/** the designer has a note that these words would change */
export const isGivenChanged = (ask: AskView, draft: Draft | undefined) =>
  draft?.over !== undefined &&
  (ask.answer?.notes ?? []).some(
    ({ id, isSent }) => isSent === true && draft.over?.includes(id),
  );

/** what stands in the line of an ask */
export const lineOf = (ask: AskView, draft: Draft | undefined) =>
  draft?.text ??
  inLine(ask)
    .map(({ text }) => text)
    .join('\n');

/** the notes that stand above the line, and not in it */
export const notesBeside = (ask: AskView, draft: Draft | undefined) => {
  const inIt = draft ? (draft.over ?? []) : inLine(ask).map(({ id }) => id);

  return (ask.answer?.notes ?? []).filter(({ id }) => !inIt.includes(id));
};

export interface Draft {
  ask:      string;
  /** a draft from before this was kept has none */
  board?:   string;
  job:      string;
  /** the id the saved line will carry */
  key:      string;
  /** the notes that these words began as */
  over?:    readonly string[];
  question: string;
  text:     string;
}
