import type { CanvasPart } from '../../wire/index.ts';
import { isArrow, isPlaced, kindOf, placeOf } from '../../wire/index.ts';
import type { Rect } from '@/geometry';

/** where the parts of a drawing stand and how its arrows run, as plain functions */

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

/** how many sections a part sits in: it is drawn over each of them */
export const depthOf = (parts: Parts, id: string) => {
  let depth = 0;

  for (let part = parts.get(id); isPlaced(part) && part.in !== undefined;) {
    depth += 1;
    part = parts.get(part.in);
  }

  return depth;
};

/** where an arrow starts and ends: on the two sides with the most room between them, in one straight line when both reach it */
export const endsOf = (one: End, other: End, spread: number): Ends =>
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

const endsBetween = (from: End, to: End, spread: number): Ends => {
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

/** where an arrow's words go: beside its middle, so the line itself stays whole */
export const wordsAt = ({ from, to }: Ends, spread: number): WordsPlace => {
  const isAcross = from.side === 'left' || from.side === 'right';
  const wide = Math.abs(to.x - from.x);
  const high = Math.abs(to.y - from.y);
  const x = (from.x + to.x) / 2;
  const y = (from.y + to.y) / 2;
  // over the higher end of a small step, under the lower one
  const off = high < JOG ? high / 2 : 0;
  // the piece in the middle stands upright
  if (isAcross ? high >= JOG : wide < JOG)
    return { side: spread < 0 ? 'left' : 'right', width: 160, x, y };

  return {
    side:  spread > 0 ? 'below' : 'above',
    width: Math.max(48, isAcross ? wide - 8 : 160),
    x,
    y:     spread > 0 ? y + off : y - off,
  };
};
/** a step in a line smaller than this is no piece of its own */
const JOG = 32;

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

/** the part an arrow key leads to: the nearest one past that edge, the straight way before the slanted one */
export const partBeside = (
  rects: ReadonlyMap<string, Rect>,
  id: string,
  way: Way,
) => {
  const here = rects.get(id);
  if (!here) return undefined;
  let found: string | undefined;
  let least = Number.POSITIVE_INFINITY;

  for (const [ other, rect ] of rects) {
    const [ ahead, aside, off ] = aheadOf(here, rect, way);
    if (other === id || ahead < 0) continue;
    const far = ahead + 2 * Math.max(0, aside) + off / 1000;
    if (far < least) {
      least = far;
      found = other;
    }
  }

  return found;
};

/** how far past the edge the other begins, how far off the line it lies, and how far apart the two middles are across it */
const aheadOf = (here: Rect, other: Rect, way: Way) => {
  const across =
    way === 'ArrowLeft' || way === 'ArrowRight'
      ? ([ here.y, here.h, other.y, other.h ] as const)
      : ([ here.x, here.w, other.x, other.w ] as const);
  const [ start, size, otherStart, otherSize ] = across;
  const aside = Math.max(
    otherStart - (start + size),
    start - (otherStart + otherSize),
  );
  const off = Math.abs(start + size / 2 - (otherStart + otherSize / 2));
  const ahead = {
    ArrowDown:  other.y - (here.y + here.h),
    ArrowLeft:  here.x - (other.x + other.w),
    ArrowRight: other.x - (here.x + here.w),
    ArrowUp:    here.y - (other.y + other.h),
  }[ way ];

  return [ ahead, aside, off ] as const;
};

/** the outermost part whose middle is nearest to a point */
export const partNear = (
  parts: Parts,
  rects: ReadonlyMap<string, Rect>,
  point: { x: number; y: number },
  section?: string,
) => {
  const far = ({ h, w, x, y }: Rect) =>
    Math.hypot(x + w / 2 - point.x, y + h / 2 - point.y);

  return [ ...rects ]
    .filter(([ id ]) => {
      const part = parts.get(id);

      return isPlaced(part) && part.in === section;
    })
    .toSorted(([ , a ], [ , b ]) => far(a) - far(b))[ 0 ]?.[ 0 ];
};

/** a part as a person calls it */
export const nameOf = (parts: Parts, id: string) => {
  const part = parts.get(id);
  if (!part) return id;

  return isArrow(part)
    ? `${ id }, arrow from ${ part.from } to ${ part.to }${ part.text ? `: ${ part.text }` : '' }`
    : `${ id }, ${ kindOf(id) }: ${ part.text }`;
};

export type Parts = ReadonlyMap<string, CanvasPart>;
export type Way = 'ArrowDown' | 'ArrowLeft' | 'ArrowRight' | 'ArrowUp';
type Side = 'bottom' | 'left' | 'right' | 'top';

interface Spot {
  side: Side;
  x:    number;
  y:    number;
}
export interface Ends {
  from: Spot;
  to:   Spot;
}
export interface End extends Rect {
  /** only the middle of a side is on its edge */
  isRound: boolean;
}

interface Line {
  isRound: boolean;
  middle:  number;
  reach:   number;
}
export interface WordsPlace {
  side:  'above' | 'below' | 'left' | 'right';
  /** they wrap at this, in canvas px */
  width: number;
  x:     number;
  y:     number;
}
