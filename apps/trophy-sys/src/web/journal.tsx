import { Link } from '@tanstack/react-router';

import type { ArchivedTrophy, Game, TrophyGrade } from '../shared/types.ts';
import { GRADE_COLOR, GRADE_MARK, REFRESH_FAILED } from './helpers/format.ts';
import {
  ARCHIVE_BUILDING,
  countTotal,
  DAY_ROLLOVER_HOURS,
  gameLookup,
  gamingDayKey,
  GRADE_ORDER,
  isArchiveEmpty,
  sharePercent,
  trophyOrder,
} from './helpers/stats.ts';
import { useGames, useStats } from './hooks/queries.ts';

export const Journal = () => {
  const games = useGames();
  const stats = useStats();

  const gameList = games.data ?? [];
  const archive = stats.data;

  if (games.isPending || stats.isPending) return <Note>reading…</Note>;
  if (games.isLoadingError) return <Note>could not read the library</Note>;
  if (!archive) return <Note>could not read the archive</Note>;
  if (isArchiveEmpty(archive)) return <Note>{ ARCHIVE_BUILDING }</Note>;

  const days = logDays(archive.trophies, gameList);

  if (days.length === 0) return <Note>nothing earned yet.</Note>;

  // Counted from what survived, never from LIMIT: a cut final day is dropped,
  // so the window's size and the list's size are not the same number.
  const shown = days.reduce((total, day) => total + day.count, 0);

  const dayListJSX = days.map((day) => {
    const gameListJSX = day.games.map((gameDay) => {
      return <GameDayRow key = { gameDay.id } gameDay = { gameDay } />;
    });

    const tallyListJSX = gradeTally(day).map((tally) => {
      return (
        <span key = { tally.grade } className = 'flex gap-1'>
          { /* The mark's ink centres 1.3px below a digit's in this font. */ }
          <span className = { `${ GRADE_COLOR[ tally.grade ] } relative -top-px` }>
            { GRADE_MARK[ tally.grade ] }
          </span>
          <span className = 'text-mute'>{ tally.count }</span>
        </span>
      );
    });

    return (
      <section key = { day.date }>
        { /* A rule with the day set into it, the way a panel title sits in its
            border: the terminal's own separator, not a filled band. */ }
        <header className = 'sticky top-0 z-10 flex items-center gap-3 bg-[color-mix(in_srgb,var(--color-bg-soft)_70%,var(--color-bg))] px-4 py-3 text-[12px] tabular-nums'>
          { /* Printed, not parsed. `date` is already a local gaming-day key, and
              sending it back through a Date would read it as UTC midnight. */ }
          <span className = 'tracking-[0.15em] text-orange'>
            { day.date.replace(/-/gu, '.') }
          </span>
          <span className = 'text-dim'>{ weekdayOf(day.date) }</span>
          <span aria-hidden = 'true' className = 'h-px min-w-4 flex-1 bg-line' />
          <span className = 'flex shrink-0 gap-3'>{ tallyListJSX }</span>
          <span aria-hidden = 'true' className = 'text-dim'>
            ·
          </span>
          <span className = 'shrink-0 whitespace-nowrap text-mute'>
            { day.count } { day.count === 1 ? 'trophy' : 'trophies' }
          </span>
        </header>
        <ul>{ gameListJSX }</ul>
      </section>
    );
  });

  return (
    <main className = 'flex min-h-0 flex-1 flex-col'>
      <section className = 'panel flex min-h-0 min-w-0 flex-col'>
        <span className = 'panel-title'>log · { shown } most recent</span>
        <p className = 'border-b border-line px-4 py-2 text-[12px] text-dim'>
          every trophy you have earned, newest first · one row per title per
          day, nothing hidden · a day runs to{ ' ' }
          { String(DAY_ROLLOVER_HOURS).padStart(2, '0') }:00, so a past-midnight
          trophy stays with the evening it came from
          { (games.isRefetchError || stats.isRefetchError) &&
            ` · ${ REFRESH_FAILED }` }
        </p>
        <div className = 'min-h-0 flex-1 overflow-y-auto'>{ dayListJSX }</div>
      </section>
    </main>
  );
};

const GameDayRow = (props: GameDayRowProps) => {
  const trophyListJSX = props.gameDay.trophies.map((trophy) => {
    return (
      <li
        key = { `${ trophy.gameId }-${ trophy.name }-${ trophy.at }` }
        className = 'flex items-center gap-2 py-2 leading-4'>
        { /* 32px, the height of the two 16px text lines beside it, so the icon
            and the name-plus-detail block share their top and bottom edges. */ }
        { trophy.iconUrl ? (
          <img
            alt = ''
            className = 'size-8 shrink-0 border border-line bg-bg-soft object-contain'
            height = { 32 }
            loading = 'lazy'
            src = { trophy.iconUrl }
            width = { 32 }
          />
        ) : (
          // An archive written before the log route carries no icons; the grade
          // mark holds the column so the rows stay aligned either way.
          <span
            className = { `${ GRADE_COLOR[ trophy.grade ] } grid size-8 shrink-0 place-items-center` }>
            { GRADE_MARK[ trophy.grade ] }
          </span>
        ) }

        <span className = 'min-w-0 flex-1'>
          <span className = 'flex items-baseline gap-1.5'>
            <span
              className = { `${ GRADE_COLOR[ trophy.grade ] } shrink-0 text-[12px]` }>
              { GRADE_MARK[ trophy.grade ] }
            </span>
            <span
              className = 'truncate text-[12px] text-fg-soft select-text'
              title = { trophy.name }>
              { trophy.name }
            </span>
          </span>
          { trophy.detail && (
            <span
              className = 'block truncate text-[12px] text-mute select-text'
              title = { trophy.detail }>
              { trophy.detail }
            </span>
          ) }
        </span>

        <span className = 'shrink-0 text-[12px] text-dim tabular-nums'>
          { trophy.rarity }%
        </span>
        <span className = 'w-11 shrink-0 text-right text-[12px] text-dim tabular-nums'>
          { timeFormat(trophy.at) }
        </span>
      </li>
    );
  });

  return (
    <li className = 'border-b border-line/60 px-4 py-3 last:border-b-0'>
      { /* Wraps: at 390 the progress block took the whole row and squeezed the
          title to nothing, so it drops under the title instead. */ }
      <div className = 'flex flex-wrap items-center gap-x-3 gap-y-1'>
        <img
          alt = ''
          className = 'size-8 shrink-0 border border-line bg-bg-soft object-contain'
          height = { 32 }
          loading = 'lazy'
          src = { props.gameDay.iconUrl }
          width = { 32 }
        />
        <Link
          className = 'min-w-0 flex-1 basis-32 cursor-pointer truncate py-1 text-fg-soft select-text hover:text-orange focus-visible:outline focus-visible:-outline-offset-2 focus-visible:outline-orange'
          params = {{ gameId: props.gameDay.gameId }}
          title = { props.gameDay.name }
          to = '/library/$gameId'>
          { props.gameDay.name }
        </Link>
        { props.gameDay.defined > 0 && <GameDayShare gameDay = { props.gameDay } /> }
      </div>

      { /* Every trophy of the day, listed. The page is short and there is
          nothing to gain by folding them away. */ }
      { /* ml-4 lands the spine under the game icon above it, so the branch
          reads as descending from the title rather than from the row edge. */ }
      <ul className = 'tree mt-2 ml-4'>{ trophyListJSX }</ul>
    </li>
  );
};

/**
 * How far this day moved the title, in trophies earned of trophies defined.
 *
 * 📌 Counts, never PSN's own percentage. PSN weights `progress` by grade in a
 * way this app cannot reproduce — the closest formula fitted 92 of 109 titles,
 * so a figure derived from it would be quietly wrong on the rest. Counts are
 * exact, and the archive's timestamps make the *historical* position exact too:
 * the bar shows where the title stood when the day began, not where it stands
 * today.
 */
const GameDayShare = (props: GameDayShareProps) => {
  const from = props.gameDay.before / props.gameDay.defined;
  const to =
    (props.gameDay.before + props.gameDay.count) / props.gameDay.defined;

  return (
    <span className = 'ml-auto flex shrink-0 items-center gap-3 text-[12px] tabular-nums'>
      { /* text first, bar last: the bar holds the row's right edge, so every
          bar in a day lines up with the one above it */ }
      <span className = 'text-right text-mute'>
        { sharePercent(props.gameDay.before, props.gameDay.defined) }% →{ ' ' }
        { sharePercent(
          props.gameDay.before + props.gameDay.count,
          props.gameDay.defined,
        ) }
        % of trophies
      </span>
      <span
        aria-hidden
        className = 'relative h-1.5 w-24 overflow-hidden bg-line/40'>
        { /* where the title already stood when the day began */ }
        <span
          className = 'absolute inset-y-0 left-0 bg-dim/60'
          style = {{ width: `${ from * 100 }%` }}
        />
        { /* the step this day was — its real place on the run, not today's */ }
        <span
          className = 'absolute inset-y-0 bg-orange'
          style = {{ left: `${ from * 100 }%`, width: `${ (to - from) * 100 }%` }}
        />
      </span>
    </span>
  );
};

const Note = ({ children }: { children: string }) => (
  <main className = 'flex min-h-0 flex-1'>
    <section className = 'panel grid flex-1 place-items-center px-6 text-center text-dim'>
      { children }
    </section>
  </main>
);

/** The house grade order, rarest last, and only the grades the day holds. */
const gradeTally = (day: LogDay) => {
  const counts = new Map<TrophyGrade, number>();

  for (const gameDay of day.games)
    for (const trophy of gameDay.trophies)
      counts.set(trophy.grade, (counts.get(trophy.grade) ?? 0) + 1);

  return GRADE_ORDER.flatMap((grade) => {
    const count = counts.get(grade);

    return count ? [{ count, grade }] : [];
  });
};

/** `sat` for `2026-09-26`, read as a calendar date so no time zone can shift it. */
const weekdayOf = (date: string) => {
  const [ year, month, day ] = date.split('-').map(Number);

  return new Date(Date.UTC(year ?? 0, (month ?? 1) - 1, day ?? 1))
    .toLocaleDateString('en', { timeZone: 'UTC', weekday: 'short' })
    .toLowerCase();
};

/** How many trophies the log holds. No pagination — this is the whole list. */
const LIMIT = 200;

const timeFormat = (iso: string) =>
  new Date(iso).toLocaleTimeString([], {
    hour:   '2-digit',
    hour12: false,
    minute: '2-digit',
  });

/**
 * Newest first, one row per title per gaming day.
 *
 * 📌 The day is the only unit here. An earlier version also collapsed trophies
 * into "sittings" on a 3-hour gap, which split a single evening whenever the
 * player stepped away for dinner — 20:21 to 00:11 on one title read as two
 * separate rows. Two overlapping grouping rules were one too many, and the day
 * is the one worth keeping, so a title that was touched twice in a day is still
 * one row. The only split inside a day is a different title.
 *
 * The archive is stored oldest-first, so it is reversed once here rather than
 * sorted per render. Rows are therefore created in newest-first order and their
 * days never increase, which is what lets the day grouping below just look at
 * the last one instead of sorting.
 */
const logDays = (trophies: ArchivedTrophy[], games: Game[]): LogDay[] => {
  const byId = gameLookup(games);

  /**
   * How many of a title's trophies existed before a given instant.
   *
   * The whole archive is walked, not just the window the log shows — a day in
   * 2023 has to be measured against where that title stood in 2023. The archive
   * is already sorted oldest-first, so a per-game slice keeps that order and
   * the answer is an index.
   */
  const earnedAtById = new Map<string, string[]>();

  for (const trophy of trophies) {
    const seen = earnedAtById.get(trophy.gameId);
    if (seen) seen.push(trophy.at);
    else earnedAtById.set(trophy.gameId, [ trophy.at ]);
  }
  const earnedBefore = (gameId: string, instant: string) =>
    (earnedAtById.get(gameId) ?? []).filter((at) => at < instant).length;

  const recent = trophies.slice(-LIMIT).reverse();

  const rows: GameDay[] = [];
  // Keyed rather than compared against the previous row: a day where two titles
  // alternate would otherwise open a third row when the first title comes back.
  const rowByKey = new Map<string, GameDay>();

  for (const trophy of recent) {
    const date = gamingDayKey(new Date(trophy.at));
    const key = `${ date }|${ trophy.gameId }`;
    const open = rowByKey.get(key);

    if (open) {
      open.count += 1;
      open.oldestAt = trophy.at;
      open.trophies.push(trophy);
      continue;
    }

    const game = byId.get(trophy.gameId);
    const row: GameDay = {
      before:   0,
      count:    1,
      date,
      defined:  game ? countTotal(game.defined) : 0,
      gameId:   trophy.gameId,
      iconUrl:  game?.iconUrl ?? '',
      id:       key,
      name:     game?.name ?? trophy.gameId,
      oldestAt: trophy.at,
      trophies: [ trophy ],
    };

    rowByKey.set(key, row);
    rows.push(row);
  }

  // Both filled after the fact: a row's oldest trophy is not known until the
  // row stops growing, and the tie order cannot be applied to a partial row.
  for (const row of rows) {
    row.before = earnedBefore(row.gameId, row.oldestAt);
    row.trophies.sort(trophyOrder);
  }

  const days: LogDay[] = [];

  for (const row of rows) {
    const open = days.at(-1);

    if (open?.date === row.date) {
      open.count += row.count;
      open.games.push(row);
      continue;
    }

    days.push({ count: row.count, date: row.date, games: [ row ] });
  }

  /**
   * Drop the last day when the window cut it in half — when the oldest trophy
   * the log holds still has older siblings on its own gaming day, back in the
   * archive. Left in, that day prints a slice of itself as if it were the whole
   * thing: the invincible evening of 21 trophies read as 12, and its bar showed
   * a leap nothing on screen accounted for. Every day that remains is whole.
   */
  const oldest = recent.at(-1);
  const last = days.at(-1);

  if (oldest && last && last.date === gamingDayKey(new Date(oldest.at))) {
    const isCut = trophies.some(
      (trophy) =>
        trophy.at < oldest.at &&
        gamingDayKey(new Date(trophy.at)) === last.date,
    );

    if (isCut) days.pop();
  }

  return days;
};

interface GameDayRowProps {
  gameDay: GameDay;
}

interface GameDayShareProps {
  gameDay: GameDay;
}

/** One title's trophies on one gaming day — the log's whole unit. */
interface GameDay {
  /**
   * Trophies already earned in this title when the day began — what makes the
   * bar show the step this day was, rather than where the title sits today.
   */
  before:   number;
  count:    number;
  /** The gaming day this row belongs to, as `YYYY-MM-DD`. */
  date:     string;
  /** Trophies the title defines in total — the bar's denominator. */
  defined:  number;
  gameId:   string;
  iconUrl:  string;
  id:       string;
  name:     string;
  /** The day's first trophy, which is where `before` is measured. */
  oldestAt: string;
  /** Every trophy of the day for this title, newest first. Nothing is hidden. */
  trophies: ArchivedTrophy[];
}

interface LogDay {
  count: number;
  date:  string;
  games: GameDay[];
}
