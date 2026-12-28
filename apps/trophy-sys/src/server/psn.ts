import type { TitleThinTrophy, UserThinTrophy } from 'psn-api';
import {
  getTitleTrophies,
  getTitleTrophyGroups,
  getUserTitles,
  getUserTrophiesEarnedForTitle,
  getUserTrophyProfileSummary,
} from 'psn-api';

import type {
  Game,
  GameDetail,
  Profile,
  Trophy,
  TrophyCounts,
  TrophyGrade,
  TrophyGroup,
  TrophyProgress,
} from '../shared/types.ts';
import { numberOr, psnCall } from './auth.ts';
import { cached } from './cache.ts';
import { errorLog } from './error-log.ts';
import {
  nameKey,
  nameKeyLoose,
  type PlayIndex,
  playtimeFetch,
  playtimeMatch,
} from './playtime.ts';
import { purchasedFetch, type PurchasedTitle } from './purchased.ts';
import {
  isAutoWriteSafe,
  libraryLoad,
  librarySave,
  type StoredLibrary,
} from './state.ts';

/**
 * PSN sends these for PS5 titles that count towards a target, but psn-api's
 * thin trophy types drop them — `trophyProgressTargetValue` is absent from
 * TitleThinTrophy, and the earned side declares no progress fields at all.
 * Verified live against NPWR23485_00 (Sifu).
 */
interface ProgressFields {
  progress?:                  string;
  progressRate?:              number;
  trophyProgressTargetValue?: string;
}

export const profileFetch = async (): Promise<Profile> => {
  const summary = await psnCall('profile', 'earnedTrophies', (auth) =>
    getUserTrophyProfileSummary(auth, 'me'),
  );
  const { bronze, silver, gold, platinum } = summary.earnedTrophies;

  return {
    accountId:     summary.accountId,
    earned:        { bronze, gold, platinum, silver },
    level:         numberOr(summary.trophyLevel, 0),
    levelProgress: summary.progress,
    tier:          summary.tier,
    total:         bronze + silver + gold + platinum,
  };
};

const NO_TROPHIES: TrophyCounts = {
  bronze:   0,
  gold:     0,
  platinum: 0,
  silver:   0,
};

/**
 * The owned-but-never-launched titles, as `Game`s, and in `rowIds` the row each
 * other owned title is shown as: a link by its title id outlives the first launch.
 *
 * Deduplicated against the trophy list by name, because nothing bridges the two
 * ids: the trophy list is keyed by `npCommunicationId` and the owned list by
 * `titleId`. That is the same lossy join `playtime.ts` documents, and it reuses
 * that file's two measured passes rather than growing a second matcher.
 *
 * 📌 The join is deliberately on the **bare** name here, not the
 * platform-qualified one playtime uses. The two failure modes are not
 * symmetric: a false match drops one row from a list that is already longer
 * than it was, while a missed match prints a title the user can plainly see
 * twice. A cross-gen title owned on PS5 and with trophies only on PS4 is one
 * game either way, so the bare name is also the more truthful key.
 */
export const unplayedBuild = (
  purchased: PurchasedTitle[],
  withTrophies: Game[],
  played: PlayIndex,
): { rowIds: Map<string, string>; unplayed: Game[] } => {
  /** The row that stands for a name. */
  const seen = new Map<string, string>();

  for (const { id, name } of withTrophies)
    for (const key of [ nameKey(name), nameKeyLoose(name) ])
      if (!seen.has(key)) seen.set(key, id);

  const rowIds = new Map<string, string>();
  const unplayed: Game[] = [];

  for (const title of purchased) {
    const keys = [ nameKey(title.name), nameKeyLoose(title.name) ];
    // Also guards the owned list against itself: one game is commonly two
    // entitlements (a base game and its upgrade).
    const rowId = keys.map((key) => seen.get(key)).find(Boolean);
    if (rowId) {
      rowIds.set(title.titleId, rowId);
      continue;
    }

    for (const key of keys) seen.set(key, title.titleId);

    const play = playtimeMatch(played, title.name, title.platform);

    unplayed.push({
      defined:      { ...NO_TROPHIES },
      earned:       { ...NO_TROPHIES },
      iconUrl:      title.iconUrl,
      id:           title.titleId,
      // There is no such moment for a title with no trophy record. Empty rather
      // than a fake date: `dateFormat` prints it as the same `—` the playtime
      // column already uses, and `Date.parse('')` is NaN, so the stats archive's
      // freshness check reads it as "never newer" instead of "just changed".
      lastPlayedAt: '',
      name:         title.name,
      platform:     title.platform,
      playSeconds:  play?.seconds ?? null,
      playedAt:     play?.playedAt ?? null,
      productId:    title.productId,
      progress:     0,
      source:       'psn-purchased',
    });
  }

  return { rowIds, unplayed };
};

/**
 * PSN's page size for this endpoint, and the whole library rather than a slice.
 * 800, not 100: the old default silently truncated a 109-title library, with
 * nothing in the response saying so.
 */
export const LIBRARY_SIZE = 800;

/**
 * `isWhole` is false when any part came short: the trophy list against PSN's own
 * count of it, the owned games, the hours.
 */
const libraryRead = async () => {
  let isPlaytimeRead = true;
  const [{ totalItemCount, trophyTitles }, played, purchased ] =
    await Promise.all([
      psnCall('trophy list', 'trophyTitles', (auth) =>
        getUserTitles(auth, 'me', { limit: LIBRARY_SIZE }),
      ),
      // One column of the list, so its failure costs that column and no more.
      playtimeFetch().catch((cause: unknown): PlayIndex => {
        errorLog('playtime unavailable', cause);
        isPlaytimeRead = false;

        return { byName: new Map(), byNamePlatform: new Map() };
      }),
      // Degrades to the trophy library alone rather than taking down a route that
      // works today. Loud on the way down — a silent empty here would look exactly
      // like owning nothing extra, which is the bug this whole path exists to fix.
      purchasedFetch().catch((cause: unknown) => {
        errorLog('purchased library unavailable', cause);

        return { isWhole: false, titles: [] };
      }),
    ]);

  const withTrophies = trophyTitles.map((title): Game => {
    const play = playtimeMatch(
      played,
      title.trophyTitleName,
      title.trophyTitlePlatform,
    );

    return {
      defined:      { ...title.definedTrophies },
      earned:       { ...title.earnedTrophies },
      iconUrl:      title.trophyTitleIconUrl,
      id:           title.npCommunicationId,
      lastPlayedAt: title.lastUpdatedDateTime,
      name:         title.trophyTitleName,
      platform:     title.trophyTitlePlatform,
      playSeconds:  play?.seconds ?? null,
      playedAt:     play?.playedAt ?? null,
      progress:     title.progress,
      source:       'psn',
    };
  });

  // Played titles first, newest first: `newsFetch` takes the first 15 and means
  // the 15 most recent ones.
  const { rowIds, unplayed } = unplayedBuild(
    purchased.titles,
    withTrophies,
    played,
  );
  const games = [ ...withTrophies, ...unplayed ];

  const isListWhole =
    trophyTitles.length > 0 && trophyTitles.length === totalItemCount;
  // Said out loud: while it lasts, no fresh copy reaches the store.
  if (!isListWhole)
    errorLog(
      'trophy list not whole',
      `${ trophyTitles.length } of ${ totalItemCount } titles sent`,
    );

  const hasEveryGame = isListWhole && purchased.isWhole;

  return {
    games,
    hasEveryGame,
    isPlaytimeRead,
    isWhole: hasEveryGame && isPlaytimeRead,
    rowIds,
  };
};

export interface Library extends StoredLibrary {
  /** PSN gave both lists whole just now, so an id in neither is no game of his. */
  hasEveryGame:   boolean;
  /** The hours came with it: without them, no hours say nothing of a game. */
  isPlaytimeRead: boolean;
  /** PSN did not answer: this is the last whole list it gave, from `readAt`. */
  isStale:        boolean;
  /** Of an owned title with no row of its own: the row it is shown as. */
  rowIds:         ReadonlyMap<string, string>;
}

/**
 * Keeps a whole library for the minutes PSN gives none. One is read a minute
 * and it rarely differs, so the copy is written again only for a change, or
 * once an hour to keep its date near the truth.
 */
const libraryKeep = async (library: StoredLibrary) => {
  const last = await libraryLoad();
  const isKept =
    last !== null &&
    Date.now() - Date.parse(last.readAt) < COPY_MAX_MS &&
    JSON.stringify(last.games) === JSON.stringify(library.games);

  if (!isKept) await librarySave(library);
};

const COPY_MAX_MS = 3_600_000;

/**
 * The one way to the library, shared by every route. A whole read is kept in
 * the store, so a bad minute at PSN serves the last list instead of an error,
 * on a cold start too. A partial read is served as it is and never kept: it
 * would replace the hours or the owned half with nothing.
 */
export const libraryFetch = (): Promise<Library> =>
  cached('library', async () => {
    const readAt = new Date().toISOString();

    try {
      const { isWhole, ...library } = await libraryRead();
      if (isWhole && isAutoWriteSafe)
        await libraryKeep({ games: library.games, readAt }).catch(
          (cause: unknown) => errorLog('library not stored', cause),
        );

      return { ...library, isStale: false, readAt };
    } catch (cause) {
      errorLog('library unavailable', cause);
      // A store that fails here too must not put its error in place of PSN's.
      const last = await libraryLoad().catch((unread: unknown) => {
        errorLog('last library not read', unread);

        return null;
      });
      if (!last) throw cause;

      return {
        ...last,
        hasEveryGame:   false,
        // Only a whole read is stored.
        isPlaytimeRead: true,
        isStale:        true,
        rowIds:         new Map(),
      };
    }
  });

/** Only of a library read whole: of a partial one, a missing id proves nothing. */
export class GameUnknownError extends Error {}

export const gameDetailFetch = async (gameId: string): Promise<GameDetail> => {
  const { games, hasEveryGame, isPlaytimeRead, rowIds } = await libraryFetch();
  const rowId = rowIds.get(gameId) ?? gameId;
  const game = games.find((candidate) => candidate.id === rowId);
  if (!game) {
    const Unknown = hasEveryGame ? GameUnknownError : Error;
    throw new Unknown(`unknown game ${ gameId }`);
  }

  // Its id is a `titleId`, and every trophy endpoint below takes an
  // `npCommunicationId` — asking would answer 404 for a title that is fine.
  // There is genuinely nothing to show, so the empty set is the honest answer.
  if (game.source === 'psn-purchased')
    return {
      ...game,
      groups:   [],
      trophies: [],
      ...(isPlaytimeRead ? {} : { isPlaytimeMissing: true }),
    };

  const [ set, groups ] = await Promise.all([
    trophiesFetch(game),
    groupsFetch(game),
  ]);

  return {
    ...game,
    groups:   groupsBuild(groups, set.trophies),
    trophies: set.trophies,
  };
};

const serviceName = (game: Game) =>
  game.platform.includes('PS5') ? 'trophy2' : 'trophy';

const groupsFetch = async (game: Game) =>
  (
    await psnCall('trophy groups', 'trophyGroups', (auth) =>
      getTitleTrophyGroups(auth, game.id, {
        npServiceName: serviceName(game),
      }),
    )
  ).trophyGroups;

const countsBuild = (trophies: Trophy[]): TrophyCounts => ({
  bronze:   trophies.filter((trophy) => trophy.grade === 'bronze').length,
  gold:     trophies.filter((trophy) => trophy.grade === 'gold').length,
  platinum: trophies.filter((trophy) => trophy.grade === 'platinum').length,
  silver:   trophies.filter((trophy) => trophy.grade === 'silver').length,
});

/**
 * Earned counts are derived from the trophies already fetched rather than from
 * getUserTrophyGroupEarningsForTitle — same numbers, one fewer PSN round-trip.
 */
const groupsBuild = (
  groups: { trophyGroupId: string; trophyGroupName?: string }[],
  trophies: Trophy[],
): TrophyGroup[] =>
  groups.map((group) => {
    const mine = trophies.filter(
      (trophy) => trophy.group === group.trophyGroupId,
    );
    const earned = mine.filter((trophy) => trophy.earned);

    return {
      defined:  countsBuild(mine),
      earned:   countsBuild(earned),
      id:       group.trophyGroupId,
      name:     group.trophyGroupName ?? group.trophyGroupId,
      progress: mine.length
        ? Math.round((earned.length / mine.length) * 100)
        : 0,
    };
  });

const progressBuild = (
  definition: TitleThinTrophy & ProgressFields,
  earned: boolean,
  earning: (ProgressFields & UserThinTrophy) | undefined,
): TrophyProgress | null => {
  const total = Number(definition.trophyProgressTargetValue);
  if (!total) return null;

  // PSN stops reporting progress once the trophy pops.
  if (earned) return { current: total, rate: 100, target: total };

  return {
    current: numberOr(earning?.progress, 0),
    rate:    earning?.progressRate ?? 0,
    target:  total,
  };
};

export interface TrophySet {
  trophies: Trophy[];
  /** Bumped by the developer when a title gains or changes trophies. */
  version:  string;
}

export const trophiesFetch = async (game: Game): Promise<TrophySet> => {
  // No trophy record exists, so both calls below would spend a PSN round-trip
  // to 404. The fan-outs in `news.ts` and `stats.ts` walk the whole library, so
  // this guard is what keeps the owned titles free rather than ~2 calls each.
  if (game.source === 'psn-purchased') return { trophies: [], version: '' };

  const npServiceName = serviceName(game);

  const [ definitions, earnings ] = await Promise.all([
    psnCall('trophy set', 'trophies', (auth) =>
      getTitleTrophies(auth, game.id, 'all', { npServiceName }),
    ),
    psnCall('earned trophies', 'trophies', (auth) =>
      getUserTrophiesEarnedForTitle(auth, 'me', game.id, 'all', {
        npServiceName,
      }),
    ),
  ]);

  const earnedById = new Map(
    earnings.trophies.map((trophy) => [ trophy.trophyId, trophy ]),
  );

  const trophies = definitions.trophies.map((definition) => {
    const earning = earnedById.get(definition.trophyId);
    const earned = earning?.earned ?? false;

    return {
      detail:   definition.trophyDetail ?? '',
      earned,
      earnedAt: earning?.earnedDateTime ?? null,
      grade:    definition.trophyType as TrophyGrade,
      group:    definition.trophyGroupId ?? 'default',
      hidden:   definition.trophyHidden,
      iconUrl:  definition.trophyIconUrl ?? '',
      id:       definition.trophyId,
      name:     definition.trophyName ?? '(hidden)',
      progress: progressBuild(definition, earned, earning),
      rarity:   numberOr(earning?.trophyEarnedRate, 0),
    };
  });

  return { trophies, version: definitions.trophySetVersion };
};
