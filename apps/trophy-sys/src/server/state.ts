import { readFileSync, writeFileSync } from 'node:fs';
import { Redis } from '@upstash/redis';

import type {
  Game,
  GrantStatus,
  NpssoStatus,
  Settings,
  TrophyArchive,
} from '../shared/types.ts';
import { SETTINGS_DEFAULT } from '../shared/types.ts';

const STATE_FILE = new URL('../../.trophy-state.json', import.meta.url);
const STATE_KEY = 'trophy-sys:baseline';

const STATS_FILE = new URL('../../.trophy-stats.json', import.meta.url);
const STATS_KEY = 'trophy-sys:stats';

const LIBRARY_FILE = new URL('../../.trophy-library.json', import.meta.url);
const LIBRARY_KEY = 'trophy-sys:library';

const HIDDEN_FILE = new URL('../../.trophy-hidden.json', import.meta.url);
const HIDDEN_KEY = 'trophy-sys:hidden';

const SHOWN_FILE = new URL('../../.trophy-shown.json', import.meta.url);
const SHOWN_KEY = 'trophy-sys:shown';

const NPSSO_FILE = new URL('../../.trophy-npsso.json', import.meta.url);
const NPSSO_KEY = 'trophy-sys:npsso';

const NPSSO_DEATHS_FILE = new URL(
  '../../.trophy-npsso-deaths.json',
  import.meta.url,
);
const NPSSO_DEATHS_KEY = 'trophy-sys:npsso-deaths';

const GRANT_FILE = new URL('../../.trophy-psn-grant.json', import.meta.url);
const GRANT_KEY = 'trophy-sys:psn-grant';

const GRANT_DEATHS_FILE = new URL(
  '../../.trophy-psn-grant-deaths.json',
  import.meta.url,
);
const GRANT_DEATHS_KEY = 'trophy-sys:psn-grant-deaths';

const SETTINGS_FILE = new URL('../../.trophy-settings.json', import.meta.url);
const SETTINGS_KEY = 'trophy-sys:settings';

const STEAM_NAMES_FILE = new URL('../../.steam-names.json', import.meta.url);
const STEAM_NAMES_KEY = 'trophy-sys:steam-names';

export interface GameBaseline {
  defined:  number;
  trophies: number[];
  version:  string;
}

export type TrophyState = Record<string, GameBaseline>;

/**
 * The baseline lives in Upstash when the KV credentials are present, and in a
 * local JSON file otherwise. Serverless filesystems are read-only, so the file
 * alone cannot work in production; the fallback keeps `bun run dev` and the CLI
 * usable with no network store attached.
 */
const redis =
  process.env.KV_REST_API_URL && process.env.KV_REST_API_TOKEN
    ? new Redis({
        token: process.env.KV_REST_API_TOKEN,
        url:   process.env.KV_REST_API_URL,
      })
    : null;

export const stateBackend = redis ? 'kv' : 'file';

/**
 * The file backend cannot write on a serverless host. Callers check this before
 * starting work, so a misconfigured deploy fails immediately instead of running
 * the whole PSN scan and then dying on EROFS.
 */
export const isStateWritable = stateBackend === 'kv' || !process.env.VERCEL;

/**
 * Whether a write **nobody asked for** may persist.
 *
 * ⚠️ `/api/stats` refreshes the archive as a side effect of being read, and a
 * dev machine loads `.env.local`, whose KV credentials point at the *shared
 * production* store. Without this guard, opening the page on localhost rewrites
 * production — measured 2026-09-05, when a local `pnpm dev` moved the live
 * archive from 2122 rows to 2126 with nobody pressing anything.
 *
 * True only when the process and the store belong together: Vercel writing KV,
 * or a local run writing its own file. Explicit writes — the sync button, the
 * snapshot — still go wherever the credentials point, because that is the thing
 * they were asked to do.
 */
export const isAutoWriteSafe = process.env.VERCEL
  ? stateBackend === 'kv'
  : stateBackend === 'file';

/**
 * The baseline used to be a bare array of earned trophy ids per game. Entries
 * in that shape are widened here, with an empty version so the first read after
 * the upgrade reports no drift rather than flagging every game at once.
 */
const stateMigrate = (
  raw: Record<string, GameBaseline | number[]>,
): TrophyState =>
  Object.fromEntries(
    Object.entries(raw).map(([ gameId, entry ]) => [
      gameId,
      Array.isArray(entry)
        ? { defined: 0, trophies: entry, version: '' }
        : entry,
    ]),
  );

/**
 * Absent and unreadable are different answers. A missing file is a legitimate
 * empty — first run, or a fresh checkout. Damaged JSON is not: swallowing it
 * would report an empty baseline, which reads as seed mode, and the next save
 * would overwrite the very data that failed to parse.
 */
const storeRead = async <T>(key: string, file: URL): Promise<T | null> => {
  if (redis) return (await redis.get<T>(key)) ?? null;

  let raw: string;
  try {
    raw = readFileSync(file, 'utf-8');
  } catch {
    return null;
  }

  try {
    return JSON.parse(raw) as T;
  } catch (error) {
    throw new Error(
      `${ file.pathname } holds invalid JSON — refusing to treat a damaged store as empty`,
      { cause: error },
    );
  }
};

const storeWrite = async (key: string, file: URL, value: unknown) => {
  if (redis) {
    await redis.set(key, value);

    return;
  }

  writeFileSync(file, JSON.stringify(value, null, 2));
};

export const stateLoad = async (): Promise<TrophyState> =>
  stateMigrate(
    (await storeRead<Record<string, GameBaseline | number[]>>(
      STATE_KEY,
      STATE_FILE,
    )) ?? {},
  );

export const stateSave = (state: TrophyState) =>
  storeWrite(STATE_KEY, STATE_FILE, state);

/** The archive as stored: what a read serves, plus what the next refresh needs. */
export interface StoredArchive extends TrophyArchive {
  /**
   * PSN's `lastPlayedAt` of each title at the moment its trophies were last read
   * whole. A title whose stamp still matches the library is up to date; one with
   * no stamp is still owed a read. Missing in an archive written before stamps.
   */
  stamps?: Record<string, string>;
}

/**
 * The trophy fan-out's output, written only by an explicit sync. Separate key
 * from the baseline: the baseline answers "what is new", this answers "what has
 * ever been earned, and when", and a snapshot must never disturb the second.
 */
export const statsLoad = () => storeRead<StoredArchive>(STATS_KEY, STATS_FILE);

export const statsSave = (archive: StoredArchive) =>
  storeWrite(STATS_KEY, STATS_FILE, archive);

/** The library as PSN last gave it whole, for the minutes it gives nothing. */
export interface StoredLibrary {
  games:  Game[];
  readAt: string;
}

export const libraryLoad = () =>
  storeRead<StoredLibrary>(LIBRARY_KEY, LIBRARY_FILE);

export const librarySave = (library: StoredLibrary) =>
  storeWrite(LIBRARY_KEY, LIBRARY_FILE, library);

/**
 * The ids the owner has hidden from the public library. Its own key: a
 * snapshot, a stats sync or a baseline write must never disturb it.
 */
export const hiddenLoad = async (): Promise<string[]> =>
  (await storeRead<string[]>(HIDDEN_KEY, HIDDEN_FILE)) ?? [];

export const hiddenSave = (ids: string[]) =>
  storeWrite(HIDDEN_KEY, HIDDEN_FILE, ids);

/**
 * The other half of the hide state: ids the auto-hide rule matches and the
 * owner has overruled. Two lists rather than one materialised set, so a title
 * bought tomorrow inherits the rule without anything being written for it.
 */
export const shownLoad = async (): Promise<string[]> =>
  (await storeRead<string[]>(SHOWN_KEY, SHOWN_FILE)) ?? [];

export const shownSave = (ids: string[]) =>
  storeWrite(SHOWN_KEY, SHOWN_FILE, ids);

/**
 * The live NPSSO and nothing else. Written ONLY by the admin save.
 *
 * A record rather than a bare string so the app can measure how long a token
 * actually lasts. Sony publishes no lifetime; the one figure this repo has is an
 * upper bound of 25 days, from a token set 2026-08-16 and found dead 2026-09-10.
 * Each renewal adds a real sample.
 *
 * ⚠️ Deaths live under their own key on purpose. Both used to share this
 * record, which made every death a read-modify-write racing the admin's own
 * save: a rejection of the old token landing just after a fresh paste wrote
 * back the record it had read and silently restored the dead one. Comparing
 * the token before writing does not help — the record was read before the
 * save, so it still holds the old token and the comparison passes. Two writers,
 * two keys, no lost update.
 */
interface NpssoRecord {
  savedAt: number;
  token:   string;
}

/** One per token that has died, appended only by the death recorder. */
interface NpssoDeath {
  diedAt:  number;
  /** Copied from the record at death, so a lifetime needs no second lookup. */
  savedAt: number;
  token:   string;
}

/** Tolerates both the bare string and the shape that carried deaths inline. */
const npssoRecordLoad = async (): Promise<NpssoRecord | null> => {
  const stored = await storeRead<Partial<NpssoRecord> | string>(
    NPSSO_KEY,
    NPSSO_FILE,
  );
  if (!stored) return null;
  if (typeof stored === 'string') return { savedAt: 0, token: stored };
  if (!stored.token) return null;

  return { savedAt: stored.savedAt ?? 0, token: stored.token };
};

const npssoDeathsLoad = async (): Promise<NpssoDeath[]> =>
  (await storeRead<NpssoDeath[]>(NPSSO_DEATHS_KEY, NPSSO_DEATHS_FILE)) ?? [];

export const npssoLoad = async () => (await npssoRecordLoad())?.token ?? null;

export const npssoSave = async (npsso: string) =>
  storeWrite(NPSSO_KEY, NPSSO_FILE, {
    savedAt: Date.now(),
    token:   npsso,
  } satisfies NpssoRecord);

/**
 * Records that PSN refused a token. Idempotent per token: every failing call
 * reaches this, and only the first one for a given token appends anything.
 */
export const npssoDeathRecord = async (failed: string) => {
  const deaths = await npssoDeathsLoad();
  if (deaths.some((death) => death.token === failed)) return;

  const record = await npssoRecordLoad();

  await storeWrite(NPSSO_DEATHS_KEY, NPSSO_DEATHS_FILE, [
    ...deaths,
    {
      diedAt:  Date.now(),
      savedAt: record?.token === failed ? record.savedAt : 0,
      token:   failed,
    } satisfies NpssoDeath,
  ]);
};

export const npssoStatusLoad = async (): Promise<NpssoStatus> => {
  const [ record, deaths, refresh ] = await Promise.all([
    npssoRecordLoad(),
    npssoDeathsLoad(),
    grantStatusLoad(),
  ]);

  // A token retired while still working contributes no lifetime: its age is a
  // floor, not a measurement, and mixing the two poisons the estimate.
  const lifetimes = deaths
    .filter((death) => death.savedAt > 0)
    .map((death) => death.diedAt - death.savedAt);

  if (!record)
    return {
      diedAt:  null,
      lifetimes,
      refresh,
      savedAt: null,
      source:  process.env.NPSSO ? 'env' : 'none',
    };

  return {
    diedAt:
      deaths.find((death) => death.token === record.token)?.diedAt ?? null,
    lifetimes,
    refresh,
    // 0 is the bare-string record: a token from before this was measured.
    savedAt: record.savedAt || null,
    source:  'store',
  };
};

/**
 * The PSN refresh grant an NPSSO exchange buys, and the reason a cold start no
 * longer has to spend the NPSSO.
 *
 * PSN reports the grant's lifetime as 863999s — ten days, measured 2026-09-11,
 * and shorter than the NPSSO's observed ~25. So this is not a replacement for
 * pasting a token; it is what keeps every cold serverless start from running
 * the NPSSO→access-code exchange, and what makes the grant's real behaviour
 * observable. 📌 `mintedAt` and `expiresIn` together are the open question:
 * whether a refresh *resets* the ten days or merely reports what is left of
 * them. A grant older than ten days that still refreshes answers it, and the
 * admin panel prints both numbers for exactly that reason.
 *
 * 📌 The token does **not** rotate — PSN answers a refresh with the identical
 * string (measured the same day). So a second process refreshing the same grant
 * is harmless, and nothing here needs a lock.
 */
export interface RefreshGrant {
  /** `refreshTokenExpiresIn` as PSN reported it at `refreshedAt`, in seconds. */
  expiresIn:       number;
  /** When an NPSSO bought this grant. Survives every refresh of it. */
  mintedAt:        number;
  /**
   * The same figure as PSN first published it, in seconds, never overwritten.
   *
   * 📌 Without it there is no window to measure against. `expiresIn` is replaced
   * on every refresh with what is left, so any window derived from it comes out
   * constant by construction — `(refreshedAt - mintedAt) + expiresIn` is the
   * published figure again under a countdown, and grows in lockstep with the age
   * under a reset. Both make "has this grant outlived its window" unanswerable.
   */
  mintedExpiresIn: number;
  /** When `expiresIn` was last read — the clock it counts down from. */
  refreshedAt:     number;
  token:           string;
}

/** One per grant PSN has refused, appended only by the death recorder. */
interface GrantDeath {
  diedAt:   number;
  /** Copied from the record, so a lifetime needs no second lookup. */
  mintedAt: number;
  token:    string;
}

const grantDeathsLoad = async (): Promise<GrantDeath[]> =>
  (await storeRead<GrantDeath[]>(GRANT_DEATHS_KEY, GRANT_DEATHS_FILE)) ?? [];

export const refreshGrantLoad = async (): Promise<RefreshGrant | null> => {
  const stored = await storeRead<Partial<RefreshGrant>>(GRANT_KEY, GRANT_FILE);
  if (!stored?.token) return null;

  return {
    expiresIn:       stored.expiresIn ?? 0,
    mintedAt:        stored.mintedAt ?? 0,
    // A record written before the window was kept reports the figure it has.
    mintedExpiresIn: stored.mintedExpiresIn ?? stored.expiresIn ?? 0,
    refreshedAt:     stored.refreshedAt ?? 0,
    token:           stored.token,
  };
};

export const refreshGrantSave = (grant: RefreshGrant) =>
  storeWrite(GRANT_KEY, GRANT_FILE, grant);

/**
 * Dropped when a fresh NPSSO is pasted. Keeping the old grant would let a paste
 * change nothing for up to ten days — and the owner pastes precisely when
 * something is broken, so the next call must prove the new token works.
 */
export const refreshGrantClear = () => storeWrite(GRANT_KEY, GRANT_FILE, null);

/**
 * Records that PSN refused a grant. Idempotent per token, like its NPSSO twin:
 * the refusal is followed immediately by a fresh mint that overwrites the live
 * record, so the death has to be kept somewhere that mint cannot clobber.
 */
export const refreshGrantDeathRecord = async (dead: RefreshGrant) => {
  const deaths = await grantDeathsLoad();
  if (deaths.some((death) => death.token === dead.token)) return;

  await storeWrite(GRANT_DEATHS_KEY, GRANT_DEATHS_FILE, [
    ...deaths,
    {
      diedAt:   Date.now(),
      mintedAt: dead.mintedAt,
      token:    dead.token,
    } satisfies GrantDeath,
  ]);
};

const grantStatusLoad = async (): Promise<GrantStatus> => {
  const [ grant, deaths ] = await Promise.all([
    refreshGrantLoad(),
    grantDeathsLoad(),
  ]);

  return {
    expiresIn: grant?.expiresIn ?? 0,
    isRefused: deaths.some((death) => death.token === grant?.token),
    // A grant minted before this was measured has no start, so its span is not
    // a lifetime — same rule the NPSSO lifetimes follow.
    lifetimes: deaths
      .filter((death) => death.mintedAt > 0)
      .map((death) => death.diedAt - death.mintedAt),
    mintedAt:    grant?.mintedAt || null,
    refreshedAt: grant?.refreshedAt || null,
    window:      grant?.mintedExpiresIn ?? 0,
  };
};

/**
 * Spread over the defaults rather than returned raw, so a setting added later
 * reads as its default against a store written before it existed.
 */
export const settingsLoad = async (): Promise<Settings> => ({
  ...SETTINGS_DEFAULT,
  ...(await storeRead<Partial<Settings>>(SETTINGS_KEY, SETTINGS_FILE)),
});

export const settingsSave = (settings: Settings) =>
  storeWrite(SETTINGS_KEY, SETTINGS_FILE, settings);

/** appid → store name. */
export type SteamNames = Record<string, string>;

/**
 * Steam's wishlist endpoint returns bare appids, and the only name source is
 * one store call per id. A game's name does not change, so this map is grown
 * rather than refreshed: 70 calls happen once, and every later run is free.
 */
export const steamNamesLoad = async (): Promise<SteamNames> =>
  (await storeRead<SteamNames>(STEAM_NAMES_KEY, STEAM_NAMES_FILE)) ?? {};

export const steamNamesSave = (names: SteamNames) =>
  storeWrite(STEAM_NAMES_KEY, STEAM_NAMES_FILE, names);

/** How many failures landed in the current window, and how long it has left. */
interface FailureWindow {
  count:  number;
  leftMs: number;
}

/**
 * A fixed-window failure counter: the first failure opens a window, and every
 * failure inside it counts. Clearing ends the window at once.
 */
export interface FailureCounter {
  add:   () => Promise<FailureWindow>;
  clear: () => Promise<void>;
}

/** The file backend's counter, and a test's: one process, so memory is the truth. */
export const failureCounterMemory = (windowMs: number): FailureCounter => {
  let count = 0;
  let endsAt = 0;

  return {
    add: () => {
      const now = Date.now();
      if (endsAt <= now) {
        count = 0;
        endsAt = now + windowMs;
      }
      count += 1;

      return Promise.resolve({ count, leftMs: endsAt - now });
    },
    clear: () => {
      count = 0;
      endsAt = 0;

      return Promise.resolve();
    },
  };
};

/**
 * Shared by every instance, which is the point: an in-process counter let a
 * burst spread over cold starts and parallel instances outrun it.
 *
 * `INCR` is atomic, so parallel failures never lose a count. The expiry is set
 * only by the failure that opens the window, so hammering inside it cannot push
 * its end out, and a key found with no expiry gets one instead of locking
 * forever. Plain `PEXPIRE`, never its `NX` flag: that needs Redis 7 semantics,
 * and nothing here proves Upstash honours it.
 */
const failureCounterKv = (
  client: Redis,
  key: string,
  windowMs: number,
): FailureCounter => ({
  add: async () => {
    const [ count, ttl ] = await client
      .pipeline()
      .incr(key)
      .pttl(key)
      .exec<[number, number]>();
    if (ttl >= 0) return { count, leftMs: ttl };

    await client.pexpire(key, windowMs);

    return { count, leftMs: windowMs };
  },
  clear: async () => {
    await client.del(key);
  },
});

const LOGIN_FAILURES_KEY = 'trophy-sys:login-failures';

export const loginFailuresCreate = (windowMs: number): FailureCounter =>
  redis
    ? failureCounterKv(redis, LOGIN_FAILURES_KEY, windowMs)
    : failureCounterMemory(windowMs);
