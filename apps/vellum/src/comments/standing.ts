import type { CommentView } from '../../wire/index.ts';

/** where his last word on a comment is, in a word or two; nothing once it is his turn, or nobody's */
export const standingOf = ({
  asker,
  claim,
  isUnsent,
  readBy,
  turn,
}: CommentView) => {
  if (turn !== 'agent') return undefined;
  if (claim) return `${ claim.by } is on it`;
  // his answer to another agent's question is that one's to read, whoever else was given it
  if (asker && asker !== 'designer')
    return readBy.includes(asker) ? `read by ${ asker }` : `waiting for ${ asker }`;
  if (readBy.length > 0) return `read by ${ readBy.join(', ') }`;

  return isUnsent ? 'not sent' : 'sent';
};
