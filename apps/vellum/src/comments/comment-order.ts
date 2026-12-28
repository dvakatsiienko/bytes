import type { CommentView } from '../../wire/index.ts';
import { NOT_SENT, standingOf } from '@/comments/standing.ts';

/** where a comment stands in the list: what he said and did not send, what waits for him, what an agent resolved since he looked, the rest; a resolved one only when asked for */
export const groupOf = (
  comment: CommentView,
  withResolved: boolean,
): Group | undefined => {
  const { isNew, turn } = comment;
  if (isNew) return 'resolvedNew';
  if (turn === 'nobody') return withResolved ? 'resolved' : undefined;

  if (turn === 'dima') return 'needsYou';

  return standingOf(comment) === NOT_SENT ? 'unsent' : 'waiting';
};

/** the newest first; the one he is typing in stays where it was, or its line would go from under his hands */
export const groupsOf = (
  comments: readonly CommentView[],
  withResolved: boolean,
  typing?: Placed,
) => {
  const newest = comments.toReversed();
  const of = (group: Group) =>
    newest.filter(
      (comment) =>
        (comment.number === typing?.number
          ? typing.group
          : groupOf(comment, withResolved)) === group,
    );

  return {
    needsYou:    of('needsYou'),
    resolved:    of('resolved'),
    resolvedNew: of('resolvedNew'),
    unsent:      of('unsent'),
    waiting:     of('waiting'),
  };
};

/** the next one that waits for him, below this one in the list and round again; none when nothing else does */
export const nextNeedsYou = (
  comments: readonly CommentView[],
  current?: number,
) => {
  const waiting = groupsOf(comments, false).needsYou.filter(
    ({ number }) => number !== current,
  );

  return (
    waiting.find(({ number }) => current !== undefined && number < current) ??
    waiting[ 0 ]
  )?.number;
};

export const needsYou = (comments: readonly CommentView[]) =>
  comments.filter(({ turn }) => turn === 'dima').length;

/** a resolved one he has looked at is off the screens and off the list, unless he opens it or asks for them all */
export const shownComments = (
  comments: readonly CommentView[],
  open: number | undefined,
  withResolved: boolean,
) =>
  comments.filter(
    ({ isNew, number, state }) =>
      state === 'open' || isNew || withResolved || number === open,
  );

type Group = 'needsYou' | 'resolved' | 'resolvedNew' | 'unsent' | 'waiting';

export interface Placed {
  group:  Group | undefined;
  number: number;
}
