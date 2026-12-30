import type { AskView } from '../../wire/index.ts';
import { askPath, isSameAsk } from '../../wire/index.ts';
import { isLocked } from '@/asks/ask-order.ts';
import {
  draftKey,
  draftOf,
  dropDraft,
  editNote,
  lineOf,
  typeDraft,
} from '@/asks/drafts.ts';
import { focusLineOf } from '@/asks/focus-line.ts';
import { navigate } from '@/nav';
import { isPressed } from '@/outbox';

/** words that came just after his tick go to the note he ticked, and that ask opens again; false when it takes none */
export const addLateWords = (
  design: string,
  asks: readonly AskView[],
  ticked: TickedAsk,
  words: string,
) => {
  const ask = asks.find(
    ({ id, question }) =>
      isSameAsk(id, ticked.ask.id) && question === ticked.ask.question,
  );
  if (!ask || isLocked(ask)) return false;
  const name = draftKey(design, ask);
  // with no room in the browser a ticked line stays until it lands: its words are the note already
  const typed = draftOf(name);
  if (typed && isPressed(typed.key)) dropDraft(name);
  const draft = draftOf(name);
  const isInNote =
    ticked.note && !draft && editNote(design, ask, ticked.note, words);
  // the server let go of a note that says what the one before it said
  if (!isInNote) {
    const line = lineOf(ask, draft);
    typeDraft(design, ask, line.trim() === '' ? words : `${ line }\n${ words }`);
  }
  navigate(askPath(design, ask.id));
  focusLineOf(ask.id);

  return true;
};

export interface TickedAsk {
  ask:  AskView;
  /** the note that went with it */
  note: string | undefined;
}
