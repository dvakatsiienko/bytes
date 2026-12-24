import type { AskView, CommentView } from '../../wire/index.ts';
import { isSaidOn } from '../../wire/index.ts';
import { isSent } from './ask-order.ts';

/**
 * Settled: the designer has his answer as it stands, and nothing asks for him again. A cleared one is too, for its
 * answer is gone and nobody can give it another.
 */
export const isSettled = (
  ask: AskView,
  comments: readonly Pick<CommentView, 'ask' | 'turn'>[],
  round: number,
) =>
  (ask.state === 'cleared' || (isSent(ask) && !ask.isMoved)) &&
  !comments.some(
    ({ ask: about, turn }) => turn === 'dima' && isSaidOn(about, ask, round),
  );

/**
 * Which asks are away. While they are hidden no ask joins them, so a send moves nothing under him: that waits for a
 * reload, a new round, or his next «hide». One that asks for him again leaves at once, and stays out.
 */
export const awayAfter = (
  before: Away,
  now: { isShown: boolean; round: number; settled: ReadonlySet<string> },
): Away => {
  const isAnew = before.isShown || before.round !== now.round;
  const ids = isAnew
    ? now.settled
    : new Set([ ...before.ids ].filter((id) => now.settled.has(id)));

  return { ids, isShown: now.isShown, round: now.round };
};

export interface Away {
  ids:     ReadonlySet<string>;
  isShown: boolean;
  round:   number;
}
