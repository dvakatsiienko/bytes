import type { AskView } from '../../wire/index.ts';
import { createDrafts } from '@/drafts';

/**
 * The words typed under an ask and not ticked yet: they go with its tick and with nothing else. The key carries the question:
 * an id used again for another question never shows the old words as its own.
 */

// it outlives the app's name, so the name is not in it
const notes = createDrafts<Draft>('unsaved-notes');

export const useDrafts = notes.use;
export const useIsKept = notes.useIsKept;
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
  // the words he had back and rubbed out must not come again
  if (text === '' && !over?.length && inLine(ask).length === 0) dropDraft(name);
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

/** they went as a comment; the notes they began as stay out of the line */
export const emptyDraft = (name: string, draft: Draft) => {
  if (draftOf(name)?.key !== draft.key) return;
  if (draft.over)
    notes.set(name, { ...draft, key: crypto.randomUUID(), text: '' });
  else dropDraft(name);
};

/** notes of an open ask that the server has and no handover took: said with no tick, or taken back, they are his to change */
const inLine = (ask: AskView) =>
  ask.state === 'open' && !ask.isMoved
    ? (ask.answer?.notes ?? []).filter(({ isSent }) => isSent === false)
    : [];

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
  /** the notes of the server that these words began as */
  over?:    readonly string[];
  question: string;
  text:     string;
}
