import { type ReactNode, useMemo, useRef, useState } from 'react';
import { MotionConfig } from 'motion/react';
import { useNavigate } from '@tanstack/react-router';

import { SETTINGS_DEFAULT } from '../shared/types.ts';
import {
  type CircadianHour,
  circadianHours,
  CircadianRing,
  hourRangeFormat,
} from './charts/circadian-ring.tsx';
import {
  ContributionHeatmap,
  heatmapWeeks,
  WEEKDAY_COLUMNS,
} from './charts/contribution-heatmap.tsx';
import {
  type EffortPoint,
  effortPoints,
  EffortScatter,
} from './charts/effort-scatter.tsx';
import {
  NIGHT_OWL_COLUMNS,
  NightOwl,
  nightOwlGrid,
} from './charts/night-owl.tsx';
import {
  RARITY_COLUMNS,
  rarityChart,
  rarityTiers,
} from './charts/rarity-distribution.ts';
import {
  driftMonths,
  RARITY_DRIFT_COLUMNS,
  RarityDrift,
} from './charts/rarity-drift.tsx';
import {
  STREAK_COLUMNS,
  streakChart,
  trophyStreaks,
} from './charts/streaks.ts';
import {
  PLATINUM_COLUMNS,
  PLATINUM_SORTS,
  platinumChart,
  platinumRuns,
  type PlatinumSort,
} from './charts/time-to-platinum.ts';
import {
  PROGRESSION_COLUMNS,
  progressionMonths,
  TrophyProgression,
} from './charts/trophy-progression.tsx';
import {
  UNFINISHED_COLUMNS,
  UNFINISHED_SORTS,
  unfinishedChart,
  unfinishedRows,
  type UnfinishedSort,
} from './charts/unfinished.ts';
import { BarRows, NOW_PLAYING_MARK } from './components/bar-rows.tsx';
import {
  type ChartColumn,
  ChartFrame,
  ChartTable,
} from './components/chart-frame.tsx';
import { EffortLegend } from './components/chart-legend.tsx';
import { KpiStrip } from './components/kpi-strip.tsx';
import { SegmentedControl } from './components/segmented-control.tsx';
import { hoursFormat, REFRESH_FAILED } from './helpers/format.ts';
import {
  ARCHIVE_BUILDING,
  archiveAsOf,
  dayKey,
  isArchiveEmpty,
  nowPlayingId,
} from './helpers/stats.ts';
import { useGames, useSettings, useStats } from './hooks/queries.ts';

export const Campaign = () => {
  const navigate = useNavigate();
  const games = useGames();
  const stats = useStats();
  const settings = useSettings();

  const [ focusMonth, setFocusMonth ] = useState<string | null>(null);
  const [ focusDay, setFocusDay ] = useState<string | null>(null);
  const [ unfinishedSort, setUnfinishedSort ] = useState<UnfinishedSort>('left');
  const [ platinumSort, setPlatinumSort ] = useState<PlatinumSort>('hours');
  const timelineRef = useRef<HTMLDivElement>(null);

  const gameList = useMemo(() => games.data ?? [], [ games.data ]);
  const archive = stats.data;
  const trophies = useMemo(() => archive?.trophies ?? [], [ archive ]);
  const remaining = useMemo(() => archive?.remaining ?? [], [ archive ]);
  const nowPlaying = nowPlayingId(archive);

  const hideUntouched =
    settings.data?.effortHideUntouched ?? SETTINGS_DEFAULT.effortHideUntouched;

  const points = useMemo(
    () => effortPoints(gameList, hideUntouched),
    [ gameList, hideUntouched ],
  );
  const hours = useMemo(
    () => circadianHours(trophies, gameList),
    [ trophies, gameList ],
  );
  const unfinished = useMemo(
    () => unfinishedRows(remaining, gameList, unfinishedSort),
    [ remaining, gameList, unfinishedSort ],
  );
  const tiers = useMemo(
    () => rarityTiers(trophies, gameList),
    [ trophies, gameList ],
  );
  const platinums = useMemo(
    () => platinumRuns(trophies, gameList, platinumSort),
    [ trophies, gameList, platinumSort ],
  );
  const heatmap = useMemo(
    () => heatmapWeeks(trophies, gameList),
    [ trophies, gameList ],
  );
  const months = useMemo(
    () => progressionMonths(trophies, gameList),
    [ trophies, gameList ],
  );
  const drift = useMemo(() => driftMonths(trophies), [ trophies ]);
  const nightOwl = useMemo(
    () => nightOwlGrid(trophies, gameList),
    [ trophies, gameList ],
  );
  const streaks = useMemo(() => trophyStreaks(trophies), [ trophies ]);

  // Each builder walks its rows once and returns the bars with the scale they
  // were measured against, so it must not be called twice per render.
  const rarityBars = useMemo(() => rarityChart(tiers), [ tiers ]);
  const unfinishedBars = useMemo(
    () => unfinishedChart(unfinished),
    [ unfinished ],
  );
  const platinumBars = useMemo(() => platinumChart(platinums), [ platinums ]);
  const streakBars = useMemo(() => streakChart(streaks), [ streaks ]);

  const nowPlayingName =
    gameList.find((game) => game.id === nowPlaying)?.name ?? null;

  const gameOpen = (gameId: string) =>
    navigate({ params: { gameId }, to: '/library/$gameId' });

  /**
   * A day in the activity heatmap points at a month on the progression
   * timeline. The timeline draws every month it has at once, so "scroll to that
   * date" means bring the panel into view and mark the month — the two charts
   * share nothing but this one string.
   */
  const dayFocus = (date: string) => {
    setFocusDay(date);
    setFocusMonth(date.slice(0, 7));
    timelineRef.current?.scrollIntoView({
      behavior: 'smooth',
      block:    'center',
    });
  };

  /**
   * Which of the four states a figure is in: still loading, failed, waiting on a
   * scan, or ready, which is null. Data already on screen outlives a failed
   * refresh, so only a read that never arrived counts as failed.
   */
  const waitNote = (needsArchive: boolean) => {
    if (games.isPending || (needsArchive && stats.isPending)) return 'reading…';

    if (games.isLoadingError)
      return `could not read the library · ${ games.error.message }`;

    if (!needsArchive) return null;

    if (stats.isLoadingError)
      return `could not read the archive · ${ stats.error.message }`;

    return !archive || isArchiveEmpty(archive) ? ARCHIVE_BUILDING : null;
  };

  /** Charts and their tables both, so neither draws zeros as if they were read. */
  const gate = (figure: ReactNode, needsArchive = true) => {
    const note = waitNote(needsArchive);

    return note === null ? figure : <Note>{ note }</Note>;
  };

  /**
   * Every panel by name. The table below decides where each one goes, so a
   * reorder is one line there and never surgery on this markup.
   */
  const panel: Record<PanelName, ReactNode> = {
    activity: (
      <ChartFrame
        name = 'heatmap'
        note = 'a year of days · the right margin totals each weekday · click a day to mark its month below'
        title = 'activity'
        table = { gate(
          <ChartTable
            columns = { WEEKDAY_COLUMNS }
            rowKey = { (weekday) => weekday.label }
            rows = { heatmap.weekdays }
          />,
        ) }>
        { gate(
          <ContributionHeatmap
            model = { heatmap }
            selected = { focusDay }
            onSelect = { dayFocus }
          />,
        ) }
      </ChartFrame>
    ),
    circadian: (
      <ChartFrame
        name = 'circadian'
        note = 'trophies by hour of day, in your local time · one spoke per hour'
        title = 'circadian'
        table = { gate(
          <ChartTable
            columns = { CIRCADIAN_COLUMNS }
            rowKey = { (hour) => String(hour.hour) }
            rows = { hours }
          />,
        ) }>
        { gate(<CircadianRing hours = { hours } />) }
      </ChartFrame>
    ),
    effort: (
      <ChartFrame
        name = 'effort'
        note = { effortNote(hideUntouched) }
        title = 'effort'
        table = { gate(
          <ChartTable
            columns = { EFFORT_COLUMNS }
            rowKey = { (point) => point.gameId }
            rows = { points }
          />,
          false,
        ) }>
        { /* The only panel with a sibling above its chart. Without the flex
            column both claim the full body height and the scatter's x axis
            falls off the bottom edge. */ }
        <div className = 'flex h-full min-h-0 flex-col'>
          <EffortLegend />
          { gate(
            <EffortScatter
              accentId = { nowPlaying }
              points = { points }
              onSelect = { gameOpen }
            />,
            false,
          ) }
        </div>
      </ChartFrame>
    ),
    nightOwl: (
      <ChartFrame
        name = 'night-owl'
        note = 'the ring split by title, ordered by the hour each one peaked in'
        title = 'night owl'
        table = { gate(
          <ChartTable
            columns = { NIGHT_OWL_COLUMNS }
            rowKey = { (row) => row.name }
            rows = { nightOwl.rows }
          />,
        ) }>
        { gate(<NightOwl grid = { nightOwl } />) }
      </ChartFrame>
    ),
    platinum: (
      <ChartFrame
        name = 'platinum'
        note = 'hours played per platinum, quickest first · the hover carries the calendar span · titles whose playtime never matched are left out'
        title = 'time to platinum'
        controls = {
          <SegmentedControl
            label = 'time to platinum, sort order'
            name = 'platinum-sort'
            options = { PLATINUM_SORTS }
            value = { platinumSort }
            onChange = { setPlatinumSort }
          />
        }
        table = { gate(
          <ChartTable
            columns = { PLATINUM_COLUMNS }
            rowKey = { (run) => run.gameId }
            rows = { platinums }
          />,
        ) }>
        { gate(
          <BarRows
            accentId = { nowPlaying }
            axis = { platinumBars.axis }
            empty = 'no platinum has a matched playtime yet'
            label = 'Hours played to reach each platinum'
            rows = { platinumBars.bars }
            onSelect = { gameOpen }
          />,
        ) }
      </ChartFrame>
    ),
    progression: (
      <ChartFrame
        name = 'progression'
        note = 'trophies collected, stacked by grade · the band underneath is what each month alone brought'
        title = 'progression'
        table = { gate(
          <ChartTable
            columns = { PROGRESSION_COLUMNS }
            rowKey = { (month) => month.label }
            rows = { months }
          />,
        ) }>
        { gate(<TrophyProgression focusMonth = { focusMonth } months = { months } />) }
      </ChartFrame>
    ),
    rarity: (
      <ChartFrame
        name = 'rarity'
        note = "earned trophies by PSN's global earn rate — not PSNProfiles' member rate, so the tiers hold different numbers than that site shows"
        title = 'rarity'
        table = { gate(
          <ChartTable
            columns = { RARITY_COLUMNS }
            rowKey = { (tier) => tier.label }
            rows = { tiers }
          />,
        ) }>
        { gate(
          <BarRows
            axis = { rarityBars.axis }
            empty = 'no trophies in the archive yet'
            label = 'Earned trophies bucketed by global rarity'
            rows = { rarityBars.bars }
          />,
        ) }
      </ChartFrame>
    ),
    rarityDrift: (
      <ChartFrame
        name = 'rarity-drift'
        note = 'are your trophies getting rarer? · the median global earn rate of what you popped each month · the line pools three months, the dots are the single ones · a falling line means rarer'
        title = 'rarity drift'
        table = { gate(
          <ChartTable
            columns = { RARITY_DRIFT_COLUMNS }
            rowKey = { (month) => month.label }
            rows = { drift }
          />,
        ) }>
        { gate(<RarityDrift months = { drift } />) }
      </ChartFrame>
    ),
    streaks: (
      <ChartFrame
        name = 'streaks'
        note = { streakNote(streaks.current?.days ?? 0) }
        title = 'streaks'
        table = { gate(
          <ChartTable
            columns = { STREAK_COLUMNS }
            rowKey = { (run) => `${ run.start }-${ run.end }` }
            rows = { streaks.runs }
          />,
        ) }>
        { gate(
          <BarRows
            axis = { streakBars.axis }
            empty = 'no run of consecutive days yet'
            label = 'Longest runs of consecutive days with a trophy'
            rows = { streakBars.bars }
          />,
        ) }
      </ChartFrame>
    ),
    unfinished: (
      <ChartFrame
        name = 'unfinished'
        note = 'what is left to finish, nearest the platinum first · dormant means untouched for six months'
        title = 'unfinished'
        controls = {
          <SegmentedControl
            label = 'unfinished, sort order'
            name = 'unfinished-sort'
            options = { UNFINISHED_SORTS }
            value = { unfinishedSort }
            onChange = { setUnfinishedSort }
          />
        }
        table = { gate(
          <ChartTable
            columns = { UNFINISHED_COLUMNS }
            rowKey = { (row) => row.gameId }
            rows = { unfinished }
          />,
        ) }>
        { gate(
          <BarRows
            accentId = { nowPlaying }
            axis = { unfinishedBars.axis }
            empty = 'nothing left over — every title is finished'
            label = 'Titles with work left, ranked by how little is left'
            rows = { unfinishedBars.bars }
            onSelect = { gameOpen }
          />,
        ) }
      </ChartFrame>
    ),
  };

  /**
   * One entry per row, read top to bottom. A bare name is a whole row; a pair is
   * two columns; a nested pair stacks inside its own column. Reordering the
   * charts is a move inside LAYOUT — the markup above never shifts for it.
   */
  /** Only progression is scrolled to, so only it claims the ref. */
  const refFor = (name: string) =>
    name === 'progression' ? timelineRef : undefined;

  const rowListJSX = LAYOUT.map((row) => {
    const key = row.flat().join('-');

    if (row.length === 1) {
      const [ only ] = row;

      return (
        <div key = { key } ref = { refFor(only) } className = 'flex min-w-0'>
          { panel[ only as PanelName ] }
        </div>
      );
    }

    const cellListJSX = row.map((cell) => {
      const names = (Array.isArray(cell) ? cell : [ cell ]) as PanelName[];

      return (
        <div key = { names.join('-') } className = 'flex min-w-0 flex-col gap-4'>
          { names.map((name) => {
            // flex-1 on every panel in the column: that is what makes a stack of
            // two end level with the single tall panel beside it, and what lets
            // a five-bar chart grow into the height a ten-bar neighbour sets.
            return (
              <div
                key = { name }
                ref = { refFor(name) }
                className = 'flex min-h-0 flex-1'>
                { panel[ name ] }
              </div>
            );
          }) }
        </div>
      );
    });

    return (
      <div key = { key } className = 'grid gap-4 lg:grid-cols-2'>
        { cellListJSX }
      </div>
    );
  });

  return (
    <MotionConfig reducedMotion = 'user'>
      <main className = 'flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto'>
        <div className = 'flex flex-wrap items-center gap-3'>
          <span className = 'text-[12px] text-dim'>
            { archiveStatus(stats) }
            { (games.isRefetchError || stats.isRefetchError) &&
              ` · ${ REFRESH_FAILED }` }
          </span>
          { nowPlayingName ? (
            <span className = 'text-[12px] text-orange select-text'>
              { NOW_PLAYING_MARK } now playing · { nowPlayingName }
            </span>
          ) : null }

          { focusMonth && (
            <button
              className = 'cursor-pointer border border-orange px-2 py-0.5 text-[12px] text-orange'
              type = 'button'
              onClick = { () => {
                setFocusMonth(null);
                setFocusDay(null);
              } }>
              clear { focusMonth } marker ✕
            </button>
          ) }
        </div>

        <KpiStrip
          games = { gameList }
          isReady = { waitNote(true) === null }
          trophies = { trophies }
        />

        <div className = 'flex flex-col gap-4'>{ rowListJSX }</div>
      </main>
    </MotionConfig>
  );
};

/**
 * The chart order, and the only place it lives.
 *
 * A bare name is a full-width row · a pair is two columns · a nested pair
 * stacks inside its column, which is how the tall circadian ring sits beside
 * night owl and activity together.
 */
const LAYOUT = [
  [ 'effort', 'rarityDrift' ],
  [ 'circadian', [ 'nightOwl', 'activity' ]],
  [ 'progression' ],
  [ 'rarity', 'streaks' ],
  [ 'unfinished', 'platinum' ],
] as const satisfies readonly (readonly (PanelName | readonly PanelName[])[])[];

const Note = (props: { children: ReactNode }) => (
  <p className = 'grid h-40 place-items-center px-6 text-center text-[12px] text-dim'>
    { props.children }
  </p>
);

const archiveStatus = (stats: ReturnType<typeof useStats>) => {
  const archive = stats.data;
  if (!archive)
    return stats.isError ? 'could not read the archive' : 'reading…';

  const asOf = archiveAsOf(archive);
  if (!asOf || isArchiveEmpty(archive))
    return 'building the archive — reload in a moment';

  return `${ archive.trophies.length } trophies from ${ archive.games } titles · fresh as of ${ dayKey(new Date(asOf)) }`;
};

const streakNote = (current: number) =>
  current
    ? `longest runs of days with a trophy · you are ${ current } day${ current === 1 ? '' : 's' } into one right now`
    : 'longest runs of consecutive days with a trophy · no run is live today';

const effortNote = (hideUntouched: boolean) =>
  `hours played against completion · log scale · mark size is the trophy count${
    hideUntouched ? ' · titles with no trophy earned are hidden' : ''
  }`;

const EFFORT_COLUMNS: ChartColumn<EffortPoint>[] = [
  { cell: (point) => point.name, head: 'title' },
  {
    cell:      (point) => hoursFormat(point.hours),
    head:      'played',
    isNumeric: true,
  },
  {
    cell:      (point) => `${ point.earned }/${ point.trophies }`,
    head:      'trophies',
    isNumeric: true,
  },
  {
    cell:      (point) => `${ point.completion }%`,
    head:      'completion',
    isNumeric: true,
  },
  {
    cell:      (point) => (point.perTrophy ? hoursFormat(point.perTrophy) : '—'),
    head:      'per trophy',
    isNumeric: true,
  },
  { cell: (point) => (point.hasPlatinum ? '◆' : '—'), head: 'platinum' },
];

const CIRCADIAN_COLUMNS: ChartColumn<CircadianHour>[] = [
  { cell: (hour) => hourRangeFormat(hour), head: 'hour' },
  { cell: (hour) => String(hour.count), head: 'trophies', isNumeric: true },
  {
    cell:      (hour) => `${ hour.share.toFixed(1) }%`,
    head:      'share',
    isNumeric: true,
  },
  { cell: (hour) => hour.topGame ?? '—', head: 'top title' },
];

/**
 * The panel vocabulary, and the one source for it: `Record<PanelName, …>` makes
 * the map prove it builds every panel, and LAYOUT's `satisfies` makes the table
 * prove it only names real ones.
 */
type PanelName =
  | 'activity'
  | 'circadian'
  | 'effort'
  | 'nightOwl'
  | 'platinum'
  | 'progression'
  | 'rarity'
  | 'rarityDrift'
  | 'streaks'
  | 'unfinished';
