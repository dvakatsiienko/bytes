import type { Point, Rect, Size } from '@/geometry/view.ts';

/**
 * The line from what is open in the panel to its spot, in px of the window. It
 * leaves the panel at `start`, runs along the gap beside it, and always ends on
 * the spot, or, when that is out of sight, at the edge it lies behind, with an
 * arrow. Of all the ways there it takes the one that covers least of the boards:
 * round one that lies between where there is room, over it where there is none.
 */
export const leaderTo = ({
  boards,
  gap,
  others,
  sheet,
  spot,
  start,
  view,
}: LeaderInput): Leader => {
  const { arrow, ends } = endsOf(spot, gap, view);
  const avoided = [ ...boards, ...others ].filter((one) =>
    isSeen(one, gap, view),
  );
  const lanes = [ sheet, ...avoided ]
    .flatMap(({ h, y }) => [ y - LANE_FAR, y - LANE_NEAR, y + h + LANE_NEAR ])
    .filter((y) => y >= EDGE && y <= view.h - EDGE);
  const columns = [ sheet, ...avoided ]
    .map(({ w, x }) => x + w + LANE_NEAR)
    .filter((x) => x < gap - LANE_NEAR);
  const door = { x: gap, y: start.y };
  const ways = ends.flatMap(({ from, x, y }) => {
    const end = { x, y };
    if (from === 'right')
      return [
        [ door, { x: gap, y }, end ],
        ...columns
          .filter((column) => column > x)
          .flatMap((column) =>
            [ start.y, ...lanes ].map((lane) => [
              door,
              { x: gap, y: lane },
              { x: column, y: lane },
              { x: column, y },
              end,
            ]),
          ),
      ];

    return [ start.y, ...lanes ]
      .filter((lane) => (from === 'above' ? lane <= y : lane >= y))
      .map((lane) => [ door, { x: gap, y: lane }, { x, y: lane }, end ]);
  });
  const costOf = (way: readonly Point[]) =>
    way.slice(1).reduce((sum, point, index) => {
      const before = way[ index ] ?? point;
      const length = lengthOf(before, point);
      const over = (rects: readonly Rect[]) =>
        rects.reduce(
          (all, rect) => all + length * shareOf(before, point, rect),
          0,
        );

      return (
        sum +
        length +
        (length > 0 ? TURN_COST : 0) +
        over(boards) * OTHER_COST +
        over(others) * OTHER_COST +
        over([ sheet ]) * OWN_COST
      );
    }, 0);
  const [ first, ...rest ] = ways;
  const best = rest.reduce(
    (cheapest, way) => {
      const cost = costOf(way);

      return cost < cheapest.cost ? { cost, way } : cheapest;
    },
    { cost: first ? costOf(first) : Infinity, way: first ?? [ door ] },
  ).way;
  const points = withCutTurns([ start, ...best ]);
  const end = points.at(-1) ?? door;
  const art = [ sheet, ...boards ];

  return {
    arrow: arrow === undefined ? undefined : { angle: arrow, ...end },
    clear: pathOf(points, art, false),
    end,
    quiet: pathOf(points, art, true),
  };
};

/** where the line may end: on a side of the spot, or at the edge it lies behind */
const endsOf = (spot: Rect, gap: number, view: Size) => {
  const right = spot.x + spot.w;
  const bottom = spot.y + spot.h;
  const isOut =
    right < EDGE || spot.x > gap || bottom < EDGE || spot.y > view.h - EDGE;
  if (isOut) {
    const middle = { x: spot.x + spot.w / 2, y: spot.y + spot.h / 2 };
    const x = clamp(middle.x, EDGE, gap);
    const y = clamp(middle.y, EDGE, view.h - EDGE);

    return {
      arrow: Math.atan2(middle.y - y, middle.x - x),
      ends:  [
        { from: 'right', x, y },
        ...(y === EDGE ? [ { from: 'below', x, y } as const ] : []),
        ...(y === view.h - EDGE ? [ { from: 'above', x, y } as const ] : []),
      ] satisfies End[],
    };
  }
  // the part of it he sees, and near its right end: the line comes from there
  const x = clamp(
    right - Math.min(INSET, spot.w / 2),
    Math.max(EDGE, spot.x),
    gap,
  );
  const y = (Math.max(spot.y, EDGE) + Math.min(bottom, view.h - EDGE)) / 2;
  const ends: End[] = [];
  if (right <= gap) ends.push({ from: 'right', x: right, y });
  if (spot.y >= EDGE) ends.push({ from: 'above', x, y: spot.y });
  if (bottom <= view.h - EDGE) ends.push({ from: 'below', x, y: bottom });
  // it fills the window from top to bottom and runs on under the panel: the line is on it already
  if (ends.length === 0) ends.push({ from: 'right', x: gap, y });

  return { arrow: undefined, ends };
};

/** each turn cut by a short slope */
const withCutTurns = (way: readonly Point[]) => {
  const points = way.filter((point, index) => {
    const before = way[ index - 1 ];

    return !before || lengthOf(before, point) > 0.01;
  });

  return points.flatMap((point, index) => {
    const before = points[ index - 1 ];
    const after = points[ index + 1 ];
    if (!before || !after) return [ point ];
    const cut = Math.min(
      CUT,
      lengthOf(before, point) / 2,
      lengthOf(point, after) / 2,
    );

    return [ towards(point, before, cut), towards(point, after, cut) ];
  });
};

/** the parts of the line that lie on a board, or the ones that do not */
const pathOf = (
  points: readonly Point[],
  art: readonly Rect[],
  isOnArt: boolean,
) =>
  points
    .slice(1)
    .flatMap((to, index) => {
      const from = points[ index ] ?? to;
      const spans = art
        .flatMap((rect) => spanOf(from, to, rect) ?? [])
        .toSorted((one, other) => one.enters - other.enters);
      const cuts = [
        ...new Set([
          0,
          1,
          ...spans.flatMap(({ enters, leaves }) => [ enters, leaves ]),
        ]),
      ].toSorted((one, other) => one - other);

      return cuts.slice(1).flatMap((leaves, at) => {
        const enters = cuts[ at ] ?? leaves;
        const middle = (enters + leaves) / 2;
        const isCovered = spans.some(
          (span) => span.enters <= middle && middle <= span.leaves,
        );
        if (isCovered !== isOnArt) return [];
        const one = between(from, to, enters);
        const other = between(from, to, leaves);

        return [ `M${ one.x } ${ one.y }L${ other.x } ${ other.y }` ];
      });
    })
    .join('');

/** where along the way from one point to the other a rect begins and ends, 0 to 1 */
const spanOf = (from: Point, to: Point, { h, w, x, y }: Rect) => {
  let enters = 0;
  let leaves = 1;

  for (const [ start, move, low, high ] of [
    [ from.x, to.x - from.x, x, x + w ],
    [ from.y, to.y - from.y, y, y + h ],
  ] as const) {
    if (move === 0) {
      if (start <= low || start >= high) return undefined;
      continue;
    }
    const one = (low - start) / move;
    const other = (high - start) / move;
    enters = Math.max(enters, Math.min(one, other));
    leaves = Math.min(leaves, Math.max(one, other));
  }

  return enters < leaves ? { enters, leaves } : undefined;
};
const shareOf = (from: Point, to: Point, rect: Rect) => {
  const span = spanOf(from, to, rect);

  return span ? span.leaves - span.enters : 0;
};

const between = (from: Point, to: Point, share: number) => ({
  x: from.x + (to.x - from.x) * share,
  y: from.y + (to.y - from.y) * share,
});
const lengthOf = (one: Point, other: Point) =>
  Math.hypot(other.x - one.x, other.y - one.y);
const towards = (from: Point, to: Point, by: number) =>
  between(from, to, by / lengthOf(from, to));
const clamp = (value: number, low: number, high: number) =>
  Math.min(high, Math.max(low, value));
const isSeen = ({ h, w, x, y }: Rect, right: number, view: Size) =>
  x < right && x + w > 0 && y < view.h && y + h > 0;

/** nearer to the window's edge than this the line does not go, in px */
const EDGE = 12;
/** beside a board, and above the title that stands over it */
const LANE_NEAR = 8;
const LANE_FAR = 30;
/** from the spot's right end, when the line comes from above or below */
const INSET = 16;
const CUT = 6;
/** px of a longer way that one px over another board, or over its own, is worth */
const OTHER_COST = 40;
const OWN_COST = 12;
const TURN_COST = 12;

interface End extends Point {
  from: 'above' | 'below' | 'right';
}

export interface Leader {
  /** the way it points on, when the spot is out of sight; an angle in radians */
  arrow: (Point & { angle: number }) | undefined;
  /** the svg path over the desk, and the one over boards */
  clear: string;
  end:   Point;
  quiet: string;
}

interface LeaderInput {
  /** the other boards */
  boards: readonly Rect[];
  /** the x the line runs down at, beside the panel */
  gap:    number;
  /** what else it should not cover: titles, the map, a button */
  others: readonly Rect[];
  /** the board the spot is on */
  sheet:  Rect;
  /** the outer edge of its ring */
  spot:   Rect;
  start:  Point;
  view:   Size;
}
