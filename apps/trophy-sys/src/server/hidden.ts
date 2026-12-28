import type { Game } from '../shared/types.ts';
import { isNonGame } from '../shared/types.ts';
import { hiddenLoad, shownLoad } from './state.ts';

/**
 * The ids hidden right now, for every reader: the library, the archive, the news.
 *
 * Both stores hold only *deviations* from the auto-hide rule — `hidden` the ids
 * it would show, `shown` the ids it would hide — so a soundtrack bought tomorrow
 * is hidden with nothing written for it, and a title unhidden today stays
 * unhidden through every later sync.
 *
 * The rule needs a name, so it speaks only of `games`; of any other id the
 * stored list alone decides. Read every time, never memoised: a flip shows on
 * the next read, on every instance.
 */
export const hiddenIds = async (
  games: Game[],
): Promise<ReadonlySet<string>> => {
  const [ stored, shown ] = await Promise.all([ hiddenLoad(), shownLoad() ]);
  const ids = new Set(stored);
  const shownIds = new Set(shown);

  for (const game of games)
    if (isNonGame(game.name, game.productId)) {
      if (shownIds.has(game.id)) ids.delete(game.id);
      else ids.add(game.id);
    }

  return ids;
};
