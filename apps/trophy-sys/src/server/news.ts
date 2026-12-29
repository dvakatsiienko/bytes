import type { Game, GameDrift, GameTrophy, NewsFeed } from '../shared/types.ts';
import { hiddenIds } from './hidden.ts';
import { libraryFetch, trophiesFetch } from './psn.ts';
import { stateLoad, stateSave } from './state.ts';

const SCAN_LIMIT = 15;

/** The feed whole, and the library it was read from: `newsVisible` needs the names. */
interface NewsScan {
  feed:  NewsFeed;
  games: Game[];
}

export const newsFetch = async (options: { commit: boolean }) =>
  newsVisible(await newsScan(options));

/**
 * The feed minus the hidden titles. Only the answer: the scan and the baseline
 * stay whole, or an unhidden game would come back with all its trophies as news.
 */
export const newsVisible = async ({
  feed,
  games,
}: NewsScan): Promise<NewsFeed> => {
  const hidden = await hiddenIds(games);

  return {
    ...feed,
    drifted:  feed.drifted.filter((entry) => !hidden.has(entry.gameId)),
    trophies: feed.trophies.filter((trophy) => !hidden.has(trophy.gameId)),
  };
};

export const newsScan = async ({
  commit,
}: {
  commit: boolean;
}): Promise<NewsScan> => {
  const state = await stateLoad();
  const isBaseline = Object.keys(state).length === 0;
  const { games } = await libraryFetch();
  const fresh: GameTrophy[] = [];
  const drifted: GameDrift[] = [];

  for (const game of games.slice(0, SCAN_LIMIT)) {
    // Sequential on purpose: PSN rate-limits, and each title costs two calls.
    const { trophies, version } = await trophiesFetch(game);
    const earned = trophies.filter((trophy) => trophy.earned);
    const previous = state[ game.id ];
    const seen = new Set(previous?.trophies ?? []);

    if (!isBaseline) {
      for (const trophy of earned.filter(
        (candidate) => !seen.has(candidate.id),
      )) {
        fresh.push({
          ...trophy,
          gameIconUrl: game.iconUrl,
          gameId:      game.id,
          gameName:    game.name,
        });
      }

      // An empty stored version means the entry predates version tracking.
      // Flagging those would report drift for every game at once, exactly once.
      if (previous?.version && previous.version !== version) {
        drifted.push({
          added:       trophies.length - previous.defined,
          gameIconUrl: game.iconUrl,
          gameId:      game.id,
          gameName:    game.name,
        });
      }
    }

    state[ game.id ] = {
      defined:  trophies.length,
      trophies: earned.map((trophy) => trophy.id),
      version,
    };
  }

  if (commit) await stateSave(state);

  fresh.sort((a, b) => (b.earnedAt ?? '').localeCompare(a.earnedAt ?? ''));

  return { feed: { drifted, isBaseline, trophies: fresh }, games };
};
