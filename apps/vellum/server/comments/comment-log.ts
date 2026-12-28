import type {
  BlueprintArrival,
  Comment,
  CommentLine,
  CommentWrite,
} from '../../wire/index.ts';
import {
  askerOf,
  claimOf,
  DIMA,
  hasMoreThan,
  isMarked,
  refusalOfDima,
  turnOf,
  TWIN,
} from '../../wire/index.ts';

/**
 * Comments as plain functions, on top of what their lines mean
 * (`wire/comment-state.ts`): what an agent may do, the next number, and what is
 * said already. No disk and no clock in here.
 */

/** why this write can't be; undefined when it can */
export const refusalOf = (
  comment: Comment,
  write: Exclude<CommentWrite, { kind: 'open' }>,
  author: string,
  now: number,
): string | undefined => {
  if (author === DIMA) return refusalOfDima(comment, write);

  return comment.state === 'taken back'
    ? 'dima took it back'
    : refusalOfAgent(comment, write, author, now);
};

const refusalOfAgent = (
  comment: Comment,
  write: Exclude<CommentWrite, { kind: 'open' }>,
  author: string,
  now: number,
) => {
  const { kind } = write;
  if (kind === 'reply' && write.mark !== undefined) return 'only dima ticks';
  if (kind === 'reply' && write.asks && !comment.asks)
    return 'it was not opened with --ask, so it takes no pick';
  if (
    kind === 'reword' ||
    kind === 'remove' ||
    kind === 'restore' ||
    kind === 'looked'
  )
    return 'only dima does that';
  if (comment.behind.includes(author))
    return 'dima said more since you read it, so read it again first';
  const isDimaIn = comment.words.some((word) => word.by === DIMA);
  if (isDimaIn && !comment.readers.includes(author)) return 'read it first';
  if (kind === 'reopen')
    return comment.state === 'open' ? 'it is open already' : undefined;
  if (comment.state === 'resolved')
    return `${ comment.words.at(-1)?.by } resolved it`;
  const claim = claimOf(comment, now);
  if (claim && claim.by !== author) return `${ claim.by } is on it`;
  // a next round would wipe his answer before the one that asked has it
  const asker = isMarked(comment) ? askerOf(comment) : undefined;
  if (
    kind === 'reply' &&
    asker !== undefined &&
    asker !== author &&
    comment.behind.includes(asker)
  )
    return `dima answered ${ asker }, who has not read it yet: resolve it if it is done, or leave it to ${ asker }`;
  const last = comment.words.at(-1);

  return last?.kind === 'reply' &&
    !last.maybeOn &&
    last.by !== DIMA &&
    last.by !== author
    ? `${ last.by } answered it already`
    : undefined;
};

/** the number of the next comment: above every one a line names, and past the lines nobody can read, which may have held one */
export const nextNumber = (lines: readonly CommentLine[], broken: number) => {
  const opened = lines.filter(({ kind }) => kind === 'open').length;
  const named = lines.flatMap((line) =>
    'comments' in line
      ? line.comments
      : 'comment' in line
        ? [ line.comment ]
        : [],
  );
  const counted = named.filter((number) => number < TWIN);

  return 1 + counted.reduce((a, b) => Math.max(a, b), opened + broken);
};

/** a write tried again: its id, and all it says; he may have let go of its pictures since, and it landed with them */
export const isSameWrite = (
  line: CommentLine,
  write: CommentWrite,
  author: string,
) =>
  line.author === author &&
  line.kind === write.kind &&
  (line.kind === 'open' ||
    !('comment' in write) ||
    !('comment' in line) ||
    line.comment === write.comment) &&
  (!('text' in line) || !('text' in write) || line.text === write.text);

export const picturesIn = (said: object) =>
  'pictures' in said ? ((said.pictures as string[] | undefined) ?? []) : [];

/** the same words again from the same hand, sent under a new id: said already */
export const isSaid = (
  comment: Comment,
  write: CommentWrite,
  author: string,
) => {
  const last = comment.words.at(-1);

  // resolved anew since he looked: that one is still news
  if (write.kind === 'looked')
    return !comment.isNew || hasMoreThan(comment, write);

  return (
    last !== undefined &&
    !last.maybeOn &&
    last.kind === write.kind &&
    last.by === author &&
    last.by !== DIMA &&
    last.text === ('text' in write ? write.text : '') &&
    // the same question with another pick is a new round
    !('asks' in write && write.asks?.pick !== last.pick)
  );
};

/** the ones of a handover that stand so, and who said the last word on each */
export const doneBy = (done: readonly Comment[], state: Comment[ 'state' ]) =>
  done
    .filter((comment) => comment.state === state)
    .map(({ number, words }) => ({
      by:      words.at(-1)?.by ?? '',
      comment: number,
    }));

/** no agent has read his last word, however it could have: a list, a claim or a `wait` */
const isUnread = (comment: Comment) => {
  const { asks, behind, isUnsent, readers, state, words } = comment;
  // words beside a question that he has not ticked wait for him, not for an agent
  if (
    asks &&
    !isUnsent &&
    turnOf(comment) === 'dima' &&
    words.at(-1)?.mark !== 'off'
  )
    return false;

  return (
    readers.length === behind.length &&
    (state !== 'taken back' || readers.length > 0)
  );
};

/** did what he said arrive, by what was read and not by who was called */
export const arrivalOf = (
  comments: readonly Comment[],
  calledAt: string | undefined,
): BlueprintArrival | undefined => {
  const unread = comments.filter(isUnread);
  const fresh = unread.filter(({ isUnsent }) => isUnsent).length;
  if (fresh > 0) return { comments: fresh, is: 'new' };
  if (unread.length > 0 && calledAt !== undefined)
    return { at: calledAt, is: 'called' };
  const readAt = comments
    .flatMap((comment) => comment.readAt ?? [])
    .toSorted()
    .at(-1);

  return readAt === undefined ? undefined : { at: readAt, is: 'read' };
};

/** the line that opened each comment, by its id: one that landed keeps its address, since what it is on may be gone */
export const landedIn = (messages: readonly CommentLine[]) =>
  new Map(
    messages.flatMap((line) =>
      line.kind === 'open' ? [ [ line.id, line ] as const ] : [],
    ),
  );
