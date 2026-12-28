import type { Rect } from '../../layout/index.ts';
import type { Point, Size } from '@/geometry/view.ts';

/**
 * The line from what is open in the panel to its spot, in px of the window. It
 * leaves the panel at `start`, runs along the gap beside it, and always ends on
 * the spot, or, when that is out of sight, at the edge it lies behind, with an
 * arrow. Of all the ways there it takes the one that covers least of the screens:
 * round one that lies between where there is room, over it where there is none.
 */
export const leaderTo = ({
  screens,
  gap,
  others,
  sheet,
  spot,
  start,
  view,
}: LeaderInput): Leader => {
  const { arrow, ends } = endsOf({ gap, spot, start, view });
  const near = [ sheet, ...screens ].filter((one) => isSeen(one, gap, view));
  const things = others.filter((one) => isSeen(one, gap, view));
  // screens of a row share their edges, so many ways are one way
  const lanes = unique(
    [ ...near, ...things ].flatMap(({ h, y }) => [
      y - LANE_FAR,
      y - LANE_NEAR,
      y + h + LANE_NEAR,
    ]),
  ).filter((y) => y >= EDGE && y <= view.h - EDGE);
  const columns = unique(
    near.flatMap(({ w, x }) => [ x - LANE_NEAR, x + w + LANE_NEAR ]),
  ).filter((x) => x >= EDGE && x < gap - LANE_NEAR);
  const door = { x: gap, y: start.y };
  const all = [ start.y, ...lanes ];
  const plain = ends.flatMap(({ from, x, y }): Point[][] => {
    const end = { x, y };
    if (from === 'right')
      return [
        [ door, { x: gap, y }, end ],
        ...columns
          .filter((column) => column > x)
          .flatMap((column) =>
            all.map((lane) => [
              door,
              { x: gap, y: lane },
              { x: column, y: lane },
              { x: column, y },
              end,
            ]),
          ),
      ];
    // straight in where it comes from, or through a gap that opens onto the spot
    const into = [
      x,
      ...(arrow === undefined
        ? columns.filter((one) => one > spot.x && one < spot.x + spot.w)
        : []),
    ];

    return into.flatMap((column) =>
      lanesTo(from, y, all).map((lane) => [
        door,
        { x: gap, y: lane },
        { x: column, y: lane },
        { x: column, y },
      ]),
    );
  });
  const covers = {
    screens: near.filter((one) => one !== sheet),
    others:  things,
    sheet,
  };
  let best = cheapestOf(plain, covers, { cost: Infinity, way: [ door ] });
  const isOver = best.way.some((to, index) =>
    covers.screens.some(
      (one) => coveredBy(best.way[ index - 1 ] ?? to, to, one) > 0,
    ),
  );
  // one turn more may find a gap; they are many, so only then
  if (isOver)
    best = cheapestOf(
      ends.flatMap(({ from, x, y }): Point[][] =>
        from === 'right'
          ? []
          : lanesTo(from, y, all)
              .toSorted((one, other) => Math.abs(one - y) - Math.abs(other - y))
              .slice(0, NEAR_LANES)
              .flatMap((last) =>
                columns.flatMap((column) =>
                  all.map((lane) => [
                    door,
                    { x: gap, y: lane },
                    { x: column, y: lane },
                    { x: column, y: last },
                    { x, y: last },
                    { x, y },
                  ]),
                ),
              ),
      ),
      covers,
      best,
    );
  const points = withCutTurns([ start, ...best.way ]);
  const end = points.at(-1) ?? door;
  const art = [ sheet, ...screens ];

  return {
    arrow: arrow === undefined ? undefined : { angle: arrow, ...end },
    clear: pathOf(points, art, false),
    end,
    quiet: pathOf(points, art, true),
  };
};

/** the lanes on the side of the spot the line comes from */
const lanesTo = (from: End[ 'from' ], y: number, lanes: readonly number[]) =>
  lanes.filter((lane) => (from === 'above' ? lane <= y : lane >= y));

const cheapestOf = (
  ways: readonly (readonly Point[])[],
  covers: Pick<LeaderInput, 'screens' | 'others' | 'sheet'>,
  known: { cost: number; way: readonly Point[] },
) => {
  let best = known;

  for (const way of ways) {
    const cost = costOf(way, covers, best.cost);
    if (cost < best.cost) best = { cost, way };
  }

  return best;
};

/** px of the way, and the px it covers made dearer; past `most` it is no use to go on */
const costOf = (
  way: readonly Point[],
  { screens, others, sheet }: Pick<LeaderInput, 'screens' | 'others' | 'sheet'>,
  most: number,
) => {
  let cost = 0;

  for (let index = 1; index < way.length && cost < most; index += 1) {
    const [ from, to ] = [ way[ index - 1 ], way[ index ] ];
    if (!from || !to) break;
    const length = lengthOf(from, to);
    if (length === 0) continue;
    cost += length + TURN_COST + coveredBy(from, to, sheet) * OWN_COST;

    for (const rects of [ screens, others ])
      for (const rect of rects) cost += coveredBy(from, to, rect) * OTHER_COST;
  }

  return cost;
};

const unique = (places: readonly number[]) => [
  ...new Set(places.map(Math.round)),
];

/** where the line may end: on a side of the spot, or at the edge it lies behind */
const endsOf = ({
  gap,
  spot,
  start,
  view,
}: Pick<LeaderInput, 'gap' | 'spot' | 'start' | 'view'>) => {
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
  // it runs on under the panel, level with the lamp: the line is on it as soon as it is out
  if (right > gap && start.y >= spot.y && start.y <= bottom)
    return {
      arrow: undefined,
      ends:  [ { from: 'right', x: gap, y: start.y } satisfies End ],
    };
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

/** the parts of the line that lie on a screen, or the ones that do not */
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
      // a crumb of a pixel belongs to the piece before it
      const crumb = CRUMB / Math.max(lengthOf(from, to), CRUMB);
      const cuts = spans
        .flatMap(({ enters, leaves }) => [ enters, leaves ])
        .toSorted((one, other) => one - other)
        .reduce(
          (kept, cut) =>
            cut - (kept.at(-1) ?? 0) > crumb && 1 - cut > crumb
              ? [ ...kept, cut ]
              : kept,
          [ 0 ],
        )
        .concat(1);

      return cuts.slice(1).flatMap((leaves, at) => {
        const enters = cuts[ at ] ?? leaves;
        const middle = (enters + leaves) / 2;
        const isCovered = spans.some(
          (span) => span.enters <= middle && middle <= span.leaves,
        );
        if (isCovered !== isOnArt || lengthOf(from, to) < 0.01) return [];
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
/** px of a straight way that lie on a rect; asked thousands of times a move, so it makes nothing */
const coveredBy = (from: Point, to: Point, { h, w, x, y }: Rect) => {
  const across =
    Math.min(x + w, Math.max(from.x, to.x)) -
    Math.max(x, Math.min(from.x, to.x));
  const down =
    Math.min(y + h, Math.max(from.y, to.y)) -
    Math.max(y, Math.min(from.y, to.y));
  if (from.x === to.x)
    return from.x > x && from.x < x + w && down > 0 ? down : 0;

  return from.y > y && from.y < y + h && across > 0 ? across : 0;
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
/** beside a screen, and above the title that stands over it */
const LANE_NEAR = 8;
const LANE_FAR = 30;
/** from the spot's right end, when the line comes from above or below */
const INSET = 16;
/** the last turn is close to the spot, so this many of the nearest lanes are tried for it */
const NEAR_LANES = 4;
const CUT = 6;
const CRUMB = 0.2;
/** px of a longer way that one px over another screen, or over its own, is worth */
const OTHER_COST = 40;
const OWN_COST = 12;
const TURN_COST = 12;

interface End extends Point {
  from: 'above' | 'below' | 'right';
}

export interface Leader {
  /** the way it points on, when the spot is out of sight; an angle in radians */
  arrow: (Point & { angle: number }) | undefined;
  /** the svg path over the desk, and the one over screens */
  clear: string;
  end:   Point;
  quiet: string;
}

interface LeaderInput {
  /** the other screens */
  screens: readonly Rect[];
  /** the x the line runs down at, beside the panel */
  gap:     number;
  /** what else it should not cover: titles, the map, a button */
  others:  readonly Rect[];
  /** the screen the spot is on */
  sheet:   Rect;
  /** the outer edge of its ring */
  spot:    Rect;
  start:   Point;
  view:    Size;
}
