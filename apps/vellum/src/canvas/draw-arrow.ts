import { routesOf, titleOf } from '../../layout/index.ts';
import type { Route } from '../../layout/index.ts';
import { isArrow, kindOf } from '../../wire/index.ts';
import type { Arrow } from '../../wire/index.ts';
import { isWithin, sectionAt } from '@/canvas/hand.ts';
import type { Point } from '@/canvas/place.ts';
import type { Drawn } from '@/canvas/view.ts';

/**
 * The part an arrow takes hold of at a spot: the smallest one there, or one he only just missed. In the room of a section it
 * is the section, but for an arrow that comes from a part in it: that one needs its title or its edge. A closed level is one part.
 */
export const endAt = (
  drawn: Drawn,
  at: Point,
  /** how far beside a part is still that part */
  slack: number,
  from?: string,
): string | undefined => {
  let found: { area: number; id: string; off: number } | undefined;

  for (const [ id, { h, w, x, y }] of drawn.rects) {
    if (kindOf(id) === 'section') continue;
    const off = Math.max(x - at.x, at.x - x - w, y - at.y, at.y - y - h, 0);
    const area = w * h;
    if (
      off <= slack &&
      (!found || off < found.off || (off === found.off && area < found.area))
    )
      found = { area, id, off };
  }
  if (found) return found.id;
  const section = sectionAt(drawn, '', at);
  const isRoom =
    section !== undefined &&
    from !== undefined &&
    isWithin(drawn.parts, from, section) &&
    !isOnRim(drawn, section, at, slack);

  return isRoom ? undefined : section;
};

const isOnRim = (
  { parts, rects }: Drawn,
  section: string,
  { x, y }: Point,
  slack: number,
) => {
  const rect = rects.get(section);
  if (!rect) return false;
  const title = titleOf(rect, parts.get(section)?.text ?? '');

  return (
    (x <= title.x + title.w && y <= title.y + title.h) ||
    Math.min(
      x - rect.x,
      y - rect.y,
      rect.x + rect.w - x,
      rect.y + rect.h - y,
    ) <= slack
  );
};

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

/** a part of the drawing, and no arrow of it */
export const isEnd = (
  { parts }: Drawn,
  id: string | undefined,
): id is string => {
  const part = id === undefined ? undefined : parts.get(id);

  return part !== undefined && !isArrow(part);
};

type Pair = [number, number];
