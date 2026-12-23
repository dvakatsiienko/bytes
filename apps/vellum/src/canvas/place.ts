import type { ArrowEnds, CanvasPart } from '../../wire/index.ts';
import { isArrow, isPlaced, kindOf } from '../../wire/index.ts';
import type { Rect } from '@/geometry';

/** how deep a part lies, where an arrow's words go and which part a key leads to, as plain functions */

/** how many sections a part sits in: it is drawn over each of them */
export const depthOf = (parts: Parts, id: string) => {
  let depth = 0;

  for (let part = parts.get(id); isPlaced(part) && part.in !== undefined;) {
    depth += 1;
    part = parts.get(part.in);
  }

  return depth;
};

/** where an arrow's words go: beside its middle, so the line itself stays whole */
export const wordsAt = (
  { from, to }: ArrowEnds,
  spread: number,
): WordsPlace => {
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
export interface WordsPlace {
  side:  'above' | 'below' | 'left' | 'right';
  /** they wrap at this, in canvas px */
  width: number;
  x:     number;
  y:     number;
}
