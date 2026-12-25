import { DIMA, isLevel, isPlaced, kindOf, placeOf } from '../wire/index.ts';
import type { CanvasPart, Placed } from '../wire/index.ts';
import { applyEdit } from './edit.ts';
import { sectionsAround, seenWith, stretched } from './levels.ts';
import type { Axis, Beside, Hold, Seen, Span } from './levels.ts';
import { onGrid } from './place-parts.ts';
import type { Pair } from './place-parts.ts';

/**
 * A rect he lets go of on the screen, as the file takes it. Beside an open level the screen has room the file has not, so not
 * every place there can last: this is the nearest one that does. It keeps every part he saw it beside on a side he
 * saw it on, in the file too, so nothing jumps past another once a level closes; where no place does, as many as can be.
 */
export const landingOf = (
  parts: Parts,
  open: ReadonlySet<string>,
  wanted: Wanted,
  seen: Seen = seenWith(parts, open),
): Landing => {
  const { at, id = NEW, section } = wanted;
  const had = parts.get(id);
  const was = isPlaced(had) ? had : undefined;
  const size = fileSize(wanted, was, seen);
  const drawn = seen.parts.get(id);
  // he only took hold of it
  if (
    was &&
    was.in === section &&
    isPlaced(drawn) &&
    isSame(at, drawn.at) &&
    isSame(size, was.size)
  )
    return {
      at:   was.at,
      hold: seen.hold(),
      seen: { at, size: drawn.size },
      size,
    };
  const sides = new Map(
    seen
      .beside(section)
      // one it lies on in the file already gets no new say in where it goes
      .filter(
        (one) =>
          one.id !== id &&
          !(was && was.in === section && sidesOf(was, one.part).length === 0),
      )
      .map((one) => [
        one.id,
        sidesOf(wanted, seen.parts.get(one.id) as Placed),
      ]),
  );
  const { in: _in, ...rest } = was ?? { text: '' };
  const putAt = (place: Pair): Parts =>
    new Map(parts).set(id, {
      ...rest,
      at: place,
      ...(section === undefined ? {} : { in: section }),
      size,
    } as Placed);
  // an open level that goes to another section takes along the room it made; for any other part all stays as he saw it
  const among =
    was && was.in !== section && isRoundOpen(parts, open, id)
      ? seen.after(putAt(at), undefined, { isAnew: true })
      : seen;
  const isTile = kindOf(id) !== 'section' || (isLevel(was) && !open.has(id));
  // the top view may be drawn larger than what stands in a section
  const times = section === undefined ? seen.times : 1;
  const [ x, y ] = among.offOf(id, section) ?? [ 0, 0 ];
  const place = nearestPlace(
    [ at[ 0 ] - x, at[ 1 ] - y ],
    {
      size: isTile
        ? (size.map((side) =>
            times === 1 ? side : onGrid(side * times),
          ) as Pair)
        : wanted.size,
      was: size,
    },
    among.beside(section).filter((one) => one.id !== id),
    sides,
    among.axesOf(section),
  );
  const then = among.after(putAt(place));
  const shown = then.parts.get(id) as Placed;

  return {
    at:   place,
    hold: then.hold(),
    seen: { at: shown.at, size: shown.size },
    size,
  };
};
/**
 * A section he drew round parts that are there. All of it is seen right where he drew it, and they where they stood, beside an
 * open level too; in the file it is as large as it has to be for what it takes.
 */
export const landingRound = (
  parts: Parts,
  open: ReadonlySet<string>,
  wanted: Wanted & { id: string; takes: readonly string[] },
  seen: Seen,
): Landing => {
  const { at, id, section, size, takes } = wanted;
  const { at: near } = landingOf(parts, open, wanted, seen);
  const [ around, seenAround ] = [ parts, seen.parts ].map((all) =>
    section === undefined ? [ 0, 0 ] : placeOf(all, section),
  ) as [Pair, Pair];
  /** each of them from the corner of the section round it all: in the file, and as he sees it */
  const taken = takes.flatMap((one) => {
    const [ part, drawn ] = [ parts.get(one), seen.parts.get(one) ];
    if (!isPlaced(part) || !isPlaced(drawn)) return [];

    return [
      {
        at:   less(placeOf(parts, one), around),
        id:   one,
        seen: less(placeOf(seen.parts, one), seenAround),
        size: part.size,
      },
    ];
  });
  const axes = seen.axesOf(section);
  const [ along, down ] = ([ 0, 1 ] as const).map((axis) => {
    const from = Math.min(near[ axis ], ...taken.map((one) => one.at[ axis ]));
    const its = axes && (axis === 0 ? axes.along : axes.down);
    const long = Math.max(
      onGrid(
        (its?.from(at[ axis ] + size[ axis ]) ?? at[ axis ] + size[ axis ]) - from,
      ),
      ...taken.map((one) => onGrid(one.at[ axis ] + one.size[ axis ] - from)),
    );

    return {
      from,
      long,
      ...roundAxis(its, from, long, [ at[ axis ], size[ axis ] ]),
    };
  }) as [Round, Round];
  const landing = {
    at:   [ along.from, down.from ] as Pair,
    seen: { at, size },
    size: [ along.long, down.long ] as Pair,
  };
  const made = applyEdit(
    parts,
    {
      by:   DIMA,
      does: 'add',
      id:   'his',
      kind: 'section',
      part: {
        at:   landing.at,
        size: landing.size,
        text: '',
        ...(section !== undefined && { in: section }),
      },
      takes: [ ...takes ],
    },
    // the number that the caller knows it by
    { section: Number(id.slice(1)) - 1 },
  );
  if ('refused' in made) return { ...landing, hold: seen.hold() };
  const offs = new Map(
    taken.map((one) => [
      one.id,
      less(less(one.seen, at), [
        along.axis.to(one.at[ 0 ] - along.from),
        down.axis.to(one.at[ 1 ] - down.from),
      ]),
    ]),
  );

  return {
    ...landing,
    hold: seen
      .after(
        made.canvas,
        { at, id },
        { round: { along: along.axis, down: down.axis, id, offs } },
      )
      .hold(),
  };
};
/** in the new section all goes on to stand aside as it did round it, and its far edge is seen where he drew it */
const roundAxis = (
  around: Axis | undefined,
  from: number,
  long: number,
  [ seenFrom, seenLong ]: Pair,
): { axis: Axis } => ({
  axis: {
    from: (seen) =>
      seen >= seenLong
        ? long + seen - seenLong
        : Math.min(
            long,
            (around?.from(seen + seenFrom) ?? seen + seenFrom) - from,
          ),
    to: (at) =>
      at >= long
        ? seenLong + at - long
        : Math.min(seenLong, (around?.to(at + from) ?? at + from) - seenFrom),
  },
});

interface Round {
  axis: Axis;
  from: number;
  long: number;
}
const less = (a: Pair, b: Pair): Pair => [ a[ 0 ] - b[ 0 ], a[ 1 ] - b[ 1 ] ];

/** what he throws away moves nothing else, but for an open level: the room it made goes with it */
export const holdWithout = (
  parts: Parts,
  open: ReadonlySet<string>,
  id: string,
  seen: Seen,
): Hold => {
  const made = applyEdit(
    parts,
    { by: DIMA, does: 'delete', id: 'his', part: id },
    {},
  );

  return (
    'refused' in made
      ? seen
      : seen.after(made.canvas, undefined, {
          isAnew: isRoundOpen(parts, open, id),
        })
  ).hold();
};

const isRoundOpen = (parts: Parts, open: ReadonlySet<string>, id: string) =>
  [ ...open ].some(
    (one) => one === id || sectionsAround(parts, one).includes(id),
  );

/** a part that is not in the drawing yet */
const NEW = 'b';

/** a size he sees, as the file has it; an open level is as large as what it holds, so its own never changes here */
const fileSize = (
  { id, section, size }: Wanted,
  was: Placed | undefined,
  seen: Seen,
): Pair => {
  const drawn = seen.parts.get(id ?? '');
  if (was && (isLevel(was) || (isPlaced(drawn) && isSame(size, drawn.size))))
    return was.size;
  if (id !== undefined && kindOf(id) === 'section')
    return seen.fileAt(id, size);
  const times = section === undefined ? seen.times : 1;

  return [ Math.round(size[ 0 ] / times), Math.round(size[ 1 ] / times) ];
};

/** the place in the file that is seen nearest to `at`, with every neighbour on a side he saw it on */
const nearestPlace = (
  at: Pair,
  own: Own,
  others: readonly Beside[],
  sides: ReadonlyMap<string, readonly Side[]>,
  /** how what stands there is held while he moves this one */
  held: Held | undefined,
): Pair => {
  const [ along, down ] = ([ 0, 1 ] as const).map((axis) =>
    placesOn(
      at[ axis ],
      { is: own.size[ axis ], was: own.was[ axis ] },
      others.map(({ isScaled, part, size }) => ({
        from: part.at[ axis ],
        is:   size[ axis ],
        isScaled,
        was:  part.size[ axis ],
      })),
      held && (axis === 0 ? held.along : held.down),
    ),
  ) as [Places, Places];
  const kept = others.filter(({ id }) => sides.get(id)?.length);
  /** how many of them it no longer stands beside as he saw it, or `most`, where more change nothing; what keeps its side in the file is seen on it too */
  const lostAt = (x: Spot, y: Spot, most = Infinity) => {
    const rect = { at: [ x.at, y.at ] as Pair, size: own.was };
    let lost = 0;

    for (const { id, part } of kept) {
      if (sides.get(id)?.some((side) => isOn(side, rect, part))) continue;
      lost += 1;
      if (lost >= most) break;
    }

    return lost;
  };
  // as a rule it is the nearest one, and he drags at sixty looks a second
  if (lostAt(along.nearest, down.nearest) === 0)
    return [ along.nearest.at, down.nearest.at ];
  const besideY = [ down.nearest, ...down.beside() ];
  const spots = [ along.nearest, ...along.beside() ]
    .flatMap((x) =>
      besideY.map((y) => ({ far: Math.hypot(x.far, y.far), x, y })),
    )
    .toSorted((a, b) => a.far - b.far);
  let best = { at, lost: Infinity };

  for (const { x, y } of spots) {
    const lost = lostAt(x, y, best.lost);
    if (lost < best.lost) best = { at: [ x.at, y.at ], lost };
    // it is not 0 where the file has no room between two others; the check then names what lies on what
    if (lost === 0) break;
  }

  return best.at;
};

/** the places on one axis that come into question: the one seen nearest to his wish, and right beside each other part */
const placesOn = (
  wish: number,
  own: Omit<Span, 'from'>,
  others: readonly Span[],
  held: Held[ 'along' ] | undefined,
): Places => {
  const spotAt = (at: number): Spot => {
    const seen = (held ?? stretched([ ...others, { ...own, from: at }])).to(at);

    return { at, far: Math.abs(seen - wish), seen };
  };
  // nothing is seen before its place in the file, nor further after it than all was stretched
  let high = Math.ceil(wish);
  let low =
    high -
    Math.ceil(
      // where it stood itself the rest still stands aside
      [ ...others, own ].reduce(
        (sum, { is, was }) => sum + Math.max(0, is - was),
        0,
      ),
    ) -
    1;

  while (high - low > 1) {
    const middle = (low + high) >> 1;
    if (spotAt(middle).seen >= wish) high = middle;
    else low = middle;
  }
  const [ before, after ] = [ spotAt(low), spotAt(high) ];
  const nearest = after.far <= before.far ? after : before;

  return {
    beside: () =>
      [
        ...new Set(
          others.flatMap(({ from, was }) => [ from - own.was, from + was ]),
        ),
      ]
        .toSorted((a, b) => Math.abs(a - nearest.at) - Math.abs(b - nearest.at))
        .slice(0, MOST_SPOTS)
        .map(spotAt),
    nearest,
  };
};
/** nine parts stand together at most in a drawing that reads well, and each has two sides */
const MOST_SPOTS = 24;

/** the sides of another part that a rect stands on; none when it lies on it */
const sidesOf = (rect: Rect, other: Rect): Side[] =>
  SIDES.filter((side) => isOn(side, rect, other));
const isOn = ({ axis, isBefore }: Side, rect: Rect, other: Rect) => {
  const [ first, then ] = isBefore ? [ rect, other ] : [ other, rect ];

  return first.at[ axis ] + first.size[ axis ] <= then.at[ axis ];
};

const isSame = (a: Pair, b: Pair) => a[ 0 ] === b[ 0 ] && a[ 1 ] === b[ 1 ];

type Parts = ReadonlyMap<string, CanvasPart>;
type Held = NonNullable<ReturnType<Seen[ 'axesOf' ]>>;

/** both from the corner of the section it stands in, or of the canvas */
interface Rect {
  at:   Pair;
  size: Pair;
}

interface Wanted extends Rect {
  /** none for a part that is new */
  id?:      string | undefined;
  section?: string | undefined;
}

interface Landing extends Rect {
  /** as all else stood aside when he let go, and goes on to */
  hold: Hold;
  /** where it is seen once it stands there: the outline of its place */
  seen: Rect;
}

const SIDES = ([ 0, 1 ] as const).flatMap((axis) => [
  { axis, isBefore: true },
  { axis, isBefore: false },
]);
type Side = (typeof SIDES)[ number ];

interface Spot {
  at:   number;
  /** how far from his wish it is seen */
  far:  number;
  seen: number;
}

interface Places {
  beside:  () => Spot[];
  nearest: Spot;
}

interface Own {
  /** as he sees it, and as the file has it */
  size: Pair;
  was:  Pair;
}
