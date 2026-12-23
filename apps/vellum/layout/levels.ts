import { isArrow, isLevel, isPlaced, kindOf } from '../wire/index.ts';
import type { Arrow, CanvasPart, Placed } from '../wire/index.ts';
import { faultsOf, sayFault } from './check.ts';
import type { Fault } from './check.ts';
import { LETTERS, titleSize } from './part-size.ts';
import { MARGIN, onGrid } from './place-parts.ts';
import type { Pair } from './place-parts.ts';
import { routesOf } from './routes.ts';

/**
 * A level is a section that opens and closes. The file holds the closed places alone, and what sits in a level stands in it as it
 * does once it is open. How the drawing looks with some of them open is worked out here, for the page, the picture and
 * the check alike, so opening one writes nothing and closing it gives every place back.
 */

/** at most so many parts in the top view, and in each level */
export const MOST_PARTS = 9;

/** the drawing as it is seen with these levels open: what a closed one holds is away, and what stands beside an open one stands aside */
export const seenWith = (parts: Parts, open: ReadonlySet<string>): Seen => {
  const held = heldBy(parts);
  // most drawings have none, and each edit asks
  if (![ ...parts.values() ].some(isLevel))
    return {
      bundles: new Map(),
      drawnAs: (id) => id,
      fileAt:  (_section, at) => at,
      parts,
      seenAt:  (_section, at) => at,
    };
  const seen = new Map<string, CanvasPart>();
  const stretches = new Map<string | undefined, Stretch>();

  /**
   * Puts what sits in one section in its place, and says how far each of its sides was stretched. Open levels make the
   * drawing larger, so at «fit all» its letters get smaller: what stands in the top view is then drawn so many times larger,
   * with room for letters that can still be read.
   */
  const place = (section: string | undefined, times = 1): Stretch => {
    const own = (held.get(section) ?? []).map(([ id, part ]) => {
      const [ w, h ] = part.size;
      if (kindOf(id) !== 'section' || (isLevel(part) && !open.has(id)))
        return {
          id,
          part,
          size: (times === 1
            ? part.size
            : [ onGrid(w * times), onGrid(h * times) ]) as Pair,
        };
      const inside = place(id);
      // what it holds may be narrow, and its title is read too
      const least = times === 1 ? 0 : onGrid(titleSize(part.text)[ 0 ] * times);

      return {
        id,
        part,
        size: (isLevel(part)
          ? [
              Math.max(w, least, inside.reach[ 0 ] + MARGIN),
              Math.max(h, inside.reach[ 1 ] + MARGIN),
            ]
          : [
              // its own edge moves with what stands in it, and by as much
              Math.max(least, inside.along.to(w)),
              inside.down.to(h),
            ]) as Pair,
      };
    });
    const [ along, down ] = ([ 0, 1 ] as const).map((axis) =>
      stretched(
        own.map(({ part: { at, size: was }, size }) => ({
          from: at[ axis ],
          is:   size[ axis ],
          was:  was[ axis ],
        })),
      ),
    ) as [Stretch[ 'along' ], Stretch[ 'down' ]];
    const reach: Pair = [ 0, 0 ];

    for (const { id, part, size } of own) {
      const at: Pair = [ along.to(part.at[ 0 ]), down.to(part.at[ 1 ]) ];
      seen.set(id, sameAside(part, at, size));
      reach[ 0 ] = Math.max(reach[ 0 ], at[ 0 ] + size[ 0 ]);
      reach[ 1 ] = Math.max(reach[ 1 ], at[ 1 ] + size[ 1 ]);
    }

    const stretch = { along, down, reach };
    stretches.set(section, stretch);

    return stretch;
  };
  let { reach } = place(undefined);
  const corner = ([ 0, 1 ] as const).map((axis) =>
    Math.min(...(held.get(undefined) ?? []).map(([ , { at }]) => at[ axis ])),
  ) as Pair;

  // larger parts make the drawing larger in turn, and by less each time
  for (let times = 1, tries = 0; open.size > 0 && tries < 8; tries += 1) {
    const smaller = Math.max(
      1,
      (reach[ 0 ] - corner[ 0 ]) / ROOM[ 0 ],
      (reach[ 1 ] - corner[ 1 ]) / ROOM[ 1 ],
    );
    // the page's letters are whole px
    const next = Math.min(
      MOST_TIMES,
      Math.ceil(LEAST_SEEN * smaller * SPARE) / LETTERS,
    );
    if (next <= times) break;
    times = next;
    ({ reach } = place(undefined, times));
  }
  const { arrows, bundles, drawnAs } = seenArrows(parts, seen);

  return {
    bundles,
    drawnAs,
    fileAt: (section, [ x, y ]) => {
      const { along, down } = stretches.get(section) ?? {};

      return [ along?.from(x) ?? x, down?.from(y) ?? y ];
    },
    // in the order of the drawing itself
    parts: new Map(
      [ ...parts.keys() ].flatMap((id) => {
        const part = seen.get(id) ?? arrows.get(id);

        return part ? [ [ id, part ] as const ] : [];
      }),
    ),
    seenAt: (section, [ x, y ]) => {
      const { along, down } = stretches.get(section) ?? {};

      return [ along?.to(x) ?? x, down?.to(y) ?? y ];
    },
  };
};

/** a part object made anew is drawn anew, so one that did not move is itself, and one that did is made once */
const sameAside = (part: Placed, at: Pair, size: Pair): Placed => {
  const isSame = (one: Placed) =>
    one.at[ 0 ] === at[ 0 ] &&
    one.at[ 1 ] === at[ 1 ] &&
    one.size[ 0 ] === size[ 0 ] &&
    one.size[ 1 ] === size[ 1 ];
  if (isSame(part)) return part;
  const last = aside.get(part);
  if (last && isSame(last)) return last;
  const made = { ...part, at, size };
  aside.set(part, made);

  return made;
};
const aside = new WeakMap<Placed, Placed>();

/** letters this high on his screen can be read */
export const LEAST_SEEN = 11;
/** what a window of 1,440 by 900 leaves for a whole drawing, its pads and the bars over it taken off */
const ROOM = [ 1340, 740 ] as const;
const MOST_TIMES = 3;
const SPARE = 1.01;

/**
 * Where a place on one axis goes once some spans on it are longer. Only a longer span moves what comes after it, and two over each other
 * move it once. What came after a part still does, so nothing lies on another that did not before.
 */
const stretched = (spans: readonly Span[]): Axis => {
  const longer = spans.filter(({ is, was }) => is > was);
  const edges = [
    ...new Set(longer.flatMap(({ from, was }) => [ from, from + was ])),
  ].toSorted((a, b) => a - b);
  const now = new Map<number, number>();

  for (const [ index, edge ] of edges.entries()) {
    const before = edges[ index - 1 ] ?? edge;
    now.set(
      edge,
      Math.max(
        (now.get(before) ?? before) + edge - before,
        ...longer
          .filter(({ from, was }) => from + was === edge)
          .map(({ from, is }) => (now.get(from) ?? from) + is),
      ),
    );
  }

  const nowOf = (edge: number) => now.get(edge) ?? edge;

  return {
    from: (at) => {
      const index = edges.findLastIndex((one) => nowOf(one) <= at);
      const [ edge, after ] = [ edges[ index ], edges[ index + 1 ] ];
      if (edge === undefined) return at;
      const is = edge + at - nowOf(edge);

      // room that is there only while it is open: the nearer end of it
      return after === undefined || is < after
        ? is
        : nowOf(after) - at < at - (nowOf(edge) + after - edge)
          ? after
          : after - 1;
    },
    to: (at) => {
      const edge = edges.findLast((one) => one <= at);

      return edge === undefined ? at : nowOf(edge) + at - edge;
    },
  };
};

/** an arrow into a closed level ends on it, and several that run alike then are one, which says how many */
const seenArrows = (parts: Parts, seen: Parts) => {
  const endOf = (id: string): string => {
    let at = id;

    for (;;) {
      const part = parts.get(at);
      if (seen.has(at) || !isPlaced(part) || part.in === undefined) return at;
      at = part.in;
    }
  };
  const alike = new Map<
    string,
    { arrow: Arrow; ids: string[]; isLed: boolean }
  >();

  for (const [ id, part ] of parts) {
    if (!isArrow(part)) continue;
    const [ from, to ] = [ endOf(part.from), endOf(part.to) ];
    const isLed = from !== part.from || to !== part.to;
    // both ends are in there
    if (isLed && from === to) continue;
    const key = `${ from } ${ to }`;
    const one = alike.get(key);
    if (one && (isLed || one.isLed)) {
      one.ids.push(id);
      one.isLed = true;
      if (one.arrow.line !== part.line) {
        const { line: _line, ...rest } = one.arrow;
        one.arrow = rest;
      }
    } else
      alike.set(one ? `${ key } ${ id }` : key, {
        arrow: isLed ? { ...part, from, to } : part,
        ids:   [ id ],
        isLed,
      });
  }

  const arrows = new Map<string, Arrow>();
  const bundles = new Map<string, readonly string[]>();
  const headOf = new Map<string, string>();

  for (const { arrow, ids } of alike.values()) {
    const [ first = '' ] = ids;
    arrows.set(
      first,
      ids.length > 1 ? { ...arrow, text: `${ ids.length } arrows` } : arrow,
    );
    if (ids.length > 1) bundles.set(first, ids);

    for (const id of ids) headOf.set(id, first);
  }

  return {
    arrows,
    bundles,
    drawnAs: (id: string) => {
      const part = parts.get(id);

      return part && isArrow(part)
        ? (headOf.get(id) ?? endOf(part.from))
        : endOf(id);
    },
  };
};

/** the levels a part sits in, the outermost first: to be seen it needs them open */
export const levelsAround = (parts: Parts, id: string) => {
  const around: string[] = [];
  let part = parts.get(id);

  while (isPlaced(part) && part.in !== undefined) {
    if (isLevel(parts.get(part.in))) around.unshift(part.in);
    part = parts.get(part.in);
  }

  return around;
};

/** the levels that have to be open for all of it to be seen: a level itself too, and both ends of an arrow */
export const levelsFor = (parts: Parts, id: string): string[] => {
  const part = parts.get(id);
  if (part && isArrow(part))
    return [ part.from, part.to ].flatMap((end) => levelsAround(parts, end));

  return [ ...levelsAround(parts, id), ...(isLevel(part) ? [ id ] : []) ];
};

/** all that sits in a section, at any depth, and in no arrow */
export const insideOf = (parts: Parts, section: string) => {
  const held = heldBy(parts);
  const all = (id: string): string[] =>
    (held.get(id) ?? []).flatMap(([ one ]) => [ one, ...all(one) ]);

  return all(section);
};

/** how large a section is that shows all it holds */
export const openSize = (parts: Parts, id: string, title: string): Pair => {
  const [ wide, high ] = titleSize(title);
  const own = heldBy(parts).get(id) ?? [];

  return [
    Math.max(wide, ...own.map(([ , { at, size }]) => at[ 0 ] + size[ 0 ] + MARGIN)),
    Math.max(high, ...own.map(([ , { at, size }]) => at[ 1 ] + size[ 1 ] + MARGIN)),
  ];
};

/** what else changes in the file once a section is that large there: what stands beside it moves aside, up to the level around it */
export const besideGrown = (parts: Parts, id: string, size: Pair) => {
  const held = heldBy(parts);
  const moved = new Map<string, Placed>();
  let [ grown, is ] = [ id, size ];

  for (;;) {
    const part = parts.get(grown);
    if (!isPlaced(part)) return moved;
    const own = held.get(part.in) ?? [];
    const [ along, down ] = ([ 0, 1 ] as const).map((axis) =>
      stretched([{ from: part.at[ axis ], is: is[ axis ], was: part.size[ axis ] }]),
    ) as [Axis, Axis];

    for (const [ one, { at, size: was }] of own)
      moved.set(
        one,
        sameAside(
          parts.get(one) as Placed,
          [ along.to(at[ 0 ]), down.to(at[ 1 ]) ],
          one === grown ? is : was,
        ),
      );

    const around = part.in === undefined ? undefined : parts.get(part.in);
    if (part.in === undefined || !isPlaced(around) || isLevel(around))
      return moved;
    grown = part.in;
    is = [ along.to(around.size[ 0 ]), down.to(around.size[ 1 ]) ];
  }
};

/** the parts that lie on another, however it is looked at */
export const crowdsSeen = (parts: Parts) =>
  faultsSeen(parts, () => new Map()).filter(
    ({ is }) => is === 'on each other' || is === 'on a section',
  );

/** what reads badly however it is looked at: closed, each level open alone, and all of them open */
export const faultsSeen = (parts: Parts, waysOf = routesOf): Fault[] => {
  const levels = [ ...parts ].flatMap(([ id, part ]) =>
    isLevel(part) ? [ id ] : [],
  );
  const ways = [
    new Set<string>(),
    // a branch can bring thousands of them, and each look costs as much as the whole drawing
    ...(levels.length > MOST_LOOKS
      ? []
      : levels.map((id) => new Set(levelsFor(parts, id)))),
    ...(levels.length > 1 ? [ new Set(levels) ] : []),
  ];
  const all = new Map<string, Fault>();

  for (const open of ways) {
    const { parts: seen } = seenWith(parts, open);

    for (const fault of faultsOf(seen, waysOf(seen)))
      all.set(sayFault(fault), fault);
  }

  return [ ...all.values() ];
};
const MOST_LOOKS = 100;

/** the top view or the section that holds more than a look takes in; only a drawing that has a level is held to it */
export const tooFull = (parts: Parts) => {
  const held = heldBy(parts);
  if (![ ...parts.values() ].some(isLevel)) return [];

  return [ ...held ].flatMap(([ section, own ]) =>
    own.length > MOST_PARTS ? [{ count: own.length, section }] : [],
  );
};

const heldBy = (parts: Parts) =>
  Map.groupBy(
    [ ...parts ].flatMap(([ id, part ]) =>
      isPlaced(part) ? [ [ id, part ] as const ] : [],
    ),
    ([ , part ]: readonly [string, Placed]) => part.in,
  );

type Parts = ReadonlyMap<string, CanvasPart>;

interface Span {
  from: number;
  /** how long it is seen, and how long the file has it */
  is:   number;
  was:  number;
}

/** the way between a place in the file and where it is seen, on one axis */
interface Axis {
  from: (seen: number) => number;
  to:   (at: number) => number;
}

interface Stretch {
  along: Axis;
  down:  Axis;
  /** the far corner of all that stands in it */
  reach: Pair;
}

export interface Seen {
  /** the arrows that stand for several, by the one that is drawn */
  bundles: ReadonlyMap<string, readonly string[]>;
  /** the part that stands for this one: itself, the arrow it is drawn as, or the closed level it is in */
  drawnAs: (id: string) => string;
  /** a spot from the corner of a section, or of the canvas: where it is in the file, and where it is seen */
  fileAt:  (section: string | undefined, at: Pair) => Pair;
  parts:   Parts;
  seenAt:  (section: string | undefined, at: Pair) => Pair;
}
