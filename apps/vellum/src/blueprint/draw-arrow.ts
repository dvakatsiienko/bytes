import {
  endRect,
  isStandingOn,
  outlineAt,
  partAlone,
  placeNear,
  roundnessOf,
  routesOf,
  titleOf,
} from '../../layout/index.ts';
import type { Route } from '../../layout/index.ts';
import {
  isArrow,
  isLoose,
  isPlaced,
  isWithin,
  kindOf,
  leansOn,
  looseWord,
  readLoose,
  readPlace,
  tilesIn,
} from '../../wire/index.ts';
import type { Arrow, BlueprintPart, EndPlace } from '../../wire/index.ts';
import { NONE, sectionAt } from '@/blueprint/hand.ts';
import type { Point } from '@/blueprint/place.ts';
import { sheetAt } from '@/blueprint/sheets.ts';
import type { Drawn } from '@/blueprint/view.ts';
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
  const { parts } = drawn;
  const { grounds, rects } = drawn.sheets[ sheetAt(drawn, at) ] ?? drawn;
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
/** the place it takes there: only near an outline, or with ⇧, and none further inside, where the layout picks it; a part that is small in the window has an inside too */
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
  const near = isOver(at, rect)
    ? Math.min(slack, Math.min(rect.w, rect.h) / 4)
    : slack;

  return isSticky || far <= near ? place : undefined;
};
/** where on the canvas that place is */
export const pointIn = (
  { parts, rects }: Drawn,
  id: string,
  place: EndPlace,
): Point | undefined => {
  const rect = rects.get(id);
  if (!rect) return undefined;
  const read = readPlace(place);

  return read.is === 'edge'
    ? outlineAt(rect, roundnessOf(parts, id), read)
    : { x: rect.x + rect.w / 2, y: rect.y + rect.h / 2 };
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
  if (isLoose(id)) {
    const around = leansOn(id);

    return around === floor || isWithin(parts, around ?? '', floor);
  }
  const [ rect, its ] = [ rects.get(id), rects.get(floor) ];

  return (
    isWithin(parts, id, floor) || (!!rect && !!its && isStandingOn(rect, its))
  );
};

const isOnTitle = ({ parts, rects }: Drawn, id: string, { x, y }: Point) => {
  const [ part, rect ] = [ parts.get(id), rects.get(id) ];
  const title = rect && isPlaced(part) && titleOf(rect, part);

  return (
    !!title && title.w > 0 && x <= title.x + title.w && y <= title.y + title.h
  );
};
const isOnRim = (rect: Rect | undefined, { x, y }: Point, slack: number) =>
  rect !== undefined &&
  Math.min(x - rect.x, y - rect.y, rect.x + rect.w - x, rect.y + rect.h - y) <=
    slack;

/** a spot with no part to end on, as the word for it in the drawing he sees */
export const looseAt = (drawn: Drawn, at: Point) => {
  const section = sectionAt(drawn, NONE, at);
  const { x, y } = drawn.rects.get(section ?? '') ?? { x: 0, y: 0 };

  return looseWord({ at: [ at.x - x, at.y - y ], in: section });
};
/** and as the file has it: beside an open level all stands elsewhere there */
export const inFile = ({ seen }: Drawn, end: string) => {
  const loose = readLoose(end);

  return loose
    ? looseWord({ at: seen.fileAt(loose.in, [ ...loose.at ]), in: loose.in })
    : end;
};

/**
 * What a drag joins: the parts it begins and ends on, and a spot where it does so over empty room. The room of a section is that section
 * for whoever comes from outside, and empty room for what stands in it. None when it comes back to the part it left.
 */
export const endsOfDrag = (
  drawn: Drawn,
  start: string | undefined,
  { from, slack, to }: { from: Point; slack: number; to: Point },
): { from: string; to: string } | undefined => {
  // he came back to where he began: it is a press after all
  if (Math.hypot(to.x - from.x, to.y - from.y) < slack / 2) return undefined;
  // a box that others stand on is a part, as anywhere else
  const isInRoom = (id: string, at: Point) =>
    kindOf(id) === 'section' &&
    !tilesIn(drawn.parts).has(id) &&
    !isOnTitle(drawn, id, at) &&
    !isOnRim(drawn.rects.get(id), at, slack);
  const other = endAt(drawn, to, slack);
  if (
    start !== undefined &&
    isInRoom(start, from) &&
    (other === start || (other !== undefined && standsIn(drawn, other, start)))
  )
    return {
      from: looseAt(drawn, from),
      to:   other === start && isInRoom(start, to) ? looseAt(drawn, to) : other,
    };
  const end = endAt(drawn, to, slack, start);
  if (end !== undefined && end === start) return undefined;

  return {
    from: start ?? looseAt(drawn, from),
    to:   end ?? looseAt(drawn, to),
  };
};

/** why there is no arrow between these two; none where there can be one */
export const whyNone = (
  from: string,
  to: string | undefined,
): 'end' | 'own' | undefined => {
  if (to === undefined) return 'end';

  return from === to ? 'own' : undefined;
};
export const NO_ARROW = {
  end:   'no part there',
  gone:  'the part it began on is gone',
  /** by keys it does begin on a part */
  keys:  'pick a part first',
  own:   'that is its own part',
  press: 'drag to draw one',
} as const;

/** the way of an arrow, straight there and round nothing; with an end in his hand it goes to his mouse, and none is there over its own part */
export const wayOf = (
  { parts, rects }: Drawn,
  arrow: Arrow,
  mouse?: { at: Point; end: 'from' | 'to' },
): Route | undefined => {
  const few = new Map<string, BlueprintPart>();
  const fewRects = new Map<string, Rect>();

  for (const end of [ 'from', 'to' ] as const) {
    if (mouse?.end === end) continue;
    const [ part, rect ] = [
      partAlone(parts, arrow[ end ]),
      endRect(rects, arrow[ end ]),
    ];
    if (!rect || (mouse && isOver(mouse.at, rect))) return undefined;
    if (part) few.set(arrow[ end ], part);
    fewRects.set(arrow[ end ], rect);
  }
  if (mouse) {
    const { x, y } = mouse.at;
    few.set(MOUSE, { at: [ x, y ], size: [ 1, 1 ], text: '' });
    fewRects.set(MOUSE, { h: 1, w: 1, x, y });
  }
  few.set(
    NEW,
    mouse
      ? { ...arrow, [ mouse.end ]: MOUSE, [ `${ mouse.end }At` ]: undefined }
      : arrow,
  );

  return routesOf(few, fewRects, true).get(NEW);
};
const isOver = (
  { x, y }: Point,
  one: { h: number; w: number; x: number; y: number },
) => x >= one.x && x <= one.x + one.w && y >= one.y && y <= one.y + one.h;

/** as it will run once it is in the file, as long as it has no words */
export const wayBetween = (
  { parts, rects, seen, sheetOf, sheets }: Drawn,
  ends: NewArrow,
): Route | undefined => {
  const [ from, to ] = [ seen.drawnAs(ends.from), seen.drawnAs(ends.to) ];
  // in a closed level its own place is for when that is open
  const arrow = {
    from,
    line: ends.line,
    to,
    ...(from === ends.from && ends.fromAt ? { fromAt: ends.fromAt } : {}),
    ...(to === ends.to && ends.toAt ? { toAt: ends.toAt } : {}),
  };

  if (from === to || !endRect(rects, from) || !endRect(rects, to))
    return undefined;
  // what an open level covers is in no way of it
  const isNear = ([ id ]: readonly [string, unknown]) =>
    sheetOf(id) === sheets.length - 1 ||
    [ from, to ].some((end) => id === leansOn(end));

  return routesOf(
    new Map([ ...parts ].filter(isNear)).set(NEW, arrow),
    new Map([ ...rects ].filter(isNear)),
  ).get(NEW);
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

/** what a new arrow joins, and the places its ends have there: with none the layout picks them */
export type NewArrow = Pick<Arrow, 'from' | 'fromAt' | 'line' | 'to' | 'toAt'>;
