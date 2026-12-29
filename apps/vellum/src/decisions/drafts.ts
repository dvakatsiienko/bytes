import type { DecisionView } from '../../wire/index.ts';
import { decisionKeyOf } from '../../wire/index.ts';
import { createDrafts } from '@/drafts';

/**
 * The words typed under a decision and not ticked yet: they go with its tick and with nothing else. The key carries the question:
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

export const draftKey = (
  design: string,
  decision: { id: string; question: string },
) => `${ design }/${ decisionKeyOf(decision.id) }/${ decision.question }`;

/** new words get a new key, so the server takes them even when an earlier try landed unheard */
export const typeDraft = (
  design: string,
  decision: DecisionView,
  text: string,
) => {
  const name = draftKey(design, decision);
  const before = draftOf(name);
  const over = before ? before.over : inLine(decision).map(({ id }) => id);
  // the words he had back and rubbed out must not come again
  if (text === '' && !over?.length && inLine(decision).length === 0)
    dropDraft(name);
  else
    notes.set(name, {
      decision: decision.id,
      screen:   decision.screen,
      design,
      key:      crypto.randomUUID(),
      ...(over?.length ? { over } : {}),
      ...(before?.edits ? { edits: before.edits } : {}),
      question: decision.question,
      text,
    });
};

/** they went as a comment; the notes they began as stay out of the line, and one he gave stands as it was */
export const emptyDraft = (
  name: string,
  draft: Draft,
  decision: DecisionView,
) => {
  if (draftOf(name)?.key !== draft.key) return;
  const over = inLine({ ...decision, isMoved: false }).flatMap(({ id }) =>
    draft.over?.includes(id) && id !== draft.edits ? [ id ] : [],
  );
  if (over.length > 0) {
    const { edits: _, ...rest } = draft;
    notes.set(name, { ...rest, key: crypto.randomUUID(), over, text: '' });
  } else dropDraft(name);
};

/** notes of an open decision that the server has and no handover took: said with no tick, or taken back, they are his to change */
const inLine = (decision: DecisionView) =>
  decision.state === 'open' && !decision.isMoved
    ? (decision.answer?.notes ?? []).filter(({ isSent }) => isSent === false)
    : [];

/** the given note he changes in the line */
export const editedIn = (decision: DecisionView, draft: Draft | undefined) =>
  decision.answer?.notes.find(({ id }) => id === draft?.edits);

/** a note he gave comes back into the line, before what he typed there already; what he gave stands until his tick. False when that note is no more */
export const editNote = (
  design: string,
  decision: DecisionView,
  id: string,
  more = lineOf(decision, draftOf(draftKey(design, decision))),
) => {
  const note = decision.answer?.notes.find((one) => one.id === id);
  if (!note) return false;
  // what stands in the line already keeps the notes it began as
  const over =
    draftOf(draftKey(design, decision))?.over ??
    inLine(decision).map((one) => one.id);
  notes.set(draftKey(design, decision), {
    decision: decision.id,
    screen:   decision.screen,
    design,
    key:      crypto.randomUUID(),
    edits:    id,
    over:     [ ...new Set([ id, ...over ]) ],
    question: decision.question,
    text:     more.trim() === '' ? note.text : `${ note.text }\n${ more }`,
  });

  return true;
};

/** words in the line that wait for his tick: typed, said with no tick, or a given note that is not as it was */
export const isUnticked = (
  decision: DecisionView,
  draft: Draft | undefined,
) => {
  const edited = editedIn(decision, draft);
  // with more than that note in the line some of it was never ticked, and rubbed out it is a change too
  if (edited && draft && !decision.isMoved)
    return (
      (draft.over?.length ?? 0) > 1 || draft.text.trim() !== edited.text.trim()
    );

  return lineOf(decision, draft).trim() !== '';
};

/** what stands in the line of a decision */
export const lineOf = (decision: DecisionView, draft: Draft | undefined) =>
  draft?.text ??
  inLine(decision)
    .map(({ text }) => text)
    .join('\n');

/** the notes that stand above the line, and not in it */
export const notesBeside = (
  decision: DecisionView,
  draft: Draft | undefined,
) => {
  const inIt = draft
    ? (draft.over ?? [])
    : inLine(decision).map(({ id }) => id);

  return (decision.answer?.notes ?? []).filter(({ id }) => !inIt.includes(id));
};

export interface Draft {
  decision: string;
  /** a draft from before this was kept has none */
  screen?:  string;
  /** the note he gave and pressed «edit» on */
  edits?:   string;
  design:   string;
  /** the id the saved line will carry */
  key:      string;
  /** the notes that these words began as */
  over?:    readonly string[];
  question: string;
  text:     string;
}
