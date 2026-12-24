import type { Rect } from './arrows.ts';
import { GAPS, GRID, HIGHEST_COLUMN } from './place-parts.ts';

/**
 * The order a hand-changed drawing is read in, from the places its parts have: rows from left to right, or columns from
 * top to bottom. A drawing that was laid out reads as it was written, but for a few that look the same both ways.
 */
export const readOrder = (spots: readonly Spot[]): Order => {
  const across = lanesOf(spots);
  const down = lanesOf(spots.map(turned));

  // the layout goes on in a second column before one is so high, so these are rows of one part each
  const isTooHigh =
    down.rows.length === 1 &&
    Math.max(...spots.map(({ h, y }) => y + h)) -
      Math.min(...spots.map(({ y }) => y)) >
      HIGHEST_COLUMN;

  return !isTooHigh && isBetter(down, across)
    ? { flow: 'down', rows: down.rows }
    : { flow: 'across', rows: across.rows };
};

const lanesOf = (spots: readonly Spot[]): Read => {
  const lanes: { end: number; spots: Spot[]; start: number }[] = [];

  for (const spot of spots.toSorted((a, b) => a.y - b.y || a.x - b.x)) {
    const lane = lanes.at(-1);
    const end = spot.y + spot.h;
    if (
      lane &&
      2 * (Math.min(lane.end, end) - spot.y) >=
        Math.min(lane.end - lane.start, spot.h)
    ) {
      lane.spots.push(spot);
      lane.end = Math.max(lane.end, end);
    } else lanes.push({ end, spots: [ spot ], start: spot.y });
  }
  const rows = lanes.map((lane) =>
    lane.spots.toSorted((a, b) => a.x - b.x || a.y - b.y),
  );
  const sum = (count: (row: readonly Spot[]) => number) =>
    rows.reduce((all, row) => all + count(row), 0);

  const spans = lanes.map((lane) => ({
    end:   Math.max(...lane.spots.map(({ w, x }) => x + w)),
    start: Math.min(...lane.spots.map(({ x }) => x)),
  }));
  const start = Math.min(...spans.map((one) => one.start));
  const middle = (start + Math.max(...spans.map((one) => one.end))) / 2;

  return {
    // the layout leaves more room between two rows
    close: lanes.filter(
      (lane, index) =>
        index > 0 && lane.start - lanes[ index - 1 ]!.end < LEAST_GAP,
    ).length,
    // two of one row that stand over each other
    mixed: sum(
      (row) =>
        row.filter((spot, index) => {
          const before = row[ index - 1 ];

          return (
            before &&
            2 * (before.x + before.w - spot.x) > Math.min(before.w, spot.w)
          );
        }).length,
    ),
    // the layout puts a row in the middle, and at the edge beside a pinned part
    off: spans.filter(
      (one) =>
        Math.abs((one.start + one.end) / 2 - middle) > GRID &&
        one.start - start > GRID,
    ).length,
    rows:   rows.map((row) => row.map(({ id }) => id)),
    // the layout gives the parts of a row one height, and the sections of it one
    uneven: sum((row) =>
      [ true, false ].reduce(
        (all, is) =>
          all +
          Math.max(
            0,
            new Set(
              row.filter(({ isSection }) => isSection === is).map(({ h }) => h),
            ).size - 1,
          ),
        0,
      ),
    ),
  };
};

/** a little under the narrowest one, since a hand is not exact */
const LEAST_GAP = GAPS[ 0 ][ 0 ] - 8;

const isBetter = (one: Read, other: Read) =>
  (one.mixed - other.mixed ||
    one.uneven - other.uneven ||
    one.close - other.close ||
    one.off - other.off ||
    one.rows.length - other.rows.length) < 0;

const turned = ({ h, w, x, y, ...rest }: Spot): Spot => ({
  ...rest,
  h: w,
  w: h,
  x: y,
  y: x,
});

interface Spot extends Rect {
  id:        string;
  isSection: boolean;
}

export interface Order {
  flow: 'across' | 'down';
  /** columns, when it goes down */
  rows: string[][];
}

interface Read {
  close:  number;
  mixed:  number;
  off:    number;
  rows:   string[][];
  uneven: number;
}
