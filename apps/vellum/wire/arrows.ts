import { isArrow, isPlaced, kindOf, placeOf } from './canvas.ts';
import type { Part } from './canvas.ts';

/** where the parts of a drawing stand and how its arrows run: the page draws them so, and the command tells of a line nobody can follow */

/** every part but the arrows, on the canvas's own ground; the smallest are drawn large enough to be seen and hit */
export const rectsOf = (parts: Parts): ReadonlyMap<string, Rect> =>
  new Map(
    [ ...parts ].flatMap(([ id, part ]) => {
      if (!isPlaced(part)) return [];
      const [ x, y ] = placeOf(parts, id);
      const [ w, h ] = part.size;

      return [
        [ id, { h: Math.max(SEEN, h), w: Math.max(SEEN, w), x, y }] as const,
      ];
    }),
  );

const SEEN = 24;

/** every arrow whose two ends are there, and where it runs */
export const arrowsOf = (
  parts: Parts,
  rects: ReadonlyMap<string, Rect>,
): ReadonlyMap<string, ArrowRun> => {
  const spreads = spreadsOf(parts);

  return new Map(
    [ ...parts ].flatMap(([ id, arrow ]) => {
      if (!isArrow(arrow)) return [];
      const from = rects.get(arrow.from);
      const to = rects.get(arrow.to);
      if (!from || !to) return [];
      const spread = spreads.get(id) ?? 0;
      const ends = endsOf(
        { ...from, isRound: isRound(parts, arrow.from) },
        { ...to, isRound: isRound(parts, arrow.to) },
        spread,
      );

      return [ [ id, { ends, spread }] as const ];
    }),
  );
};

/** a circle's side has one point on its edge, and so has a pill's end */
const isRound = (parts: Parts, id: string) => {
  const part = parts.get(id);

  return (
    kindOf(id) === 'circle' ||
    (part !== undefined && 'look' in part && part.look === 'pill')
  );
};

/** the corners of an arrow's line, as `getSmoothStepPath` of the library draws it between two sides that face each other */
export const cornersOf = ({ from, to }: ArrowEnds): Point[] => {
  const isAcross = from.side === 'left' || from.side === 'right';
  const way = from.side === 'right' || from.side === 'bottom' ? STUB : -STUB;
  const [ a, b ] = isAcross ? [ from.x, to.x ] : [ from.y, to.y ];
  const [ c, d ] = isAcross ? [ from.y, to.y ] : [ from.x, to.x ];
  const start = a + way;
  const end = b - way;
  const half = (start + end) / 2;
  // with no room for both stubs the line turns back between them
  const turns: [number, number][] =
    (end - start) * way > 0
      ? [
          [ half, c ],
          [ half, d ],
        ]
      : [
          [ start, (c + d) / 2 ],
          [ end, (c + d) / 2 ],
        ];

  return [[ a, c ], [ start, c ], ...turns, [ end, d ], [ b, d ]].map(
    ([ along = 0, across = 0 ]) =>
      isAcross ? { x: along, y: across } : { x: across, y: along },
  );
};
/** the library's own: a line leaves a part straight for so long */
const STUB = 20;

/**
 * The arrows that read wrong: one that runs behind a part it does not join, and one that lies on another for a
 * stretch. A section is drawn under every arrow. Arrows that leave one part together, or come to one together, read as a fork.
 */
export const tanglesOf = (parts: Parts): ReadonlyMap<string, Tangle> => {
  const rects = rectsOf(parts);
  const solid = [ ...rects ].filter(([ id ]) => kindOf(id) !== 'section');
  const runs = [ ...arrowsOf(parts, rects) ].flatMap(([ id, { ends }]) => {
    const arrow = parts.get(id);

    return arrow && isArrow(arrow)
      ? [{ arrow, id, pieces: piecesOf(cornersOf(ends)) }]
      : [];
  });

  return new Map(
    runs.flatMap(({ arrow, id, pieces }) => {
      const behind = solid
        .filter(
          ([ part, rect ]) =>
            part !== arrow.from &&
            part !== arrow.to &&
            pieces.some((piece) => isUnder(piece, rect)),
        )
        .map(([ part ]) => part);
      const along = runs
        .filter(
          (other) =>
            other.id !== id &&
            other.arrow.from !== arrow.from &&
            other.arrow.to !== arrow.to &&
            pieces.some((piece) =>
              other.pieces.some((one) => isAlong(piece, one)),
            ),
        )
        .map((other) => other.id);

      return behind.length + along.length > 0
        ? [ [ id, { along, behind }] as const ]
        : [];
    }),
  );
};

/** each straight piece as a rect with no width */
const piecesOf = (corners: readonly Point[]): Rect[] =>
  corners.slice(1).map((to, index) => {
    const from = corners[ index ] ?? to;

    return {
      h: Math.abs(to.y - from.y),
      w: Math.abs(to.x - from.x),
      x: Math.min(from.x, to.x),
      y: Math.min(from.y, to.y),
    };
  });

/** a line that only touches an edge is beside the part */
const isUnder = (piece: Rect, { h, w, x, y }: Rect) =>
  piece.x < x + w &&
  piece.x + piece.w > x &&
  piece.y < y + h &&
  piece.y + piece.h > y;

const isAlong = (one: Rect, other: Rect) => {
  const wide =
    Math.min(one.x + one.w, other.x + other.w) - Math.max(one.x, other.x);
  const high =
    Math.min(one.y + one.h, other.y + other.h) - Math.max(one.y, other.y);

  return (
    (one.h === 0 && other.h === 0 && wide > STRETCH && -high < APART) ||
    (one.w === 0 && other.w === 0 && high > STRETCH && -wide < APART)
  );
};
/** two lines nearer than this read as one, once they run together for longer than a crossing does */
const APART = 6;
const STRETCH = 12;

/** where an arrow starts and ends: on the two sides with the most room between them, in one straight line when both reach it */
const endsOf = (one: End, other: End, spread: number): ArrowEnds =>
  endsBetween(edgeToward(one, other), edgeToward(other, one), spread);

/** a section joined to a part in it: the arrow runs inside, from the nearest edge that leaves it room */
const edgeToward = (outer: End, inner: End): End => {
  const left = inner.x - outer.x;
  const top = inner.y - outer.y;
  const right = outer.x + outer.w - (inner.x + inner.w);
  const bottom = outer.y + outer.h - (inner.y + inner.h);
  const gaps = [ left, top, right, bottom ].toSorted((a, b) => a - b);
  if (gaps.some((gap) => gap < 0)) return outer;
  const near = gaps.find((gap) => gap >= ROOM) ?? gaps.at(-1);
  if (near === left) return { ...outer, w: 0 };
  if (near === right) return { ...outer, w: 0, x: outer.x + outer.w };
  if (near === top) return { ...outer, h: 0 };

  return { ...outer, h: 0, y: outer.y + outer.h };
};

/** an arrow shorter than this is all head */
const ROOM = 24;

const endsBetween = (from: End, to: End, spread: number): ArrowEnds => {
  const right = to.x - (from.x + from.w);
  const left = from.x - (to.x + to.w);
  const down = to.y - (from.y + from.h);
  const up = from.y - (to.y + to.h);
  const most = Math.max(right, left, down, up);
  const [ a, b ]: [Side, Side] =
    most === right
      ? [ 'right', 'left' ]
      : most === left
        ? [ 'left', 'right' ]
        : most === down
          ? [ 'bottom', 'top' ]
          : [ 'top', 'bottom' ];
  const isAcross = most === right || most === left;
  const [ one, other ] = [ from, to ].map(({ h, isRound, w, x, y }) => ({
    isRound,
    middle: isAcross ? y + h / 2 : x + w / 2,
    // its corners are round, and no arrow ends on one
    reach:  (isAcross ? h : w) / 2 - CORNER,
  })) as [Line, Line];
  const small = one.reach < other.reach ? one : other;
  const straight = [ small, one, other ].find(({ middle }) =>
    [ one, other ].every(
      (end) => Math.abs(end.middle - middle) <= (end.isRound ? 0 : end.reach),
    ),
  )?.middle;
  // on a small part the arrows of one pair still end on it
  const reach = Math.max(0, small.reach);
  const by = Math.max(-reach, Math.min(reach, spread * GAP));
  const spotOn = ({ h, w, x, y }: End, side: Side, middle: number): Spot =>
    isAcross
      ? { side, x: side === 'right' ? x + w : x, y: middle + by }
      : { side, x: middle + by, y: side === 'bottom' ? y + h : y };

  return {
    from: spotOn(from, a, straight ?? one.middle),
    to:   spotOn(to, b, straight ?? other.middle),
  };
};
/** between two arrows that join the same two parts */
const GAP = 20;
const CORNER = 18;

/** arrows that join the same two parts run beside each other: how far each one is from the middle, in steps */
const spreadsOf = (parts: Parts): ReadonlyMap<string, number> => {
  const pairs = new Map<string, string[]>();

  for (const [ id, part ] of parts) {
    if (!isArrow(part)) continue;
    const pair = [ part.from, part.to ].toSorted().join(' ');
    pairs.set(pair, [ ...(pairs.get(pair) ?? []), id ]);
  }

  return new Map(
    [ ...pairs.values() ].flatMap((ids) =>
      ids.map((id, index) => [ id, index - (ids.length - 1) / 2 ] as const),
    ),
  );
};

type Side = 'bottom' | 'left' | 'right' | 'top';

interface Spot {
  side: Side;
  x:    number;
  y:    number;
}
export interface ArrowEnds {
  from: Spot;
  to:   Spot;
}

interface End extends Rect {
  /** only the middle of a side is on its edge */
  isRound: boolean;
}

interface Line {
  isRound: boolean;
  middle:  number;
  reach:   number;
}

type Parts = ReadonlyMap<string, Part>;

export interface Rect {
  h: number;
  w: number;
  x: number;
  y: number;
}

interface Point {
  x: number;
  y: number;
}
export interface ArrowRun {
  ends:   ArrowEnds;
  /** how far from the middle of its pair, in steps */
  spread: number;
}
export interface Tangle {
  /** the arrows it lies on for a stretch */
  along:  string[];
  /** the parts it runs behind */
  behind: string[];
}
