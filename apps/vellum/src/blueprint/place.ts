import {
  endRect,
  levelsAround,
  levelsFor,
  linesIn,
  readOrder,
} from '../../layout/index.ts';
import type { Route, Seen } from '../../layout/index.ts';
import type { BlueprintPart, BlueprintSpot } from '../../wire/index.ts';
import {
  isArrow,
  isLevel,
  isLoose,
  isPlaced,
  isWithin,
  kindOf,
  leansOn,
  placeOf,
  sectionsAround,
} from '../../wire/index.ts';
import type { Rect } from '@/geometry';
import { boundsOf } from '@/geometry';
import type { Way } from '@/keys';

/** how deep a part lies and which part a key leads to, as plain functions */

/** how many sections a part sits in: it is drawn over each of them */
export const depthOf = (parts: Parts, id: string) =>
  sectionsAround(parts, id).length;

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

/** the arrow his keys go to from this part: one that leaves it, else one that comes */
export const arrowAt = (
  parts: Parts,
  /** those in his reach */
  routes: ReadonlyMap<string, unknown>,
  from: string,
  /** with a number that is not theirs yet */
  coming: readonly string[] = [],
) => {
  let comes: string | undefined;

  for (const [ id, part ] of parts) {
    if (!isArrow(part) || !routes.has(id) || coming.includes(id)) continue;
    if (part.from === from) return id;
    if (part.to === from) comes ??= id;
  }

  return comes;
};

/** the next arrow that way, by the middle of each; of those on one spot the next by its number */
export const arrowBeside = (
  routes: ReadonlyMap<string, { corners: readonly Point[] }>,
  id: string,
  way: Way,
  coming: readonly string[] = [],
) => {
  const from = routes.get(id);
  const here = from && halfWay(from.corners);
  if (!here) return undefined;
  const isFlat = way === 'ArrowLeft' || way === 'ArrowRight';
  const by = way === 'ArrowRight' || way === 'ArrowDown' ? 1 : -1;
  let isPast = false;
  let before: string | undefined;
  let next: string | undefined;
  let found: string | undefined;
  let least = Number.POSITIVE_INFINITY;

  for (const [ other, { corners }] of routes) {
    if (other === id) {
      isPast = true;
      continue;
    }
    const at = halfWay(corners);
    if (!at || coming.includes(other)) continue;
    const [ right, down ] = [ at.x - here.x, at.y - here.y ];
    if (Math.abs(right) < 1 && Math.abs(down) < 1) {
      if (isPast) next ??= other;
      else before = other;
      continue;
    }
    const ahead = by * (isFlat ? right : down);
    if (ahead < 1) continue;
    const far = ahead + 2 * Math.abs(isFlat ? down : right);
    if (far < least) {
      least = far;
      found = other;
    }
  }

  return (by > 0 ? next : before) ?? found;
};
const halfWay = (corners: readonly Point[]): Point | undefined => {
  const pieces = corners.slice(1).map((to, index) => {
    const from = corners[ index ] ?? to;

    return { from, long: Math.hypot(to.x - from.x, to.y - from.y), to };
  });
  let left = pieces.reduce((sum, { long }) => sum + long, 0) / 2;

  for (const { from, long, to } of pieces) {
    if (long > 0 && left <= long)
      return {
        x: from.x + ((to.x - from.x) * left) / long,
        y: from.y + ((to.y - from.y) * left) / long,
      };
    left -= long;
  }

  return corners[ 0 ];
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

/** where Tab leads into the drawing: the outermost part that is read first, words alone after all others */
export const partRead = (
  parts: Parts,
  rects: ReadonlyMap<string, Rect>,
  /** in the open level that lies over all else */
  level?: string,
) => {
  const outer = [ ...rects ].flatMap(([ id, rect ]) => {
    const part = parts.get(id);

    return isPlaced(part) && part.in === level
      ? [{ ...rect, id, isSection: kindOf(id) === 'section' }]
      : [];
  });
  const order = outer.length > 0 ? readOrder(outer).rows.flat() : [];

  return order.find((id) => kindOf(id) !== 'text') ?? order[ 0 ];
};

/** the levels that have to be open for what the path leads to; an arrow he pressed is in sight already, on the edge of a closed one */
export const neededFor = (
  parts: Parts,
  target: BlueprintSpot | undefined,
  isByLink: boolean,
) => {
  if (!target) return [];
  if (!('part' in target))
    return target.in === undefined ? [] : levelsFor(parts, target.in);
  if (isByLink) return levelsFor(parts, target.part);

  return levelsHolding(parts, target.part);
};

/** of these the last one and those it stands in: one level is open at a time, and what is open in it */
export const chainOf = (file: Parts, ids: readonly string[]) => {
  const all = [ ...new Set(ids) ].filter((id) => isLevel(file.get(id)));
  const last = all.at(-1);

  return all.filter(
    (id) => id === last || (last !== undefined && isWithin(file, last, id)),
  );
};
/** it is this level, stands in it, or is an arrow with an end in there */
export const isLevelOf = (
  file: Parts,
  level: string,
  spot: BlueprintSpot,
): boolean => {
  const id = 'part' in spot ? spot.part : spot.in;
  if (id === undefined) return false;
  const part = file.get(id);

  return part && isArrow(part)
    ? [ part.from, part.to ].some(
        (end) =>
          isWithin(file, leansOn(end) ?? '', level) ||
          (isLoose(end) && leansOn(end) === level),
      )
    : id === level || isWithin(file, id, level);
};

/** what the path leads to is not left lying under this level; what is gone from the drawing, or not in it yet, lies nowhere */
export const staysOpen = (
  file: Parts,
  level: string,
  target: BlueprintSpot | undefined,
) => {
  const id = target && ('part' in target ? target.part : target.in);

  return (
    !target ||
    (id !== undefined && !file.has(id)) ||
    isLevelOf(file, level, target)
  );
};

/** the open levels that would lie over a part he put there: never the one he moved, nor one in it */
export const levelsOver = (
  file: Parts,
  open: ReadonlySet<string>,
  moves: readonly { id: string; in: string | null }[],
) =>
  [ ...open ].filter((level) =>
    moves.some(
      ({ id, in: into }) =>
        id !== level &&
        !isWithin(file, level, id) &&
        into !== level &&
        (into === null || !isWithin(file, into, level)),
    ),
  );

/** the open levels a part in sight stands in; an arrow stands in those that hold both its ends */
export const levelsHolding = (parts: Parts, id: string) => {
  const part = parts.get(id);
  if (!part || !isArrow(part)) return levelsAround(parts, id);
  const around = (end: string) =>
    isLoose(end)
      ? levelsFor(parts, leansOn(end) ?? '')
      : levelsAround(parts, end);
  const others = around(part.to);

  return around(part.from).filter((one) => others.includes(one));
};

/** an edit gave it another place in the file: he is meant to see that */
export const isPutElsewhere = (before: Parts, now: Parts, id: string) => {
  const [ was, is ] = [ placeOf(before, id), placeOf(now, id) ];

  return was[ 0 ] !== is[ 0 ] || was[ 1 ] !== is[ 1 ];
};

/** the closed level a spot is away in; none for what is in sight */
export const closedOver = (
  parts: Parts,
  { drawnAs }: Seen,
  open: ReadonlySet<string>,
  spot: BlueprintSpot,
) => {
  const id = 'part' in spot ? spot.part : spot.in;
  if (id === undefined) return undefined;
  const shown = drawnAs(id);
  if (shown !== id) return kindOf(shown) === 'arrow' ? undefined : shown;

  return !('part' in spot) && isLevel(parts.get(id)) && !open.has(id)
    ? id
    : undefined;
};

/**
 * The part that stays where he sees it while others move aside: the one nearest to the middle of his window, of those he sees. One an edit put
 * elsewhere is no hold, since that is a change he is meant to see. In a level it is one of that level's, also when a dig laid
 * them all out anew, and the level's own corner while it holds none: what stands beside it is what moves aside.
 */
export const holdOf = (
  before: { file: Parts; rects: ReadonlyMap<string, Rect> },
  now: { file: Parts; rects: ReadonlyMap<string, Rect> },
  /** what he sees of the canvas */
  window: Rect,
) => {
  const middle = {
    x: window.x + window.w / 2,
    y: window.y + window.h / 2,
  };
  const far = ({ h, w, x, y }: Rect) =>
    Math.hypot(
      Math.max(x - middle.x, 0, middle.x - x - w),
      Math.max(y - middle.y, 0, middle.y - y - h),
    );
  const isPut = (id: string) => isPutElsewhere(before.file, now.file, id);
  const nearest = (ids: readonly string[]) => {
    let hold: string | undefined;
    let least = Number.POSITIVE_INFINITY;

    for (const id of ids) {
      const rect = before.rects.get(id);
      if (!rect) continue;
      const away =
        far(rect) +
        // what he does not see holds nothing for him
        (isTouching(rect, window) ? 0 : UNSEEN_LAST) +
        (isGrown(id, before.rects, now.rects) ? GROWN_LAST : 0);
      if (away >= least) continue;
      least = away;
      hold = id;
    }

    return hold;
  };
  const both = [ ...before.rects.keys() ].filter((id) => now.rects.has(id));
  const still = (ids: readonly string[]) => ids.filter((id) => !isPut(id));
  const level = both
    .filter(
      (id) =>
        isLevel(before.file.get(id)) &&
        far(before.rects.get(id) as Rect) === 0 &&
        !isPut(id),
    )
    .toSorted((a, b) => depthOf(before.file, b) - depthOf(before.file, a))[ 0 ];
  if (level === undefined) return nearest(still(both));
  const own = both.filter((id) =>
    levelsAround(before.file, id).includes(level),
  );
  const isMoved = (id: string) => {
    const [ was, is ] = [ before.file.get(id), now.file.get(id) ];

    return (
      isPlaced(was) &&
      isPlaced(is) &&
      (was.in !== is.in || was.at[ 0 ] !== is.at[ 0 ] || was.at[ 1 ] !== is.at[ 1 ])
    );
  };

  // one that is elsewhere was moved; more than one, and all of it was laid out anew
  return nearest(own.filter(isMoved).length > 1 ? own : still(own)) ?? level;
};
const GROWN_LAST = 1e9;
/** a section with more or less in it than before: its corner says nothing of what he looks at in it */
export const isGrown = (
  id: string,
  before: ReadonlyMap<string, Rect>,
  now: ReadonlyMap<string, Rect>,
) => {
  const [ was, is ] = [ before.get(id), now.get(id) ];

  return kindOf(id) === 'section' && (was?.w !== is?.w || was?.h !== is?.h);
};
const UNSEEN_LAST = 1e12;
/** at the very edge counts too: he may see its line */
const isTouching = (one: Rect, other: Rect) =>
  one.x <= other.x + other.w &&
  other.x <= one.x + one.w &&
  one.y <= other.y + other.h &&
  other.y <= one.y + one.h;

/** where a spot is on the canvas; none once its section is gone, and at the edge of one that got smaller */
export const pointOf = (
  rects: ReadonlyMap<string, Rect>,
  seen: Seen,
  { at, in: section }: Extract<BlueprintSpot, { at: unknown }>,
  /** where its section stood before he took hold of a side of it */
  before = rects,
): Point | undefined => {
  const [ x, y ] = seen.seenAt(section, at);
  if (section === undefined) return { x, y };
  const [ around, from ] = [ rects.get(section), before.get(section) ];

  return (
    around &&
    from && {
      x: within(from.x + x, around.x, around.w),
      y: within(from.y + y, around.y, around.h),
    }
  );
};

const within = (at: number, from: number, long: number) =>
  Math.min(Math.max(at, from), from + long);

/** the middle of an arrow's longest piece */
export const middleOf = (route: Route | undefined): Point | undefined => {
  const [ longest ] = linesIn(route?.corners ?? []).toSorted(
    (a, b) => b.w + b.h - (a.w + a.h),
  );

  return (
    longest && { x: longest.x + longest.w / 2, y: longest.y + longest.h / 2 }
  );
};

/** an arrow is as large as its way and what it joins */
export const boxOf = (
  parts: Parts,
  rects: ReadonlyMap<string, Rect>,
  routes: ReadonlyMap<string, Route>,
  id: string,
) => {
  const part = parts.get(id);
  if (!part || !isArrow(part)) return rects.get(id);
  const route = routes.get(id);

  return (
    route &&
    boundsOf([
      ...linesIn(route.corners),
      ...[ part.from, part.to ].flatMap((end) => endRect(rects, end) ?? []),
    ])
  );
};

/** a part as a person calls it */
export const nameOf = (parts: Parts, id: string) => {
  const part = parts.get(id);
  if (!part) return id;

  const colour = 'colour' in part && part.colour ? `${ part.colour } ` : '';

  return isArrow(part)
    ? `${ id }, ${ colour }arrow from ${ endNamed(part.from) } to ${ endNamed(part.to) }${ part.text ? `: ${ part.text }` : '' }`
    : `${ id }, ${ colour }${ kindOf(id) }: ${ part.text }`;
};

/** he sees where it ends, and no numbers */
const endNamed = (end: string) => (isLoose(end) ? 'nowhere yet' : end);

export type Parts = ReadonlyMap<string, BlueprintPart>;

export interface Point {
  x: number;
  y: number;
}

/** what a press means a comment for: a section is its title, and the room in it is an empty spot of it */
export const spotAt = (
  rects: ReadonlyMap<string, Rect>,
  seen: Seen,
  { x, y }: Point,
  id: string | undefined,
  isOnTitle: boolean,
): BlueprintSpot => {
  const section =
    id !== undefined && kindOf(id) === 'section' && !isOnTitle ? id : undefined;
  if (id !== undefined && section === undefined) return { part: id };
  const corner = section === undefined ? undefined : rects.get(section);
  const pressed: [number, number] = [
    x - (corner?.x ?? 0),
    y - (corner?.y ?? 0),
  ];
  const exact = seen.fileAt(section, pressed);
  const near: typeof exact = [ Math.round(exact[ 0 ]), Math.round(exact[ 1 ]) ];
  const back = seen.seenAt(section, near);
  // the last px before what stands aside is still on this side of it
  const whole = (axis: 0 | 1) =>
    Math.abs(back[ axis ] - pressed[ axis ]) > 1
      ? Math.floor(exact[ axis ])
      : near[ axis ];

  return {
    at: [ whole(0), whole(1) ],
    ...(section === undefined ? {} : { in: section }),
  };
};
