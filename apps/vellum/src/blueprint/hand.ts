import {
  applyEdit,
  endRect,
  landingOf,
  levelsAround,
  partAlone,
  rectsOf,
  resizeTo,
  routesOf,
} from '../../layout/index.ts';
import type { Hold, Route, Shapes, Stop } from '../../layout/index.ts';
import {
  DIMA,
  isArrow,
  isLevel,
  isLoose,
  isPlaced,
  kindOf,
  leansOn,
  sectionsAround,
} from '../../wire/index.ts';
import type { BlueprintPart, Placed, Side } from '../../wire/index.ts';
import { depthOf } from '@/blueprint/place.ts';
import type { Parts, Point } from '@/blueprint/place.ts';
import type { Drawn } from '@/blueprint/view.ts';
import type { Rect } from '@/geometry';

/**
 * The part he holds, by mouse or by keys: where it is drawn, the place it will take, and what comes along. Worked out
 * from the drawing as it is this moment, so what an agent does meanwhile goes round his hand. None once it can't be held:
 * it is gone, or away in a level that was closed.
 */
export const heldIn = (
  drawn: Drawn,
  file: Parts,
  open: ReadonlySet<string>,
  { corner, id, isCopy, isEven, mouse, others, side }: Hand,
  shapes?: Shapes,
): Held | undefined => {
  const [ part, rect ] = [ file.get(id), drawn.rects.get(id) ];
  if (!isPlaced(part) || !rect) return undefined;
  if (levelsAround(file, id).some((level) => !open.has(level)))
    return undefined;
  if (side) return sizedIn(drawn, file, { corner, id, isEven, side }, shapes);
  const carried = new Set([ id, ...(others ?? []) ]);
  const over = mouse
    ? sectionAt(drawn, carried, mouse)
    : sectionByKeys(drawn, open, part.in, carried, rect, corner);
  const closed =
    over !== undefined && isLevel(file.get(over)) && !open.has(over)
      ? over
      : undefined;
  // a closed level takes nothing: he sees none of what stands in it
  const into = closed === undefined ? over : part.in;
  const around = into === undefined ? DESK : drawn.rects.get(into);
  if (!around) return undefined;
  const at = [
    Math.round(corner.x - around.x),
    Math.round(corner.y - around.y),
  ] as const;
  // a copy leaves all of it standing, so it stays right where he lets go of it
  const {
    at: place,
    hold,
    seen,
  } = isCopy
    ? copyLanding(drawn, id, into, part, at)
    : landingOf(
        file,
        open,
        {
          at:      [ ...at ],
          id,
          section: into,
          size:    drawnSize(drawn.parts.get(id)) ?? part.size,
        },
        drawn.seen,
      );

  const held = {
    at:   place,
    closed,
    hold,
    id,
    in:   into ?? null,
    into: into === undefined ? undefined : drawn.rects.get(into),
    isCopy,
    isPut:
      place[ 0 ] !== part.at[ 0 ] || place[ 1 ] !== part.at[ 1 ] || into !== part.in,
    landing: {
      h: seen.size[ 1 ],
      w: seen.size[ 0 ],
      x: around.x + seen.at[ 0 ],
      y: around.y + seen.at[ 1 ],
    },
    rect: { ...rect, x: around.x + at[ 0 ], y: around.y + at[ 1 ] },
  };
  if (!others) return held;
  const along = alongIn(drawn, file, open, held, others);

  return {
    ...held,
    ...along,
    isPut: held.isPut || along.others.some(({ isPut }) => isPut),
  };
};
const DESK = { x: 0, y: 0 };
const copyLanding = (
  { parts, seen }: Drawn,
  id: string,
  into: string | undefined,
  part: Placed,
  at: readonly [number, number],
) => {
  const [ x, y ] = (into === part.in && seen.offOf(id, into)) || [ 0, 0 ];

  return {
    at:   seen.fileAt(into, [ at[ 0 ] - x, at[ 1 ] - y ]),
    hold: seen.hold(),
    seen: { at, size: drawnSize(parts.get(id)) ?? part.size },
  };
};

/**
 * What he picked beside the one he holds goes just as far, each into the section its own middle comes to. The file is asked for all of
 * their places in one go, for a drawing can hold thousands and he drags at sixty looks a second.
 */
const alongIn = (
  drawn: Drawn,
  file: Parts,
  open: ReadonlySet<string>,
  first: Omit<Held, 'others'>,
  others: readonly string[],
): Pick<Held, 'hold' | 'landing'> & { others: Along[] } => {
  const was = drawn.rects.get(first.id) as Rect;
  const [ x, y ] = [ first.rect.x - was.x, first.rect.y - was.y ];
  const carried = new Set([ first.id, ...others ]);
  const sections = {
    ...drawn,
    rects: new Map([ ...drawn.rects ].filter(([ id ]) => kindOf(id) === 'section')),
  };
  const lowest = sheetIn(drawn, first.in);
  const own = file.get(first.id);
  const isOut = isPlaced(own) && sheetIn(drawn, own.in) > lowest;
  const under = new Map(
    [ ...sections.rects ].filter(
      ([ id ]) =>
        drawn.sheetOf(id) <= lowest &&
        (open.has(id) || !isLevel(drawn.parts.get(id))),
    ),
  );
  const all = others.flatMap((id) => {
    const [ part, rect ] = [ file.get(id), drawn.rects.get(id) ];
    if (!isPlaced(part) || !rect) return [];
    const corner = { x: rect.x + x, y: rect.y + y };
    const by = sectionByKeys(
      sections,
      open,
      part.in,
      carried,
      rect,
      corner,
      lowest,
    );
    // none stays behind in a level that closes over it: it goes into what lies under that one there
    const into =
      isOut && sheetIn(drawn, by) > lowest
        ? sectionAt({ ...sections, rects: under }, carried, {
            x: corner.x + rect.w / 2,
            y: corner.y + rect.h / 2,
          })
        : by;
    const around = into === undefined ? DESK : drawn.rects.get(into);
    if (!around) return [];
    const [ left, top ] = drawn.seen.offOf(id, into) ?? [ 0, 0 ];
    const at =
      x === 0 && y === 0
        ? part.at
        : drawn.seen.fileAt(into, [
            corner.x - around.x - left,
            corner.y - around.y - top,
          ]);

    return [{ at, corner, id, into, part, rect }];
  });
  const then = seenAfter(drawn, file, open, [
    first,
    ...all.map(({ at, id, into }) => ({ at, id, in: into ?? null })),
  ]);
  // with no level open the file has every place he sees
  const rects =
    open.size > 0 && !first.isCopy ? rectsOf(then.parts) : undefined;

  return {
    hold:    then.hold(),
    landing: rects?.get(first.id) ?? first.landing,
    others:  all.map(({ at, corner, id, into, part, rect }) => ({
      at,
      id,
      in:      into ?? null,
      into:    into === part.in ? undefined : drawn.rects.get(into ?? ''),
      isPut:   at.join() !== part.at.join() || into !== part.in,
      landing: rects?.get(id) ?? { ...rect, ...corner },
      rect:    { ...rect, ...corner },
    })),
  };
};

/** how he sees it all once these stand elsewhere */
export const seenAfter = (
  { seen }: Pick<Drawn, 'seen'>,
  file: Parts,
  open: ReadonlySet<string>,
  moves: readonly Pick<Held, 'at' | 'id' | 'in'>[],
) => {
  const next = new Map(file);

  for (const { at, id, in: into } of moves) {
    const { in: _in, ...rest } = file.get(id) as Placed;
    next.set(id, { ...rest, at, ...(into !== null && { in: into }) });
  }
  const moved = new Set(moves.map(({ id }) => id));
  // an open level that goes to another section takes along the room it made
  const isAnew = [ ...open ].some((level) =>
    [ level, ...sectionsAround(file, level) ].some(
      (id) =>
        moved.has(id) &&
        (file.get(id) as Placed).in !== (next.get(id) as Placed).in,
    ),
  );

  return seen.after(next, undefined, { isAnew });
};

/** the innermost section he sees at a spot, a closed level too: not a part he carries, nor one in it, nor one that an open level covers there */
export const sectionAt = (
  { parts, rects, sheetOf }: Pick<Drawn, 'parts' | 'rects' | 'sheetOf'>,
  carried: ReadonlySet<string>,
  { x, y }: Point,
) => {
  let found: { depth: number; id: string; sheet: number } | undefined;

  for (const [ id, rect ] of rects) {
    if (
      kindOf(id) !== 'section' ||
      x < rect.x ||
      x >= rect.x + rect.w ||
      y < rect.y ||
      y >= rect.y + rect.h ||
      isCarried(parts, id, carried)
    )
      continue;
    const [ depth, sheet ] = [ depthOf(parts, id), sheetOf(id) ];
    if (
      !found ||
      sheet > found.sheet ||
      (sheet === found.sheet && depth >= found.depth)
    )
      found = { depth, id, sheet };
  }

  return found?.id;
};
export const NONE: ReadonlySet<string> = new Set();

const sheetIn = (
  { sheetOf }: Pick<Drawn, 'sheetOf'>,
  section: string | null | undefined,
) => (typeof section === 'string' ? sheetOf(section) : 0);

/** step by step it goes into a section, or out of one, once its middle crosses the edge; it passes over a closed level, and goes under an open one only along with the one in his hand */
const sectionByKeys = (
  drawn: Pick<Drawn, 'parts' | 'rects' | 'sheetOf'>,
  open: ReadonlySet<string>,
  own: string | undefined,
  carried: ReadonlySet<string>,
  rect: Rect,
  corner: Point,
  lowest = sheetIn(drawn, own),
) => {
  const middleAt = ({ x, y }: Point) => ({
    x: x + rect.w / 2,
    y: y + rect.h / 2,
  });
  const [ was, is ] = [ rect, corner ].map((at) =>
    sectionAt(drawn, carried, middleAt(at)),
  );
  const isClosed =
    is !== undefined && isLevel(drawn.parts.get(is)) && !open.has(is);

  const isUnder = sheetIn(drawn, is) < Math.min(sheetIn(drawn, own), lowest);

  return was === is || isClosed || isUnder ? own : is;
};

/** the same for one he makes larger or smaller: `corner` is the point of its edge that he holds */
const sizedIn = (
  { rects, seen }: Drawn,
  file: Parts,
  { corner, id, isEven, side }: Omit<Hand, 'drawing'> & { side: Side },
  shapes: Shapes | undefined,
): Held | undefined => {
  const [ part, rect ] = [ file.get(id), rects.get(id) ];
  const from = seen.parts.get(id);
  if (!isPlaced(part) || !isPlaced(from) || !rect || isLevel(part))
    return undefined;
  const [ along, down ] = ([ 0, 1 ] as const).map((axis) =>
    (kindOf(id) === 'section' ? sectionAxis : tileAxis)({
      axis,
      id,
      isBefore: side.includes(axis === 0 ? 'w' : 'n'),
      long:     axis === 0 ? rect.w : rect.h,
      seen,
      was:      part.size[ axis ],
    }),
  ) as [Axis, Axis];
  const made = resizeTo(
    file,
    id,
    {
      isByHand: true,
      isEven,
      side,
      size:     [
        /[ew]/u.test(side)
          ? lengthTo(
              part.at[ 0 ],
              part.size[ 0 ],
              along.fileOf(corner.x - rect.x),
              side.includes('w'),
            )
          : part.size[ 0 ],
        /[ns]/u.test(side)
          ? lengthTo(
              part.at[ 1 ],
              part.size[ 1 ],
              down.fileOf(corner.y - rect.y),
              side.includes('n'),
            )
          : part.size[ 1 ],
      ],
    },
    shapes,
  );
  if (!made) return undefined;
  const then = applyEdit(
    file,
    {
      by:   DIMA,
      does: 'resize',
      id:   'his',
      part: id,
      side,
      size: made.size,
      ...(isEven && { isEven }),
    },
    {},
    shapes,
  );
  const [ wide, high ] = [ along.seenOf(made.size[ 0 ]), down.seenOf(made.size[ 1 ]) ];
  const drawnRect = {
    h: high.long,
    w: wide.long,
    x: rect.x + wide.from,
    y: rect.y + high.from,
  };

  return {
    at:   made.at,
    hold: ('refused' in then
      ? seen
      : seen.after(then.blueprint, {
          at: [ from.at[ 0 ] + wide.from, from.at[ 1 ] + high.from ],
          id,
        })
    ).hold(),
    id,
    in:      part.in ?? null,
    isPut:   made.size.join() !== part.size.join(),
    landing: drawnRect,
    rect:    drawnRect,
    resize:  { isEven, side, size: made.size, stop: made.stop },
  };
};

/** a box, a circle, a text or a screen: the top view may be drawn larger than the file has it */
const tileAxis = ({ isBefore, long, seen, was }: Sized): Axis => {
  const times = long / was;

  return {
    fileOf: (edge) => (isBefore ? long - edge : edge) / times,
    seenOf: (is) => {
      const now = times === 1 ? is : Math.ceil(is * seen.times);
      const shown = is === was ? long : now;

      return { from: isBefore ? long - shown : 0, long: shown };
    },
  };
};

/** a section is as large as what it holds makes it now: its edge goes to a place in it, and what stands there stays */
const sectionAxis = ({ axis, id, isBefore, long, seen, was }: Sized): Axis => {
  const read = (by: 'fileAt' | 'seenAt', at: number) =>
    seen[ by ](id, axis === 0 ? [ at, 0 ] : [ 0, at ])[ axis ];
  const base = read('seenAt', was);
  // its title may need more, while the top view is drawn larger
  const least = long > base ? long : 0;

  return {
    fileOf: (edge) => {
      if (isBefore) return was - read('fileAt', edge);

      return read('fileAt', edge <= least ? base + edge - long : edge);
    },
    seenOf: (is) => {
      const from = isBefore ? read('seenAt', was - is) : 0;
      const shown = isBefore ? base - from : read('seenAt', is);

      return { from, long: Math.max(least, shown) };
    },
  };
};

interface Sized {
  axis:     0 | 1;
  id:       string;
  /** he holds the side it begins at */
  isBefore: boolean;
  /** how long it is drawn */
  long:     number;
  seen:     Drawn[ 'seen' ];
  /** and how long in the file */
  was:      number;
}

interface Axis {
  /** the length in the file once that side stands so far from where the part begins now */
  fileOf: (edge: number) => number;
  /** how a length in the file is drawn */
  seenOf: (is: number) => Span;
}

interface Span {
  /** from where it begins now */
  from: number;
  long: number;
}
type Pair = [number, number];
const lengthTo = (at: number, was: number, length: number, isBefore: boolean) =>
  isBefore
    ? at + was - Math.round(at + was - length)
    : Math.round(at + length) - at;

/** what an agent adds stands on it, and his keys go by it; his mouse goes anywhere */
export const GRID = 4;

const drawnSize = (part: BlueprintPart | undefined) =>
  isPlaced(part) ? part.size : undefined;

/** the drawing while he holds a part, or all he picked: that one, all that stands in it and their own arrows are elsewhere, and nothing else is */
export const drawnHeld = (
  { parts, rects, routes }: Drawn,
  { id, isCopy, others = [], rect, resize }: Held,
): Moved => {
  const was = rects.get(id) as Rect;
  const [ x, y ] = [ rect.x - was.x, rect.y - was.y ];
  const carried = new Set([ id, ...others.map((one) => one.id) ]);
  const along = new Set(
    [ ...rects.keys() ].filter((one) =>
      resize ? one === id : isCarried(parts, one, carried),
    ),
  );
  const movedRects = new Map(
    [ ...along ].map((one) => {
      const from = rects.get(one) as Rect;

      return [
        one,
        resize ? rect : { ...from, x: from.x + x, y: from.y + y },
      ] as const;
    }),
  );
  const movedRoutes = new Map<string, Route>();
  /** the arrows that leave it, and what they end on: each takes the direct way until he lets go */
  const few = new Map<string, BlueprintPart>();
  const fewRects = new Map<string, Rect>();

  for (const [ one, part ] of parts) {
    if (!isArrow(part)) continue;
    const ends = [ part.from, part.to ];
    // it stays where it is while its section gets another corner
    const isAlong = (end: string) =>
      along.has(isLoose(end) && resize ? '' : (leansOn(end) ?? ''));
    const own = ends.filter(isAlong).length;
    // a copy takes a spot along, for no part is left behind there
    const held =
      isCopy && own > 0
        ? ends.filter((end) => isAlong(end) || isLoose(end)).length
        : own;
    const route = routes.get(one);
    // the arrows to all else stay with the first ones
    if (held === 0 || !route || (isCopy && held === 1)) continue;
    if (held === 2) {
      movedRoutes.set(one, {
        ...route,
        corners: route.corners.map((corner) => ({
          x: corner.x + x,
          y: corner.y + y,
        })),
        ...(route.words && {
          words: {
            ...route.words,
            x: route.words.x + x,
            y: route.words.y + y,
          },
        }),
      });
      continue;
    }
    few.set(one, part);

    for (const end of ends) {
      if (few.has(end)) continue;
      const [ other, at ] = [
        partAlone(parts, end),
        endRect(isAlong(end) ? movedRects : rects, end),
      ];
      if (other) few.set(end, other);
      if (at) fewRects.set(end, at);
    }
  }

  for (const [ one, route ] of routesOf(few, fewRects, true))
    movedRoutes.set(one, route);

  return { rects: movedRects, routes: movedRoutes };
};

/** all as it is drawn, with the parts he holds under his hand */
export const withMoved = (
  { rects, routes }: Pick<Drawn, 'rects' | 'routes'>,
  moved: Moved | undefined,
): [Drawn[ 'rects' ], Drawn[ 'routes' ]] =>
  moved
    ? [
        new Map([ ...rects, ...moved.rects ]),
        new Map([ ...routes, ...moved.routes ]),
      ]
    : [ rects, routes ];

/** it is one of these, or stands in one */
export const isCarried = (
  parts: Parts,
  id: string | undefined,
  carried: ReadonlySet<string>,
) =>
  id !== undefined &&
  [ id, ...sectionsAround(parts, id) ].some((one) => carried.has(one));

/** a section he sees into is held by its title and its edge, for a drag in its room moves the desk; all else anywhere */
export const canHold = (
  file: Parts,
  open: ReadonlySet<string>,
  id: string,
  isOnRim: boolean,
) => {
  const part = file.get(id);

  return (
    isPlaced(part) &&
    (kindOf(id) !== 'section' || isOnRim || (isLevel(part) && !open.has(id)))
  );
};

/** how far the place it will take is from where he holds it, on the canvas */
export const apart = ({ landing, rect }: Pick<Held, 'landing' | 'rect'>) =>
  Math.hypot(landing.x - rect.x, landing.y - rect.y);

/** what he does with it, and all that is kept of it: the rest follows from the drawing */
export interface Hand {
  /** where he holds its corner, on the canvas; or the corner or side that he makes it larger by */
  corner:  Point;
  /** which of the drawings that had this name he took it from */
  drawing: number;
  id:      string;
  /** where the mouse is, on the canvas; none by keys */
  mouse?:  Point | undefined;
  /** what else he picked, which goes along */
  others?: readonly string[] | undefined;
  /** ⌥ is down: it stays, and a copy goes with his mouse */
  isCopy?: boolean | undefined;
  /** it keeps its shape */
  isEven?: boolean | undefined;
  /** he makes it larger or smaller by this one */
  side?:   Side | undefined;
}

export interface Held {
  /** a closed level under his mouse, which takes nothing */
  closed?: string | undefined;
  /** its place in the file once he lets go */
  at:      [number, number];
  /** how all else stands aside for the open levels, now and then */
  hold:    Hold;
  id:      string;
  /** what `at` counts from, and what it will sit in */
  in:      string | null;
  /** that section, where he sees it */
  into?:   Rect | undefined;
  isCopy?: boolean | undefined;
  /** that is another one than it has */
  isPut:   boolean;
  /** where he will see it then */
  landing: Rect;
  /** what else he picked, each with its own place */
  others?: readonly Along[];
  /** where he sees it now */
  rect:    Rect;
  /** its size in the file once he lets go, and what kept it from going further */
  resize?: {
    isEven: boolean | undefined;
    side:   Side;
    size:   Pair;
    stop:   Stop | undefined;
  };
}

/** one that goes along with the part he holds; `into` where that is another section than it has */
export type Along = Pick<
  Held,
  'at' | 'id' | 'in' | 'into' | 'isPut' | 'landing' | 'rect'
>;

/** what is elsewhere while he holds a part */
export interface Moved {
  rects:  ReadonlyMap<string, Rect>;
  routes: ReadonlyMap<string, Route>;
}
