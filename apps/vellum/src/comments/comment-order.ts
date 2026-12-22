import type { CommentView } from '../../wire/index.ts';

/** how the list stands: what waits for him, what an agent resolved since he looked, the rest; the resolved ones only when asked for */
export const groupsOf = (
  comments: readonly CommentView[],
  withResolved: boolean,
) => {
  const newest = comments.toReversed();

  return {
    needsYou: newest.filter(({ turn }) => turn === 'dima'),
    resolved: withResolved
      ? newest.filter(({ isNew, state }) => state === 'resolved' && !isNew)
      : [],
    resolvedNew: newest.filter(({ isNew }) => isNew),
    waiting:     newest.filter(({ turn }) => turn === 'agent'),
  };
};

export const needsYou = (comments: readonly CommentView[]) =>
  comments.filter(({ turn }) => turn === 'dima').length;

/** a resolved one he has looked at is off the boards and off the list, unless he opens it or asks for them all */
export const shownComments = (
  comments: readonly CommentView[],
  open: number | undefined,
  withResolved: boolean,
) =>
  comments.filter(
    ({ isNew, number, state }) =>
      state === 'open' || isNew || withResolved || number === open,
  );
