import type { DecisionView } from '../../wire/index.ts';
import { decisionPath, isSameDecision } from '../../wire/index.ts';
import { isLocked } from '@/decisions/decision-order.ts';
import {
  draftKey,
  draftOf,
  dropDraft,
  editNote,
  lineOf,
  typeDraft,
} from '@/decisions/drafts.ts';
import { focusLineOf } from '@/decisions/focus-line.ts';
import { navigate } from '@/nav';
import { isPressed } from '@/outbox';

/** words that came just after his tick go to the note he ticked, and that decision opens again; false when it takes none */
export const addLateWords = (
  design: string,
  decisions: readonly DecisionView[],
  ticked: TickedDecision,
  words: string,
) => {
  const decision = decisions.find(
    ({ id, question }) =>
      isSameDecision(id, ticked.decision.id) &&
      question === ticked.decision.question,
  );
  if (!decision || isLocked(decision)) return false;
  const name = draftKey(design, decision);
  // with no room in the browser a ticked line stays until it lands: its words are the note already
  const typed = draftOf(name);
  if (typed && isPressed(typed.key)) dropDraft(name);
  const draft = draftOf(name);
  const isInNote =
    ticked.note && !draft && editNote(design, decision, ticked.note, words);
  // the server let go of a note that says what the one before it said
  if (!isInNote) {
    const line = lineOf(decision, draft);
    typeDraft(
      design,
      decision,
      line.trim() === '' ? words : `${ line }\n${ words }`,
    );
  }
  navigate(decisionPath(design, decision.id));
  focusLineOf(decision.id);

  return true;
};

export interface TickedDecision {
  decision: DecisionView;
  /** the note that went with it */
  note:     string | undefined;
}
