import type { CommentView } from '../../wire/index.ts';
import { isForAsker } from '../../wire/index.ts';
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
const HAS_IT = 'the designer has it';
const SENT = 'sent';
export const UNREAD = 'not read yet';

/** where his last word on a comment is, in a word or two; nothing once it is his turn, or nobody's */
export const standingOf = (comment: CommentView) => {
  const { asker, claim, readBy, spot, stand, turn } = comment;
  // his answer to another agent's question is that one's to read, whoever else was given it
  const isOthers = asker !== undefined && isForAsker(comment);
  const isToTell = stand === 'ready' || stand === 'taken back';
  if (turn !== 'agent' && !(isOthers && isToTell)) return undefined;
  if (claim) return `${ agentName(claim.by) } is on it`;
  if (isOthers)
    return readBy.includes(asker) ? `read by ${ asker }` : `waiting for ${ asker }`;
  // any agent may have read it, and the designer has not
  if (isToTell) return SENT;
  if (!spot && readBy.includes('designer')) return HAS_IT;
  if (readBy.length > 0) return `read by ${ agentNames(readBy) }`;

  return spot ? UNREAD : SENT;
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
