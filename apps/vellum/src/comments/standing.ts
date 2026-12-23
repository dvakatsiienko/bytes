import type { CommentView } from '../../wire/index.ts';
import { isAnswerToOther } from '../../wire/index.ts';
import { agentName, agentNames } from '@/comments/spoken.ts';

/** the agent a comment waits for */
export const waitsFor = (comment: CommentView) => {
  const { asker, claim, isOwed, spot } = comment;
  if (claim) return claim.by;
  // on a canvas any agent may take it
  if (spot) return asker ?? ANY_AGENT;

  return asker && !isOwed && isAnswerToOther(comment, 'designer')
    ? asker
    : 'designer';
};

export const ANY_AGENT = 'any agent';
export const NOT_SENT = 'not sent';

/** where his last word on a comment is, in a word or two; nothing once it is his turn, or nobody's */
export const standingOf = (comment: CommentView) => {
  const { asker, claim, isOwed, isUnsent, readBy, spot, turn } = comment;
  // what he resolved or took back is still to tell
  const isOthers =
    asker !== undefined && !isOwed && isAnswerToOther(comment, 'designer');
  if (turn !== 'agent' && !(isOthers && isUnsent && !spot))
    return isUnsent && !spot ? NOT_SENT : undefined;
  if (claim) return `${ agentName(claim.by) } is on it`;
  // on a canvas nothing is held back: an agent may read it at any moment
  if (spot)
    return readBy.length > 0 ? `read by ${ agentNames(readBy) }` : 'not read yet';
  // his answer to another agent's question is that one's to read, whoever else was given it;
  // one the designer still has to get comes first
  if (isOthers)
    return readBy.includes(asker) ? `read by ${ asker }` : `waiting for ${ asker }`;
  // any agent may have read it, and the designer gets it with the next send all the same
  if (isUnsent) return NOT_SENT;

  return readBy.length > 0 ? `read by ${ agentNames(readBy) }` : 'sent';
};

/** his answer went out, or the agent that asked read it: a send has nothing to add, and taking it back is news */
export const isHeard = (
  comment: CommentView,
  now: NonNullable<CommentView[ 'asks' ]>,
) => {
  const { asker, asks, isUnsent, readBy, spot } = comment;
  if (asks?.is !== now.is || now.is === 'open') return false;
  if (spot) return readBy.length > 0;

  return (
    !isUnsent ||
    (waitsFor(comment) !== 'designer' &&
      asker !== undefined &&
      readBy.includes(asker))
  );
};

/** the same with what he answered on one that asks in front; words with no tick are no answer, and that is said */
export const standingWith = (
  comment: CommentView,
  asks: CommentView[ 'asks' ],
  isUnsaved: boolean,
) => {
  const standing = isUnsaved ? 'not saved yet' : standingOf(comment);
  if (!asks || comment.state !== 'open') return standing;
  if (asks.is !== 'open')
    return [
      asks.is,
      isUnsaved || comment.turn === 'agent' ? standing : undefined,
    ]
      .filter(Boolean)
      .join(', ');
  const last = comment.words.at(-1);

  return standing ?? (last?.by === 'dima' ? 'not ticked' : undefined);
};
