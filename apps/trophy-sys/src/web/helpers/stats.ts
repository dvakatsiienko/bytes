import type {
  ArchivedTrophy,
  Game,
  TrophyArchive,
  TrophyCounts,
  TrophyGrade,
} from '../../shared/types.ts';
export const countTotal = (counts: TrophyCounts) =>
  counts.bronze + counts.silver + counts.gold + counts.platinum;

/**
 * Trophies earned of trophies defined, as a whole percent — the completion
 * figure the app shows everywhere. PSN's own `progress` weights by grade in a
 * way nothing here can rebuild, and keeps no history, so the journal could never
 * show it for a past day. Floored: 199 of 200 is not done.
 */
export const countShare = (counts: {
  defined: TrophyCounts;
  earned:  TrophyCounts;
}) => sharePercent(countTotal(counts.earned), countTotal(counts.defined));

/**
 * The one rounding rule for every «N of M» percent — the journal's before and
 * after figures use it too, so a title reads the same number on every view.
 */
export const sharePercent = (earned: number, defined: number) =>
  defined ? Math.floor((earned / defined) * 100) : 0;
/** Rarest grade last, which is the order every stack and legend reads in. */
export const GRADE_ORDER = [
  'bronze',
  'silver',
  'gold',
  'platinum',
] as const satisfies readonly TrophyGrade[];
/**
 * The moment the archive speaks for: its last check against PSN, or the last
 * write when it was served without one. Null while it is empty.
 *
 * ⚠️ Never `syncedAt` alone. That moves only when a trophy lands, so after a
 * quiet month it still sat days from the last one.
 */
export const archiveAsOf = (archive: TrophyArchive | undefined) =>
  archive?.checkedAt ?? archive?.syncedAt ?? null;

/** Rows or a date is an archive; neither is one still being built. */
export const isArchiveEmpty = (archive: TrophyArchive) =>
  !archive.syncedAt && archive.trophies.length === 0;

/** What /campaign and /journal both say over an empty archive. */
export const ARCHIVE_BUILDING =
  'building the trophy archive — it reads every title you have earned in, once. reload in a moment.';

/**
 * The title of the newest trophy, when it popped within a week of the moment
 * the archive speaks for; null when nothing is that recent.
 *
 * Measured against `archiveAsOf`, never the clock: the same archive always
 * names the same title, and one PSN has not confirmed for days claims nothing
 * about today.
 */
export const nowPlayingId = (archive: TrophyArchive | undefined) => {
  const newest = archive?.trophies.at(-1);
  const asOf = archiveAsOf(archive);
  if (!(newest && asOf)) return null;

  const age = Date.parse(asOf) - Date.parse(newest.at);

  return age <= NOW_PLAYING_DAYS * 86_400_000 ? newest.gameId : null;
};

const NOW_PLAYING_DAYS = 7;

export const gameLookup = (games: Game[]) =>
  new Map(games.map((game) => [ game.id, game ]));
/**
 * The local calendar day an instant falls on. Every date bucket on this route
 * is wall-clock — "what day did you play" is not a UTC question, and the two
 * disagree for every trophy earned after 01:00 local.
 */
export const dayKey = (date: Date) =>
  `${ date.getFullYear() }-${ String(date.getMonth() + 1).padStart(2, '0') }-${ String(date.getDate()).padStart(2, '0') }`;

/**
 * 🕔 The gaming day ends at 05:00 local, not at midnight.
 *
 * The trick, and the number: subtract five hours before reading the date, so
 * everything earned before 05:00 counts towards the evening it came from. An
 * evening that runs 22:00 → 00:38 is one sitting to the person who played it,
 * and a midnight boundary filed half of it under the next day's header.
 *
 * 📌 The split, and it is deliberate. On this key: /journal, and `trophyStreaks` —
 * both answer "how many days did you play", where a 22:00 → 02:00 session is
 * one. On plain `dayKey`: the contribution heatmap, because a square in a
 * calendar grid is a claim about the calendar and moving it would put a trophy
 * on a date its own timestamp denies.
 */
export const gamingDayKey = (date: Date) =>
  dayKey(new Date(date.getTime() - DAY_ROLLOVER_HOURS * 60 * 60 * 1000));

/** Exported so the page's own copy states the same hour the buckets use. */
export const DAY_ROLLOVER_HOURS = 5;
/**
 * Newest first, and on an identical instant the higher grade first.
 *
 * 📌 The tie is not an edge case, it is the rule: PSN stamps a platinum at the
 * same second as the trophy that triggered it, and every one of the 34
 * platinums in this archive shares its timestamp — not one pops alone. So equal
 * instants need an order, and only one reads correctly: the closing trophy is
 * the last thing that happened, which puts it at the top of a newest-first
 * list. The same holds a grade down, where a silver "did it well" trophy fires
 * off the bronze that completed the task.
 *
 * `Array.sort` is stable, so anything still tied keeps the archive's own order.
 */
export const trophyOrder = (a: ArchivedTrophy, b: ArchivedTrophy) =>
  b.at.localeCompare(a.at) || GRADE_RANK[ b.grade ] - GRADE_RANK[ a.grade ];

const GRADE_RANK: Record<TrophyGrade, number> = {
  bronze:   0,
  gold:     2,
  platinum: 3,
  silver:   1,
};

export const monthKey = (date: Date) =>
  `${ date.getFullYear() }-${ String(date.getMonth() + 1).padStart(2, '0') }`;
/** Sorts ascending and takes the middle value; 0 for an empty list. */
export const median = (values: number[]) => {
  if (values.length === 0) return 0;
  const sorted = [ ...values ].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  const low = sorted[ middle - 1 ] ?? 0;
  const high = sorted[ middle ] ?? 0;

  return sorted.length % 2 === 0 ? (low + high) / 2 : high;
};
