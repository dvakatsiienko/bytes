import { createDrafts } from '@/drafts';

/**
 * The words typed under an ask and not saved yet. The key carries the question:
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
export const typeDraft = (
  job: string,
  ask: { board: string; id: string; question: string },
  text: string,
) => {
  const name = draftKey(job, ask);
  if (text === '') dropDraft(name);
  else
    notes.set(name, {
      ask:      ask.id,
      board:    ask.board,
      job,
      key:      crypto.randomUUID(),
      question: ask.question,
      text,
    });
};

export interface Draft {
  ask:      string;
  /** a draft from before this was kept has none */
  board?:   string;
  job:      string;
  /** the id the saved line will carry */
  key:      string;
  question: string;
  text:     string;
}
