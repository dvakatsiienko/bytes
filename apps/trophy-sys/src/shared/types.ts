export type TrophyGrade = 'bronze' | 'silver' | 'gold' | 'platinum';

export interface TrophyCounts {
  bronze:   number;
  gold:     number;
  platinum: number;
  silver:   number;
}

export interface Profile {
  accountId:     string;
  earned:        TrophyCounts;
  level:         number;
  levelProgress: number;
  tier:          number;
  total:         number;
}

/**
 * Which service a title came from, and — for PSN — which of its two libraries.
 *
 * `psn` is the trophy library: the title has a trophy record, so it was
 * launched at least once and every counter on it is measured.
 *
 * `psn-purchased` is the owned library minus the trophy library — bought,
 * never opened. PSN has no trophy record for it at all, so `defined`, `earned`
 * and `progress` are zero meaning **unknown**, not measured, and `lastPlayedAt`
 * is empty because there is no such moment. `source` is the discriminator for
 * that: a reader showing trophy numbers must check it first.
 */
type GameSource = 'psn' | 'psn-purchased' | 'steam';

export interface Game {
  defined:      TrophyCounts;
  earned:       TrophyCounts;
  /** Only set by `GET /api/games?all=1`, which the admin screen reads. */
  hidden?:      boolean;
  iconUrl:      string;
  id:           string;
  /** When trophy data last changed — not when the game was last played. */
  lastPlayedAt: string;
  name:         string;
  platform:     string;
  /** True last-played time, or null when the playtime join missed. */
  playedAt:     string | null;
  /** Total seconds played, or null when the playtime join missed. */
  playSeconds:  number | null;
  /** PSN's store product id — only the owned list carries one. */
  productId?:   string;
  progress:     number;
  source:       GameSource;
}

export interface TrophyProgress {
  current: number;
  rate:    number;
  target:  number;
}

export interface Trophy {
  detail:   string;
  earned:   boolean;
  earnedAt: string | null;
  grade:    TrophyGrade;
  group:    string;
  hidden:   boolean;
  iconUrl:  string;
  id:       number;
  name:     string;
  /** PS5 only, and only for trophies that count towards a target. */
  progress: TrophyProgress | null;
  rarity:   number;
}

/** One trophy set within a title — the base game, then each DLC. */
export interface TrophyGroup {
  defined:  TrophyCounts;
  earned:   TrophyCounts;
  id:       string;
  name:     string;
  progress: number;
}

export interface GameDetail extends Game {
  groups:             TrophyGroup[];
  /** PSN did not give the hours, so having none does not say «never played». */
  isPlaytimeMissing?: boolean;
  trophies:           Trophy[];
}

/** A trophy lifted out of its title, for the cross-library feeds. */
export interface GameTrophy extends Trophy {
  gameIconUrl: string;
  gameId:      string;
  gameName:    string;
}

/** A title whose trophy set changed since the baseline — usually new DLC. */
export interface GameDrift {
  added:       number;
  gameIconUrl: string;
  gameId:      string;
  gameName:    string;
}

export interface NewsFeed {
  drifted:    GameDrift[];
  isBaseline: boolean;
  trophies:   GameTrophy[];
}

/** One earned trophy, stripped to the fields the /stats charts read. */
export interface ArchivedTrophy {
  /** ISO instant the trophy popped. */
  at:       string;
  /**
   * What the trophy asks for. Optional on purpose: an archive written before
   * the log route existed is still valid and still draws every chart, so this
   * arrives on the next scan rather than forcing one.
   */
  detail?:  string;
  gameId:   string;
  grade:    TrophyGrade;
  /** Optional for the same reason as `detail`. */
  iconUrl?: string;
  name:     string;
  /** Global PSN earn rate, as a percent. */
  rarity:   number;
}

/** Where an incremental trophy's counter stands — "47 of 100 flags". */
interface TrophyCounter {
  current: number;
  target:  number;
}

/** A trophy still missing from a title that is under way. */
export interface RemainingTrophy {
  /**
   * The counter's standing, or null when the trophy has none — which is every
   * PS4 trophy and most PS5 ones.
   */
  counter: TrophyCounter | null;
  gameId:  string;
  grade:   TrophyGrade;
  name:    string;
  /** Global PSN earn rate, as a percent. */
  rarity:  number;
}

/**
 * Steam's types stay beside PSN's rather than folding into `Game`, and that is
 * a deliberate call rather than a shortcut.
 *
 * `Game` carries `defined`/`earned` as `TrophyCounts`, which is four named
 * grades. Steam achievements have no grades at all, and `GetOwnedGames` carries
 * no achievement counts either — those cost one call per title, 342 of them.
 * So every way of filling those fields for a Steam title either invents a grade
 * or reports a real number as zero. Making `Game` a discriminated union instead
 * would push narrowing onto 45 read sites across the web app, for data that no
 * UI consumes in this pass.
 *
 * `source` still lands on `Game` as the ticket asks, so the two are already
 * distinguishable when a later pass does merge them.
 */
export interface SteamProfile {
  avatarUrl:  string;
  /** False when Steam answers 200 with an empty body — a private profile. */
  isPublic:   boolean;
  name:       string;
  profileUrl: string;
  steamId:    string;
  /** Steam's own `communityvisibilitystate`; 3 is public. */
  visibility: number;
}

export interface SteamGame {
  iconUrl:     string;
  /** The appid, as a string, to sit beside PSN's string ids. */
  id:          string;
  name:        string;
  /** ISO instant, or null when Steam reports no last-played time. */
  playedAt:    string | null;
  /** Seconds, converted from the minutes Steam reports. */
  playSeconds: number;
  source:      'steam';
}

export interface SteamAchievement {
  description: string;
  earned:      boolean;
  earnedAt:    string | null;
  iconUrl:     string;
  /** Steam's internal name, stable across locales. */
  id:          string;
  name:        string;
  /**
   * Percent of all owners holding it — Steam's analogue of PSN rarity. Null
   * when the global percentages call has nothing for this appid.
   */
  rarity:      number | null;
}

export interface SteamGameDetail extends SteamGame {
  achievements:    SteamAchievement[];
  earned:          number;
  /**
   * False when Steam answers "Requested app has no stats" — the game is owned
   * and real, it simply ships no achievements. Distinct from an error.
   */
  hasAchievements: boolean;
  total:           number;
}

export interface SteamWishlistItem {
  addedAt:  string | null;
  id:       string;
  /**
   * Resolved from the store api, one call per appid, and cached — the wishlist
   * endpoint itself carries only ids. Falls back to the appid when the store
   * has nothing, so an entry is never nameless.
   */
  name:     string;
  /** Steam's own ordering; 0 means unprioritised. */
  priority: number;
}

/**
 * The trophy fan-out's output. Trophy-level data costs two PSN round-trips per
 * title, so the ~108-title scan runs on demand and everything downstream reads
 * this instead.
 */
export interface TrophyArchive {
  /**
   * When PSN's own list was last compared with this archive, new trophies or
   * not — how fresh the page may claim to be. Set as the archive is served and
   * never stored; absent when it went out before the comparison finished.
   */
  checkedAt?: string;
  /** Titles the scan could not read. A partial archive still draws.  */
  failed:     string[];
  /** Titles successfully read. */
  games:      number;
  /** Unearned trophies, kept only for titles under way. */
  remaining:  RemainingTrophy[];
  /** When trophies were last written to it, or null while it is empty. */
  syncedAt:   string | null;
  /** Sorted oldest first. */
  trophies:   ArchivedTrophy[];
  /** Bumped when the stored shape changes; an older archive reads as empty. */
  version:    number;
}

/**
 * psn-api answers an expired NPSSO with a multi-line prose blob carrying a bare
 * url. The server collapses it to this sentinel so the UI can render the
 * "get a new code" step as a link instead of printing the blob at the user.
 */
export const NPSSO_INVALID = 'NPSSO_INVALID';

/** The 404 of a game link, in the words the page shows. */
export const GAME_UNKNOWN = 'game not found';

/** Where a fresh NPSSO code is minted, while signed in to PSN. */
export const NPSSO_URL = 'https://ca.account.sony.com/api/v1/ssocookie';

/**
 * PSN's entitlement list is what makes the library the *owned* one, and it
 * carries things nobody plays: soundtracks and artbooks, ~16 of 258 owned
 * titles. They are hidden by default so a new purchase does not need a manual
 * sweep — and every match is overridable, one row at a time, from /admin.
 *
 * ⚠️ This is a name match, so it will one day claim a real game whose title
 * contains one of these words. That is why the override exists and why the
 * admin row says «auto» rather than just «hidden»: the rule is a default the
 * owner can always see and always overrule, never a verdict.
 */
export const isNonGame = (name: string, productId?: string) => {
  if (productId?.startsWith(SONY_APPS_PUBLISHER)) return true;

  const lower = name.toLowerCase();

  return NON_GAME_PARTS.some((part) => lower.includes(part));
};

/**
 * The publisher prefix of Sony's own system apps. Of the 318 owned entitlements
 * probed on 2026-09-28 it marked exactly SHAREfactory and Media Player — the one
 * field in the feed that tells a non-game apart. The rest (a headset companion,
 * a demo, bonus content) carry nothing that does, and the hide list covers them.
 */
const SONY_APPS_PUBLISHER = 'IP9100-';

/**
 * `ost` is deliberately absent: as a substring it claims Ghost of Tsushima.
 * Each entry has to be a word that cannot appear inside an ordinary title.
 */
const NON_GAME_PARTS = [ 'soundtrack', 'artbook', 'art book' ] as const;

/**
 * Display choices the owner makes in the admin page. Read publicly — the charts
 * need them — but written only behind the admin cookie.
 */
export interface Settings {
  /**
   * The effort chart drops titles with no earned trophy. 258 titles include
   * every game bought and never opened, and each one lands on the same 0%
   * gridline, so the plot reads as a bar rather than a scatter.
   */
  effortHideUntouched: boolean;
}

export const SETTINGS_DEFAULT: Settings = { effortHideUntouched: true };

/**
 * What the admin page shows about the PSN refresh grant the NPSSO bought — the
 * thing every cold start now reuses instead of spending the NPSSO again.
 *
 * Unlike the NPSSO, PSN publishes this lifetime, so the readout needs no
 * estimate. It prints the claim and the age side by side precisely because the
 * claim is the part still unproven: a grant older than `expiresIn` that keeps
 * working means a refresh resets the clock, and that is the whole question.
 */
export interface GrantStatus {
  /** How much of the grant PSN said was left at `refreshedAt`, in seconds. */
  expiresIn:   number;
  /**
   * PSN has already refused the stored grant. Its record stays until a mint
   * replaces it, still claiming days left — so without this flag a dead NPSSO
   * beside it would read as «the grant keeps the app up».
   */
  isRefused:   boolean;
  /** Measured lifetimes in ms, oldest first — one per grant PSN has refused. */
  lifetimes:   number[];
  /** When an NPSSO bought the live grant, or null when none is stored. */
  mintedAt:    number | null;
  /** When `expiresIn` was last read, so a stale claim is not printed as fresh. */
  refreshedAt: number | null;
  /**
   * The window PSN published when the grant was minted, in seconds — the figure
   * an age is compared against. Stored rather than derived: a window computed
   * from the live `expiresIn` comes out constant by construction, which makes
   * the comparison unanswerable. 0 when no grant is stored.
   */
  window:      number;
}

/**
 * What the admin page shows about the live NPSSO. Never carries the token.
 */
export interface NpssoStatus {
  /** When PSN first refused it, or null while it still works. */
  diedAt:    number | null;
  /** Measured lifetimes in ms, oldest first — one per token that has died. */
  lifetimes: number[];
  /** The refresh grant this NPSSO bought, and what it has been measured to last. */
  refresh:   GrantStatus;
  /** Null for the env-var seed, or for a token that predates the measuring. */
  savedAt:   number | null;
  /**
   * KV is the source. `env` means nothing has been pasted yet and the app is
   * running on the bootstrap seed — the first paste ends that for good.
   */
  source:    'env' | 'none' | 'store';
}
