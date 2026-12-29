import type { CommentView } from '../../wire/index.ts';
import { isForAsker } from '../../wire/index.ts';
import { HAS_IT, NOT_READ } from '@/arrival';
import { agentName, agentNames } from '@/comments/spoken.ts';

/** where a comment stands, in the page's words; what it means is `wire/comment-state.ts`'s to say */

/** the agent a comment waits for */
export const waitsFor = (comment: CommentView) => {
  const { asker, claim, spot } = comment;
  if (claim) return claim.by;
  // on a blueprint any agent may take it
  if (spot) return asker ?? ANY_AGENT;

  return asker && isForAsker(comment) ? asker : 'designer';
};

export const ANY_AGENT = 'any agent';
export const NOT_SENT = 'not sent';
/** on a drawing nobody sends: it is there to be read */
export const UNREAD = 'not read yet';

/** where his last word on a comment is, in a word or two; nothing once it is his turn, or nobody's */
export const standingOf = (comment: CommentView) => {
  const { asker, claim, readBy, spot, stand, turn } = comment;
  // his answer to another agent's question is that one's to read, whoever else was given it
  const isOthers = asker !== undefined && isForAsker(comment);
  // what he resolved or took back is still to tell
  const isToTell = stand === 'ready' || stand === 'taken back';
  if (turn !== 'agent' && !(isOthers && isToTell))
    return isToTell && !spot ? NOT_SENT : undefined;
  if (claim) return `${ agentName(claim.by) } is on it`;
  if (isOthers)
    return readBy.includes(asker) ? `read by ${ asker }` : `waiting for ${ asker }`;
  // any agent may have read it, and the designer gets it with the next send all the same
  if (isToTell) return NOT_SENT;
  if (!spot && readBy.includes('designer')) return HAS_IT;
  if (readBy.length > 0) return `read by ${ agentNames(readBy) }`;

  // on a blueprint nothing is held back: an agent may read it at any moment
  return spot ? UNREAD : NOT_READ;
};

/** his answer went out, or the agent that asked read it: a send has nothing to add, and taking it back is news */
export const isSent = ({ asks, stand }: CommentView) =>
  asks !== undefined &&
  asks.is !== 'open' &&
  (stand === 'sent' || stand === 'read');

/** the same with what he answered on one that asks in front; words with no tick are no answer, and that is said */
export const standingWith = (comment: CommentView, isUnsaved: boolean) => {
  const { asks } = comment;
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
