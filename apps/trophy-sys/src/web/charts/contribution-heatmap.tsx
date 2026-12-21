import { type MouseEvent as ReactMouseEvent, useRef } from 'react';
import { motion } from 'motion/react';
import { useTooltip } from '@visx/tooltip';

import type { ArchivedTrophy, Game, TrophyGrade } from '../../shared/types.ts';
import type { ChartColumn } from '../components/chart-frame.tsx';
import { ChartTooltip, TooltipLayer } from '../components/chart-tooltip.tsx';
import { CHART_INK, GRID_CELL, GRID_STEP } from '../helpers/chart-theme.ts';
import { dayKey, gameLookup, GRADE_ORDER } from '../helpers/stats.ts';

/** A year of columns — enough to hold a whole season's shape on one screen. */
const WEEKS = 53;
const WEEKDAYS = [ 'sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat' ] as const;

export const heatmapWeeks = (
  trophies: ArchivedTrophy[],
  games: Game[],
): HeatmapModel => {
  const byId = gameLookup(games);
  const byDay = new Map<string, HeatmapCell>();

  for (const trophy of trophies) {
    const date = new Date(trophy.at);
    const key = dayKey(date);
    const cell = byDay.get(key) ?? {
      count:   0,
      date:    key,
      games:   new Map<string, number>(),
      grades:  { bronze: 0, gold: 0, platinum: 0, silver: 0 },
      weekday: date.getDay(),
    };

    cell.count += 1;
    cell.grades[ trophy.grade ] += 1;
    const name = byId.get(trophy.gameId)?.name ?? trophy.gameId;
    cell.games.set(name, (cell.games.get(name) ?? 0) + 1);
    byDay.set(key, cell);
  }

  // The grid ends on the Saturday of this week, so the last column is whole and
  // today never sits in a half-drawn column.
  const end = new Date();
  end.setHours(0, 0, 0, 0);
  end.setDate(end.getDate() + (6 - end.getDay()));

  const columns: HeatmapCell[][] = [];

  for (let week = WEEKS - 1; week >= 0; week -= 1) {
    const column: HeatmapCell[] = [];

    for (let weekday = 0; weekday < 7; weekday += 1) {
      const date = new Date(end);
      date.setDate(end.getDate() - week * 7 - (6 - weekday));
      const key = dayKey(date);

      column.push(
        byDay.get(key) ?? {
          count:  0,
          date:   key,
          games:  new Map(),
          grades: { bronze: 0, gold: 0, platinum: 0, silver: 0 },
          weekday,
        },
      );
    }

    columns.push(column);
  }

  const shown = columns.flat();
  const total = shown.reduce((sum, cell) => sum + cell.count, 0);

  const weekdays = WEEKDAYS.map((label, index) => {
    const count = shown
      .filter((cell) => cell.weekday === index)
      .reduce((sum, cell) => sum + cell.count, 0);

    return { count, label, share: total ? (count / total) * 100 : 0 };
  });

  return { columns, total, weekdays };
};

export const ContributionHeatmap = (props: ContributionHeatmapProps) => {
  const tooltip = useTooltip<HeatmapCell>();
  const wrapRef = useRef<HTMLDivElement>(null);

  /**
   * The grid scales to fill its row, so an SVG coordinate is no longer a screen
   * pixel — the tooltip has to be anchored off the cell's real rect instead of
   * off `weekIndex * GRID_STEP`, or it drifts further with every column.
   */
  const anchorAt = (event: ReactMouseEvent<SVGRectElement>) => {
    const wrap = wrapRef.current?.getBoundingClientRect();
    const cell = event.currentTarget.getBoundingClientRect();
    if (!wrap) return { left: 0, top: 0 };

    return { left: cell.right - wrap.left, top: cell.top - wrap.top };
  };

  const gridWidth = props.model.columns.length * GRID_STEP;
  const marginX = LABEL_INSET + gridWidth + 18;
  const width = marginX + MARGIN_WIDTH + 30 + LABEL_INSET;
  const height = 7 * GRID_STEP + 26;
  const peak = Math.max(
    ...props.model.weekdays.map((weekday) => weekday.count),
    1,
  );

  const cellListJSX = props.model.columns.flatMap((column, weekIndex) =>
    column.map((cell) => {
      // An empty day is still a day, and "nothing happened here" is an answer
      // worth jumping the timeline to — so every cell selects, not just the
      // earned ones.
      const isPicked = cell.date === props.selected;

      return (
        // Pointer-only enhancement: the same numbers are in this chart's table
        // view, and the click only moves a marker on another chart.
        <motion.rect
          key = { cell.date }
          animate = {{ opacity: 1 }}
          className = 'cursor-pointer'
          fill = { cell.count ? CHART_INK.ring : CHART_INK.grid }
          fillOpacity = { cell.count ? shadeOf(cell.count) : 0.25 }
          height = { GRID_CELL }
          initial = {{ opacity: 0 }}
          // The pick reads as an outline, never as a shade: the fill already
          // encodes the count, so recolouring it would collide with the scale.
          stroke = { isPicked ? CHART_INK.pick : undefined }
          strokeWidth = { isPicked ? 1.5 : undefined }
          transition = {{ delay: weekIndex * 0.004, duration: 0.25 }}
          width = { GRID_CELL }
          x = { LABEL_INSET + weekIndex * GRID_STEP }
          y = { cell.weekday * GRID_STEP + LABEL_HEIGHT }
          onClick = { () => props.onSelect(cell.date) }
          onMouseEnter = { (event) => {
            const at = anchorAt(event);
            tooltip.showTooltip({
              tooltipData: cell,
              tooltipLeft: at.left,
              tooltipTop:  at.top,
            });
          } }
          onMouseLeave = { tooltip.hideTooltip }
        />
      );
    }),
  );

  const monthListJSX = props.model.columns.flatMap((column, weekIndex) => {
    const [ first ] = column;
    if (!first) return [];

    const date = new Date(first.date);
    // A label per month, printed on the column that opens it.
    if (date.getDate() > 7) return [];

    return [
      <text
        key = { first.date }
        fill = { CHART_INK.axis }
        fontSize = { 12 }
        x = { weekIndex * GRID_STEP + LABEL_INSET }
        y = { 8 }>
        { MONTHS[ date.getMonth() ] }
      </text>,
    ];
  });

  const marginListJSX = props.model.weekdays.map((weekday, index) => {
    return (
      <g key = { weekday.label }>
        <motion.rect
          animate = {{ scaleX: 1 }}
          fill = { CHART_INK.ring }
          fillOpacity = { 0.6 }
          height = { GRID_CELL }
          initial = {{ scaleX: 0 }}
          style = {{ transformBox: 'fill-box', transformOrigin: 'left' }}
          transition = {{ delay: 0.25 + index * 0.03, duration: 0.35 }}
          width = { Math.max((weekday.count / peak) * MARGIN_WIDTH, 1) }
          x = { marginX }
          y = { index * GRID_STEP + LABEL_HEIGHT }
        />
        <text
          dominantBaseline = 'middle'
          fill = { CHART_INK.axis }
          fontSize = { 12 }
          x = { marginX + MARGIN_WIDTH + 4 }
          y = { index * GRID_STEP + LABEL_HEIGHT + GRID_CELL / 2 }>
          { weekday.label }
        </text>
      </g>
    );
  });

  // overflow-y-hidden is load-bearing: `overflow-x: auto` makes the browser
  // compute overflow-y as auto too, so the grid grew a second, vertical
  // scrollbar the moment the panel body stopped being taller than it.
  return (
    <div
      ref = { wrapRef }
      className = 'relative w-full overflow-x-auto overflow-y-hidden py-1'>
      { /* aria-label rather than <title>: a <title> child is what browsers
          render as their own native tooltip on hover. */ }
      { /* Real pixels, no viewBox. A viewBox once filled a full-row panel, but
          this grid moved into a half-row column and the same rule then *shrank*
          it — 799 units squeezed into 686px drew every 11px cell at 9.44px,
          one panel away from the night owl's crisp 11px. A year of days has an
          honest width; when the column is narrower than that it scrolls, which
          is what the wrapper is for. */ }
      <svg
        aria-label = 'Trophies earned per day over the last year, plus a weekday total for each row'
        className = 'block'
        height = { height }
        role = 'img'
        width = { width }>
        { monthListJSX }
        { cellListJSX }
        { marginListJSX }
      </svg>

      { tooltip.tooltipOpen && tooltip.tooltipData && (
        <TooltipLayer left = { tooltip.tooltipLeft } top = { tooltip.tooltipTop }>
          <ChartTooltip
            note = { gameNames(tooltip.tooltipData) }
            title = { tooltip.tooltipData.date }
            rows = { [
              { label: 'trophies', value: String(tooltip.tooltipData.count) },
              { label: 'grades', value: gradeNames(tooltip.tooltipData) },
            ] }
          />
        </TooltipLayer>
      ) }
    </div>
  );
};

const LABEL_HEIGHT = 12;
const MARGIN_WIDTH = 46;
/** Matches bar-rows and night owl: one inset for every label column. */
const LABEL_INSET = 8;

const MONTHS = [
  'jan',
  'feb',
  'mar',
  'apr',
  'may',
  'jun',
  'jul',
  'aug',
  'sep',
  'oct',
  'nov',
  'dec',
] as const;

/**
 * One hue, four steps — a magnitude scale, so it never becomes a second
 * categorical palette. The cut points are trophy counts, not quantiles: a day
 * with eleven trophies is a different kind of day from one with two, and fixed
 * cuts keep that reading stable as the window slides.
 */
const shadeOf = (count: number) => {
  if (count >= 11) return 1;
  if (count >= 6) return 0.75;
  if (count >= 3) return 0.5;

  return 0.3;
};

const gameNames = (cell: HeatmapCell) =>
  cell.count ? [ ...cell.games.keys() ].slice(0, 3).join(', ') : 'nothing earned';

const gradeNames = (cell: HeatmapCell) => {
  const parts = GRADE_ORDER.map((grade) =>
    cell.grades[ grade ] ? `${ cell.grades[ grade ] }${ grade[ 0 ] }` : null,
  ).filter((part) => part !== null);

  return parts.length ? parts.join(' ') : '—';
};

export const WEEKDAY_COLUMNS: ChartColumn<WeekdayTotal>[] = [
  { cell: (weekday) => weekday.label, head: 'weekday' },
  {
    cell:      (weekday) => String(weekday.count),
    head:      'trophies',
    isNumeric: true,
  },
  {
    cell:      (weekday) => `${ weekday.share.toFixed(1) }%`,
    head:      'share',
    isNumeric: true,
  },
];

export interface HeatmapCell {
  count:   number;
  /** Local calendar day, `YYYY-MM-DD`. */
  date:    string;
  /** Titles that popped a trophy that day, with how many each. */
  games:   Map<string, number>;
  grades:  Record<TrophyGrade, number>;
  weekday: number;
}

export interface WeekdayTotal {
  count: number;
  label: string;
  share: number;
}

export interface HeatmapModel {
  /** One entry per week, oldest first, each holding seven days. */
  columns:  HeatmapCell[][];
  total:    number;
  weekdays: WeekdayTotal[];
}

interface ContributionHeatmapProps {
  model:    HeatmapModel;
  /** Called with a `YYYY-MM-DD` when any day is clicked, empty ones included. */
  onSelect: (date: string) => void;
  /** The `YYYY-MM-DD` currently pinned, outlined so the pick stays visible. */
  selected: string | null;
}
