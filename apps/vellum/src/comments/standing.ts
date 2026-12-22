import type { CommentView } from '../../wire/index.ts';
import { isAnswerToOther } from '../../wire/index.ts';

/** where his last word on a comment is, in a word or two; nothing once it is his turn, or nobody's */
export const standingOf = (comment: CommentView) => {
  const { asker, claim, isOwed, isUnsent, readBy, turn } = comment;
  // what he resolved or took back is still to tell
  if (turn !== 'agent') return isUnsent ? 'not sent' : undefined;
  if (claim) return `${ claim.by } is on it`;
  // his answer to another agent's question is that one's to read, whoever else was given it;
  // one the designer still has to get comes first
  if (asker && !isOwed && isAnswerToOther(comment, 'designer'))
    return readBy.includes(asker) ? `read by ${ asker }` : `waiting for ${ asker }`;
  // any agent may have read it, and the designer gets it with the next send all the same
  if (isUnsent) return 'not sent';

  return readBy.length > 0 ? `read by ${ readBy.join(', ') }` : 'sent';
};
