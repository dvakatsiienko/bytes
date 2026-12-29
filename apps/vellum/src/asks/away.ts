import type { AskView, CommentView } from '../../wire/index.ts';
import { isSaidOn } from '../../wire/index.ts';
import { isSent } from './ask-order.ts';

/**
 * Settled: the designer has his answer as it stands, and nothing asks for him again. A cleared one is not: its id may
 * stand for a new question by now, and nobody can tell.
 */
export const isSettled = (
  ask: AskView,
  comments: readonly Pick<CommentView, 'ask' | 'turn'>[],
  round: number,
) =>
  isSent(ask) &&
  !ask.isMoved &&
  !comments.some(
    ({ ask: about, turn }) => turn === 'dima' && isSaidOn(about, ask, round),
  );

/**
 * Which asks are away. While they are hidden no ask joins them, so a send moves nothing under him: that waits for a
 * reload, a new round, or his next «hide». One that asks for him again leaves at once, and stays out. The line over the
 * list comes and goes with the design and its round alone, for it moves the list too.
 */
export const awayAfter = (
  before: Away,
  now: { isShown: boolean; round: number; settled: ReadonlySet<string> },
): Away => {
  const isNewRound = before.round !== now.round;
  const isAnew = before.isShown || isNewRound;
  const ids = isAnew
    ? now.settled
    : new Set([ ...before.ids ].filter((id) => now.settled.has(id)));

  return {
    hasLine: isNewRound ? ids.size > 0 : before.hasLine,
    ids,
    isShown: now.isShown,
    round:   now.round,
  };
};

export interface Away {
  hasLine: boolean;
  ids:     ReadonlySet<string>;
  isShown: boolean;
  round:   number;
}
