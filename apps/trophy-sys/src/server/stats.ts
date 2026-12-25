import type {
  ArchivedTrophy,
  Game,
  RemainingTrophy,
  TrophyArchive,
} from '../shared/types.ts';
import { cached } from './cache.ts';
import { errorLog, messageOf } from './error-log.ts';
import type { TrophySet } from './psn.ts';
import { libraryFetch, trophiesFetch } from './psn.ts';
import type { StoredArchive } from './state.ts';
import { hiddenLoad, isAutoWriteSafe, statsLoad, statsSave } from './state.ts';

/** PSN is rate-limited, so this many titles are read at once and no more. */
const LANES = 5;

/**
 * Reads `items` through a worker pool, LANES wide.
 *
 * A worker pool, not chunks: chunking stalls on the slowest title in each batch
 * of five, this keeps all five lanes busy until the list runs out. Both the
 * full scan and the refresh run through it, so neither can open ~216 PSN calls
 * at once by growing past what the other was sized for.
 */
const pooled = async <T>(items: T[], work: (item: T) => Promise<void>) => {
  let cursor = 0;

  const lane = async () => {
    while (cursor < items.length) {
      const item = items[ cursor ];
      cursor += 1;
      if (item === undefined) return;

      await work(item);
    }
  };

  await Promise.all(Array.from({ length: LANES }, lane));
};

/**
 * Bumped whenever the stored shape changes in a way that makes an old archive
 * actively wrong. Purely additive optional fields do not qualify — `detail` and
 * `iconUrl` arrived without a bump, because an archive lacking them still draws
 * every chart and the log simply shows no icon until the next scan. Blanking
 * the route would have been the more disruptive answer, not the safer one.
 */
const ARCHIVE_VERSION = 2;

const EMPTY: StoredArchive = {
  failed:    [],
  games:     0,
  remaining: [],
  syncedAt:  null,
  trophies:  [],
  version:   ARCHIVE_VERSION,
};

const earnedCount = (game: Game) =>
  game.earned.bronze +
  game.earned.silver +
  game.earned.gold +
  game.earned.platinum;

/**
 * One title's contribution to the archive. Earned trophies always; unearned
 * ones only while the title is still under way, because the charts that read
 * them ask what is left to do and a finished title has nothing left.
 */
const rowsBuild = (game: Game, set: TrophySet) => {
  const trophies: ArchivedTrophy[] = [];
  const remaining: RemainingTrophy[] = [];

  for (const trophy of set.trophies) {
    if (trophy.earned && trophy.earnedAt) {
      trophies.push({
        at:      trophy.earnedAt,
        detail:  trophy.detail,
        gameId:  game.id,
        grade:   trophy.grade,
        iconUrl: trophy.iconUrl,
        name:    trophy.name,
        rarity:  trophy.rarity,
      });
      continue;
    }

    if (trophy.earned || game.progress === 100) continue;

    remaining.push({
      counter: trophy.progress
        ? { current: trophy.progress.current, target: trophy.progress.target }
        : null,
      gameId: game.id,
      grade:  trophy.grade,
      name:   trophy.name,
      rarity: trophy.rarity,
    });
  }

  return { remaining, trophies };
};

type TrophyRows = ReturnType<typeof rowsBuild>;

/**
 * How the payload in hand was produced — `none` served as stored, `inline`
 * refreshed before answering, `background` answered stale with the refresh
 * still running, `failed` when PSN or the store refused some of it: what did
 * arrive is in the payload, and the log says what did not.
 *
 * 📌 It exists to settle one question a deploy cannot be reasoned into: whether
 * this platform hands the function a request context, and therefore whether the
 * background path ever engages. `/api/stats` prints it as `x-archive-refresh`,
 * so one curl answers it. It describes the payload, not the HTTP request — a
 * 60s cache hit reports how the body it is serving was built.
 */
type ArchiveRefresh = 'none' | 'inline' | 'background' | 'failed';

interface ArchiveRead {
  archive: StoredArchive;
  refresh: ArchiveRefresh;
}

/**
 * The archive minus the titles the owner hid, applied on the way out and never
 * on the way in.
 *
 * Hidden is a display decision, so the stored archive stays whole: hiding is
 * then one write to its own key and the next read is already correct, where
 * baking the set into the archive would make every unhide cost a full rescan of
 * a title whose rows we still hold.
 *
 * All four fields move together. Dropping the rows while leaving `games` alone
 * is the worse failure of the two, because the charts and the KPI strip would
 * disagree and the page would look repaired.
 */
const archiveVisible = (
  { stamps: _stamps, ...archive }: StoredArchive,
  hidden: Set<string>,
): TrophyArchive => {
  if (hidden.size === 0) return archive;

  const trophies: ArchivedTrophy[] = [];
  // Counted from the rows rather than from the hidden set: an id the owner hid
  // that this archive never held must not subtract from the total.
  const dropped = new Set<string>();

  for (const row of archive.trophies) {
    if (hidden.has(row.gameId)) dropped.add(row.gameId);
    else trophies.push(row);
  }

  return {
    ...archive,
    // `${id}: ${reason}` — a failed title was never counted in `games`, so this
    // only keeps the error list from naming something the page cannot show.
    failed: archive.failed.filter(
      (entry) => !hidden.has(entry.slice(0, entry.indexOf(':'))),
    ),
    games:     archive.games - dropped.size,
    remaining: archive.remaining.filter((row) => !hidden.has(row.gameId)),
    trophies,
  };
};

/**
 * What every read of the archive gets: what is stored, brought up to date
 * cheaply.
 *
 * This used to be strictly read-only, and the archive then sat still until
 * somebody pressed sync — a trophy earned an hour ago reached /library in
 * seconds and was missing from /log for days. The delta closes that gap
 * without paying for the full fan-out.
 */
export const statsFetch = async () => {
  // Only the archive is memoised. The hidden list is read every time, so a flip
  // shows on the next read.
  const [ read, hidden ] = await Promise.all([
    cached('stats', archiveRead),
    hiddenLoad(),
  ]);

  return { ...read, archive: archiveVisible(read.archive, new Set(hidden)) };
};

const archiveRead = async (): Promise<ArchiveRead> => {
  const stored = await statsLoad();
  const archive = stored?.version === ARCHIVE_VERSION ? stored : EMPTY;

  // No refresh while a full scan is mid-flight: that scan is about to replace
  // every row, and its answer has to be the one kept.
  //
  // A read serves the archive even when PSN does not answer. Failing the whole
  // route because the cheap refresh could not run would make /log worse than it
  // was before the refresh existed.
  if (scanInFlight) return { archive, refresh: 'none' };

  return deltaSync(archive).catch((cause: unknown): ArchiveRead => {
    errorLog('archive not refreshed', cause);

    return { archive, refresh: 'failed' };
  });
};

/**
 * The cheap refresh, and the reason the sync button is no longer the only way
 * the log moves.
 *
 * The question is "which titles changed since their trophies were last read",
 * and PSN answers it outright: `lastPlayedAt` is its `lastUpdatedDateTime`, the
 * moment a title's trophy data last moved. The library list carrying it is one
 * call and already cached, so the whole comparison is free and only the titles
 * that actually moved are re-read, at two PSN calls each, rather than all 79.
 */
const deltaRun = async (archive: StoredArchive): Promise<ArchiveRead> => {
  const library = await libraryFetch();
  const checked = { ...archive, checkedAt: library.readAt };

  // The last list PSN gave, not today's: it can say nothing new, and the titles
  // it would send us to are behind the same outage.
  if (library.isStale) return { archive: checked, refresh: 'failed' };

  const played = library.games.filter((game) => earnedCount(game) > 0);

  /**
   * An archive that is missing, empty, or version-mismatched arrives here as
   * EMPTY — no stamp and no rows — so every played title reads as drifted and
   * this same path performs the full rebuild. That is the whole reason there is
   * no button any more: the rebuild is not a separate operation, it is the
   * refresh with nothing to compare against.
   */
  const { stamps } = archive;
  const drifted = stamps
    ? played.filter((game) => stamps[ game.id ] !== game.lastPlayedAt)
    : unstampedDrift(archive, played);

  if (drifted.length === 0) return { archive: checked, refresh: 'none' };

  /**
   * A handful of titles is worth waiting for; a rebuild is not. Past the
   * threshold the stored archive is served straight away and the refetch
   * finishes after the response, so the next read is whole.
   *
   * ⚠️ Only when the platform will actually keep this instance alive — see
   * `backgroundKeep`. A fan-out fired into a void that never runs it is killed
   * mid-flight, leaving the archive unwritten and every later read starting it
   * over, so with no hook available the work is awaited instead.
   */
  const keep = drifted.length > INLINE_MAX ? backgroundKeep() : null;

  if (keep) {
    keep(deltaApply(archive, played, drifted));

    return { archive, refresh: 'background' };
  }

  const { archive: merged, hasFailed } = await deltaApply(
    archive,
    played,
    drifted,
  );

  return {
    archive: { ...merged, checkedAt: library.readAt },
    refresh: hasFailed ? 'failed' : 'inline',
  };
};

/**
 * The comparison for an archive written before stamps: one date for all titles,
 * and a row count for the title a scan failed on, whose date looks settled.
 * The first refresh that writes anything gives every title its stamp.
 *
 * ⚠️ `Date.parse`, never a string compare: PSN sends whole seconds
 * (`2026-09-04T21:24:30Z`) and `syncedAt` carries milliseconds, so within the
 * same second the shorter string sorts *after* the longer one.
 */
const unstampedDrift = (archive: StoredArchive, played: Game[]) => {
  const writtenAt = archive.syncedAt ? Date.parse(archive.syncedAt) : 0;
  const storedRows = new Map<string, number>();

  for (const trophy of archive.trophies)
    storedRows.set(trophy.gameId, (storedRows.get(trophy.gameId) ?? 0) + 1);

  return played.filter(
    (game) =>
      Date.parse(game.lastPlayedAt) > writtenAt ||
      earnedCount(game) !== (storedRows.get(game.id) ?? 0),
  );
};

/** Every title but the ones still owed a read, stamped as the library has it. */
const stampsBuild = (played: Game[], owed: ReadonlySet<string>) =>
  Object.fromEntries(
    played
      .filter((game) => !owed.has(game.id))
      .map((game) => [ game.id, game.lastPlayedAt ]),
  );

/**
 * Re-reads the given titles and merges them into the archive. It never throws:
 * whatever arrived is served, and `hasFailed` says something did not land.
 */
const deltaApply = async (
  archive: StoredArchive,
  played: Game[],
  drifted: Game[],
): Promise<{ archive: StoredArchive; hasFailed: boolean }> => {
  const refreshed: { game: Game; rows: TrophyRows }[] = [];
  // Until a title proves it was read whole. It keeps the rows it has, gets no
  // stamp, and is the only one the next read asks for again.
  const owed = new Set(drifted.map((game) => game.id));
  const misses: string[] = [];

  await pooled(drifted, async (game) => {
    try {
      const set = await trophiesFetch(game);
      refreshed.push({ game, rows: rowsBuild(game, set) });

      // Fewer than the library counts means PSN's two endpoints disagree, and
      // the rest is still on its way.
      const earned = set.trophies.filter((trophy) => trophy.earned).length;
      if (earned >= earnedCount(game)) owed.delete(game.id);
      else misses.push(`${ game.id }: ${ earned } of ${ earnedCount(game) } sent`);
    } catch (cause) {
      misses.push(`${ game.id }: ${ messageOf(cause) }`);
    }
  });

  // One line however many: on a bad day all of them fail for the same reason.
  if (misses.length)
    console.error(
      `archive: ${ misses.length } of ${ drifted.length } titles not read whole, first ${ misses[ 0 ] }`,
    );

  // The shrink guard: a title only gives up its stored rows to rows that
  // actually arrived. PSN answering with an empty set for a title its own
  // library says has earned trophies is a contradiction, not an erasure.
  const replace = refreshed.filter((entry) => entry.rows.trophies.length > 0);

  if (owed.size === drifted.length && replace.length === 0)
    return { archive, hasFailed: true };

  const replaced = new Set(replace.map((entry) => entry.game.id));
  const trophies = archive.trophies.filter((row) => !replaced.has(row.gameId));
  const remaining = archive.remaining.filter(
    (row) => !replaced.has(row.gameId),
  );

  for (const entry of replace) {
    trophies.push(...entry.rows.trophies);
    remaining.push(...entry.rows.remaining);
  }

  trophies.sort((a, b) => a.at.localeCompare(b.at));

  const merged: StoredArchive = {
    ...archive,
    games:    new Set(trophies.map((row) => row.gameId)).size,
    remaining,
    stamps:   stampsBuild(played, owed),
    syncedAt: new Date().toISOString(),
    trophies,
  };

  // Served either way — a local run still gets fresh data, it just refetches it
  // each time the 60s cache lapses rather than persisting to someone else's
  // store. A refused save costs the same and no more.
  let isSaved = true;
  if (isAutoWriteSafe)
    await statsSave(merged).catch((cause: unknown) => {
      errorLog('archive not stored', cause);
      isSaved = false;
    });

  return { archive: merged, hasFailed: owed.size > 0 || !isSaved };
};

/** How many titles one request will wait for before answering stale instead. */
const INLINE_MAX = 5;

/**
 * The platform's "keep this instance alive past the response" hook, or null
 * when there is nobody to ask — a local run, the CLI, a test.
 *
 * ⚠️ Read straight off the request context rather than through
 * `@vercel/functions`. Two reasons, both measured. Its `waitUntil` is
 * `getContext().waitUntil?.(promise)` — these same three lines — and that
 * optional call is the hazard: with no context it returns `undefined` and
 * registers nothing, so abandoned work is indistinguishable from scheduled
 * work. Importing it also took the function bundle from 180kb to 359kb for
 * those three lines, because the package re-exports its whole surface through
 * getters that defeat tree-shaking. Returning null makes the absence something
 * the caller has to decide about.
 */
const REQUEST_CONTEXT = Symbol.for('@vercel/request-context');

type BackgroundKeep = (task: Promise<unknown>) => void;

const backgroundKeep = (): BackgroundKeep | null => {
  const host = globalThis as Record<
    symbol,
    { get?: () => unknown } | undefined
  >;
  const context = host[ REQUEST_CONTEXT ]?.get?.() as
    | { waitUntil?: BackgroundKeep }
    | undefined;

  return typeof context?.waitUntil === 'function' ? context.waitUntil : null;
};

/**
 * One delta at a time, for the same reason the scan has one. `cached` joins two
 * reads of the same minute, but a rebuild can outlast its minute, and a second
 * one beside it would let the loser's archive overwrite the winner's.
 */
let deltaInFlight: Promise<ArchiveRead> | null = null;

const deltaSync = (archive: StoredArchive): Promise<ArchiveRead> => {
  deltaInFlight ??= deltaRun(archive).finally(() => {
    deltaInFlight = null;
  });

  return deltaInFlight;
};

/**
 * The full fan-out. Titles with nothing earned are skipped outright: they cost
 * two PSN calls each and contribute no rows. A title that throws is recorded
 * rather than aborting the run, because a partial archive still draws every
 * chart.
 */
const scanRun = async (): Promise<StoredArchive> => {
  const library = await libraryFetch();
  const games = library.games.filter((game) => earnedCount(game) > 0);

  const trophies: ArchivedTrophy[] = [];
  const remaining: RemainingTrophy[] = [];
  const failed: string[] = [];
  const failedIds = new Set<string>();

  await pooled(games, async (game) => {
    try {
      const rows = rowsBuild(game, await trophiesFetch(game));
      trophies.push(...rows.trophies);
      remaining.push(...rows.remaining);
    } catch (error) {
      // The reason travels with the id: a run that lost 14 titles used to
      // report 14 ids and nothing about why, so diagnosing meant re-running
      // the whole fan-out.
      failed.push(`${ game.id }: ${ messageOf(error) }`);
      failedIds.add(game.id);
    }
  });

  // Overwriting a good archive with nothing is the one unrecoverable outcome
  // here, so a run that read no trophies at all fails instead of saving.
  if (games.length && trophies.length === 0)
    throw new Error(
      `read no trophies from ${ games.length } titles — the archive is left alone`,
    );

  // Only a game read just now gives up its stored rows. One Sony did not answer
  // for keeps them, and so does one it no longer lists: he still earned those.
  const readIds = new Set(
    games.filter((game) => !failedIds.has(game.id)).map((game) => game.id),
  );
  const last = await statsLoad();
  if (last?.version === ARCHIVE_VERSION) {
    trophies.push(...last.trophies.filter((row) => !readIds.has(row.gameId)));
    remaining.push(...last.remaining.filter((row) => !readIds.has(row.gameId)));
  }

  trophies.sort((a, b) => a.at.localeCompare(b.at));

  const archive: StoredArchive = {
    failed,
    games:    new Set(trophies.map((row) => row.gameId)).size,
    remaining,
    stamps:   stampsBuild(games, failedIds),
    syncedAt: new Date().toISOString(),
    trophies,
    version:  ARCHIVE_VERSION,
  };

  await statsSave(archive);

  return archive;
};

/**
 * One scan at a time per instance. The rescan button disables itself while a
 * sync runs, but a second tab does not know that — and two overlapping runs
 * would spend the whole fan-out twice and let the loser's archive win.
 *
 * 📌 In-process only. Two serverless instances can still overlap; that needs a
 * lock in the shared store, which is worth it only once something other than a
 * human button can start a scan.
 */
let scanInFlight: Promise<StoredArchive> | null = null;

export const statsSync = async (): Promise<TrophyArchive> => {
  scanInFlight ??= scanRun().finally(() => {
    scanInFlight = null;
  });

  // The scan saves the whole archive and answers the visible view of it, so the
  // rescan button and the next `/api/stats` read cannot report different totals.
  const [ archive, hidden ] = await Promise.all([ scanInFlight, hiddenLoad() ]);

  return archiveVisible(archive, new Set(hidden));
};
