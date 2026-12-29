import {
  isArrow,
  isLoose,
  isPlaced,
  kindOf,
  placeOf,
  readLoose,
} from '../wire/index.ts';
import type { BlueprintPart as Part } from '../wire/index.ts';

/** where the parts of a drawing stand, and the way an arrow takes with nothing between its two ends */

/** every part but the arrows, on the blueprint's own ground */
export const rectsOf = (parts: Parts): ReadonlyMap<string, Rect> =>
  new Map(
    [ ...parts ].flatMap(([ id, part ]) => {
      if (!isPlaced(part)) return [];
      const [ x, y ] = placeOf(parts, id);
      const [ w, h ] = part.size;

      return [ [ id, { h, w, x, y }] as const ];
    }),
  );

/** where an arrow ends: the part, or for an end that goes nowhere yet a spot of no size. None once the part or its section is gone */
export const endRect = (
  rects: ReadonlyMap<string, Rect>,
  end: string,
): Rect | undefined => {
  const loose = readLoose(end);
  // a few of them alone, for a way in his hand, bring that spot along
  if (!loose || rects.has(end)) return rects.get(end);
  const around = loose.in === undefined ? { x: 0, y: 0 } : rects.get(loose.in);

  return (
    around && {
      h: 0,
      w: 0,
      x: around.x + loose.at[ 0 ],
      y: around.y + loose.at[ 1 ],
    }
  );
};

/** a circle's side has one point on its edge, and so has a pill's end and a spot */
export const isRound = (parts: Parts, id: string) => {
  const part = parts.get(id);

  return (
    isLoose(id) ||
    kindOf(id) === 'circle' ||
    (part !== undefined && 'look' in part && part.look === 'pill')
  );
};

/** the corners of a line between two sides that face each other */
export const cornersOf = ({ from, to }: ArrowEnds): Point[] => {
  const isAcross = from.side === 'left' || from.side === 'right';
  const sign = from.side === 'right' || from.side === 'bottom' ? 1 : -1;
  const [ a, b ] = isAcross ? [ from.x, to.x ] : [ from.y, to.y ];
  const room = (b - a) * sign;
  const way = sign * (room > 0 ? Math.min(STUB, room / 2) : STUB);
  const [ c, d ] = isAcross ? [ from.y, to.y ] : [ from.x, to.x ];
  const start = a + way;
  const end = b - way;
  const half = (start + end) / 2;
  // the sides look away from each other: the line turns back between them
  const turns: [number, number][] =
    room > 0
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
/** a line leaves a part straight for so long */
const STUB = 20;

/** where an arrow starts and ends: on the two sides with the most room between them, in one straight line when both reach it */
export const endsOf = (one: End, other: End, spread: number): ArrowEnds =>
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
  // the arrows of one pair count from the same line, whichever way each runs
  const inOrder =
    spread === 0
      ? [ small, one, other ]
      : [ one, other ].toSorted(
          (a, b) => a.reach - b.reach || a.middle - b.middle,
        );
  const straight = inOrder.find(({ middle }) =>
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
export const GAP = 20;
/** a box's corners are round, and no arrow ends on one */
export const CORNER = 18;

/** arrows that join the same two parts run beside each other: how far each one is from the middle, in steps */
export const spreadsOf = (parts: Parts): ReadonlyMap<string, number> => {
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

interface ArrowEnds {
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

export interface Point {
  x: number;
  y: number;
}
