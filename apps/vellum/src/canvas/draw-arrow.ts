import {
  isStandingOn,
  placeNear,
  roundnessOf,
  routesOf,
  titleOf,
} from '../../layout/index.ts';
import type { Route } from '../../layout/index.ts';
import { isArrow, kindOf, tilesIn } from '../../wire/index.ts';
import type { Arrow, EndPlace } from '../../wire/index.ts';
import { isWithin } from '@/canvas/hand.ts';
import type { Point } from '@/canvas/place.ts';
import type { Drawn } from '@/canvas/view.ts';
import type { Rect } from '@/geometry';

/**
 * The part an arrow takes hold of at a spot: what is truly under it, a closed level and a section's title too; else one it only just
 * missed; else the room it lies in, of a section or of a page others stand on, but for an arrow that comes from a part in there.
 */
export const endAt = (
  drawn: Drawn,
  at: Point,
  /** how far beside a part is still that part */
  slack: number,
  from?: string,
): string | undefined => {
  const { grounds, parts, rects } = drawn;
  const tiles = tilesIn(parts);
  let part: Found | undefined;
  let floor: Found | undefined;

  for (const [ id, rect ] of rects) {
    const off = Math.max(
      rect.x - at.x,
      at.x - rect.x - rect.w,
      rect.y - at.y,
      at.y - rect.y - rect.h,
      0,
    );
    const found = { area: rect.w * rect.h, id, off };
    if (grounds.has(id) || (kindOf(id) === 'section' && !tiles.has(id))) {
      if (off === 0 && isNearer(found, floor)) floor = found;
    } else if (off <= slack && isNearer(found, part)) part = found;
  }
  if (part?.off === 0) return part.id;
  if (floor && isOnTitle(drawn, floor.id, at)) return floor.id;
  if (part) return part.id;
  const isRoom =
    floor !== undefined &&
    from !== undefined &&
    from !== floor.id &&
    standsIn(drawn, from, floor.id) &&
    !isOnRim(rects.get(floor.id), at, slack);

  return isRoom ? undefined : floor?.id;
};
/** the place it takes there: only near an outline, or with ⇧, and none further inside, where the layout picks it */
export const placeAt = (
  { parts, rects }: Drawn,
  id: string,
  at: Point,
  slack: number,
  isSticky = false,
): EndPlace | undefined => {
  const rect = rects.get(id);
  if (!rect) return undefined;
  const { far, place } = placeNear(rect, roundnessOf(parts, id), at, isSticky);

  return isSticky || far <= slack ? place : undefined;
};
const isNearer = (one: Found, other: Found | undefined) =>
  !other ||
  one.off < other.off ||
  (one.off === other.off && one.area < other.area);

interface Found {
  area: number;
  id:   string;
  off:  number;
}

const standsIn = ({ parts, rects }: Drawn, id: string, floor: string) => {
  const [ rect, its ] = [ rects.get(id), rects.get(floor) ];

  return (
    isWithin(parts, id, floor) || (!!rect && !!its && isStandingOn(rect, its))
  );
};

const isOnTitle = ({ parts, rects }: Drawn, id: string, { x, y }: Point) => {
  const rect = rects.get(id);
  const title = rect && titleOf(rect, parts.get(id)?.text ?? '');

  return (
    title !== undefined &&
    title.w > 0 &&
    x <= title.x + title.w &&
    y <= title.y + title.h
  );
};
const isOnRim = (rect: Rect | undefined, { x, y }: Point, slack: number) =>
  rect !== undefined &&
  Math.min(x - rect.x, y - rect.y, rect.x + rect.w - x, rect.y + rect.h - y) <=
    slack;

/** why there is no arrow between these two; none where there can be one */
export const whyNone = (
  from: string | undefined,
  to: string | undefined,
): keyof typeof NO_ARROW | undefined => {
  if (from === undefined) return 'start';
  if (to === undefined) return 'end';

  return from === to ? 'own' : undefined;
};
export const NO_ARROW = {
  end:   'no arrow: there is no part where you let go of it',
  own:   'no arrow: it goes from one part to another',
  start: 'an arrow begins on a part',
} as const;

/** the way to his mouse, or to the part under it: straight there, and round nothing */
export const wayTo = (
  { parts, rects }: Drawn,
  from: string,
  to: Point | string,
): Route | undefined => {
  const [ start, begins ] = [ parts.get(from), rects.get(from) ];
  if (!start || !begins) return undefined;
  const isFree = typeof to !== 'string';
  if (isFree && isOver(to, begins)) return undefined;
  const end = isFree ? MOUSE : to;
  const ends = isFree
    ? { at: [ to.x, to.y ] as Pair, size: [ 1, 1 ] as Pair, text: '' }
    : parts.get(to);
  const stops = isFree ? { h: 1, w: 1, x: to.x, y: to.y } : rects.get(to);
  if (!ends || !stops) return undefined;

  return routesOf(
    new Map([
      [ from, start ],
      [ end, ends ],
      [ NEW, { from, to: end }],
    ]),
    new Map([
      [ from, begins ],
      [ end, stops ],
    ]),
    true,
  ).get(NEW);
};
const isOver = (
  { x, y }: Point,
  one: { h: number; w: number; x: number; y: number },
) => x >= one.x && x <= one.x + one.w && y >= one.y && y <= one.y + one.h;

/** as it will run once it is in the file, as long as it has no words */
export const wayBetween = (
  { parts, rects, seen }: Drawn,
  ends: Pick<Arrow, 'from' | 'to'>,
): Route | undefined => {
  const [ from, to ] = [ seen.drawnAs(ends.from), seen.drawnAs(ends.to) ];

  return from === to || !rects.has(from) || !rects.has(to)
    ? undefined
    : routesOf(new Map(parts).set(NEW, { from, to }), rects).get(NEW);
};
/** no part ever has these numbers */
const [ NEW, MOUSE ] = [ 'a0', 'b0' ];

/** he need not hit the very edge of a part */
export const NEAR_PX = 8;

/** a part of the drawing, and no arrow of it */
export const isEnd = (
  { parts }: Drawn,
  id: string | undefined,
): id is string => {
  const part = id === undefined ? undefined : parts.get(id);

  return part !== undefined && !isArrow(part);
};

type Pair = [number, number];
