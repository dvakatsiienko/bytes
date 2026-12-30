import {
  isArrow,
  isLevel,
  isLoose,
  isPlaced,
  isWithin,
  kindOf,
  leansOn,
  looseWord,
  readLoose,
  sectionsAround,
} from '../wire/index.ts';
import type { Arrow, BlueprintPart, Placed } from '../wire/index.ts';
import { faultsOf, sayFault } from './check.ts';
import type { Fault } from './check.ts';
import { insides, pinsOf, wayOut } from './kept.ts';
import { LETTERS, lettersOf, SIGN, titleSize } from './part-size.ts';
import type { Titled } from './part-size.ts';
import { MARGIN, onGrid } from './place-parts.ts';
import type { Pair } from './place-parts.ts';
import { isOn, routesOf } from './routes.ts';

/**
 * A level is a section that opens and closes. The file holds the closed places alone, and what sits in a level stands in it as it
 * does once it is open. How the drawing looks with some of them open is worked out here, for the page, the picture and
 * the check alike, so opening one writes nothing and closing it gives every place back. On his page it lies over the rest
 * (`seenOver`); a picture and the check have no layers, so there the rest stands aside.
 */

/** at most so many parts in the top view, and in each level */
export const MOST_PARTS = 9;

/**
 * The drawing as it is seen with these levels open: what a closed one holds is away, and what stands beside an open one stands
 * aside. `held` keeps all where he saw it after each edit of his own, and as large, his steps back too: the rest stays still
 * until a level opens or closes, or somebody else changes what stands there.
 */
export const seenWith = (
  parts: Parts,
  open: ReadonlySet<string>,
  held?: Hold,
  /** after an edit of his: how all goes on to stand aside, by its section; `isAnew` where only what he sized is taken along */
  carried?: ReadonlyMap<string | undefined, Frame & { isAnew: boolean }>,
  /** an open level lies over all else, which stays where it is */
  isOver = false,
): Seen => {
  const partsIn = heldBy(parts);
  // most drawings have none, and each edit asks
  if (![ ...parts.values() ].some(isLevel))
    return {
      // an undo may bring a level back
      after:   (next) => seenWith(next, open, held, undefined, isOver),
      axesOf:  () => undefined,
      beside:  () => [],
      bundles: new Map(),
      drawnAs: (id) => id,
      fileAt:  (_section, at) => at,
      hold:    () => held ?? { frames: new Map(), times: 1 },
      offOf:   () => undefined,
      parts,
      seenAt:  (_section, at) => at,
      times:   1,
    };
  const places = new Map<string, { at: Pair; part: Placed; size: Pair }>();
  const stretches = new Map<string | undefined, Stretch>();
  let times = held?.times ?? 1;

  /**
   * Puts what sits in one section in its place, and says how far each of its sides was stretched. Open levels make the
   * drawing larger, so at «fit all» its letters get smaller: what stands in the top view is then drawn so many times larger,
   * with room for letters that can still be read.
   */
  const place = (section: string | undefined, larger = 1): Stretch => {
    const own = (partsIn.get(section) ?? []).map(([ id, part ]) => {
      const [ w, h ] = part.size;
      // small letters have further to go until they can be read
      const by = larger * Math.max(1, LETTERS / lettersOf(part).size);
      if (kindOf(id) !== 'section' || (isLevel(part) && !open.has(id)))
        return {
          id,
          isScaled: true,
          part,
          size:     (larger === 1
            ? part.size
            : [ Math.ceil(w * by), Math.ceil(h * by) ]) as Pair,
        };
      const inside = place(id);
      // what it holds may be narrow, and its title is read too
      const title = titleSize(part)[ 0 ] + (isLevel(part) ? SIGN : 0);
      const least = larger === 1 ? 0 : onGrid(title * by);
      const opened: Pair = [
        Math.max(w, least, inside.reach[ 0 ] + MARGIN),
        Math.max(h, inside.reach[ 1 ] + MARGIN),
      ];
      // what stands beside it knows its tile alone
      if (isOver && isLevel(part)) return { id, opened, part, size: part.size };

      return {
        id,
        part,
        size: (isLevel(part)
          ? opened
          : [
              // its own edge moves with what stands in it, and by as much
              Math.max(least, inside.along.to(w)),
              inside.down.to(h),
            ]) as Pair,
      };
    });
    const last = carried?.get(section);
    const frame =
      last && !last.isAnew
        ? undefined
        : frameOf(held?.frames.get(section) ?? [], own);
    const kept = frame ?? (last?.isAnew ? undefined : last);
    const [ along, down ] = kept
      ? [ kept.along, kept.down ]
      : (([ 0, 1 ] as const).map((axis) =>
          stretched(
            own.map(({ isScaled, part: { at, size: was }, size }) => ({
              from: at[ axis ],
              is:   size[ axis ],
              isScaled,
              was:  was[ axis ],
            })),
          ),
        ) as [Stretch[ 'along' ], Stretch[ 'down' ]]);
    // what he sized over the room of a level goes back once that room is gone
    const isRoomSame =
      last !== undefined &&
      own.every(({ part: { at } }) =>
        isPair(seenBy(last, at), seenBy({ along, down }, at)),
      );
    const offs =
      kept?.offs ?? (isRoomSame ? last.offs : new Map<string, Pair>());
    const reach: Pair = [ 0, 0 ];

    for (const { id, opened, part, size } of own) {
      const at = plus(seenBy({ along, down }, part.at), offs.get(id) ?? [ 0, 0 ]);
      places.set(id, { at, part, size: opened ?? size });
      reach[ 0 ] = Math.max(reach[ 0 ], at[ 0 ] + size[ 0 ]);
      reach[ 1 ] = Math.max(reach[ 1 ], at[ 1 ] + size[ 1 ]);
    }

    const stretch = { along, down, frame, offs, own, reach };
    stretches.set(section, stretch);

    return stretch;
  };
  place(undefined, times);
  /** how many times smaller his window shows all of it */
  const smallerBy = () => {
    const top = [ ...places.values() ].filter(
      ({ part }) => part.in === undefined,
    );

    return Math.max(
      1,
      ...([ 0, 1 ] as const).map(
        (axis) =>
          (Math.max(...top.map(({ at, size }) => at[ axis ] + size[ axis ])) -
            Math.min(...top.map(({ at }) => at[ axis ]))) /
          ROOM[ axis ],
      ),
    );
  };

  // larger parts make the drawing larger in turn, and by less each time
  for (
    let tries = 0;
    !isOver && held === undefined && open.size > 0 && tries < 8;
    tries += 1
  ) {
    // the page's letters are whole px
    const next = Math.min(
      MOST_TIMES,
      Math.ceil(LEAST_SEEN * smallerBy() * SPARE) / LETTERS,
    );
    if (next <= times) break;
    times = next;
    place(undefined, times);
  }
  const seen = new Map(
    [ ...places ].map(([ id, { at, part, size }]) => [
      id,
      sameAside(part, at, size),
    ]),
  );
  const seenAt: Seen[ 'seenAt' ] = (section, [ x, y ]) => {
    const { along, down } = stretches.get(section) ?? {};

    return [ along?.to(x) ?? x, down?.to(y) ?? y ];
  };
  const { arrows, bundles, drawnAs } = seenArrows(parts, seen, (end) => {
    const loose = readLoose(end);
    if (!loose) return undefined;
    const { at, in: section } = loose;
    // away in a closed level, or in one that is in there
    if (
      section !== undefined &&
      (!seen.has(section) ||
        (isLevel(parts.get(section)) && !open.has(section)))
    )
      return { away: section };

    return { word: looseWord({ at: seenAt(section, [ ...at ]), in: section }) };
  });

  const hold = (): Hold => ({
    frames: new Map([
      ...(held?.frames ?? []),
      ...[ ...stretches ].map(([ section, { along, down, frame, offs, own }]) => {
        const all = held?.frames.get(section) ?? [];

        // the one he sees now is the last one
        return [
          section,
          [
            ...all.filter((one) => one !== frame).slice(-MOST_FRAMES),
            frame ?? { along, down, offs, own },
          ],
        ] as const;
      }),
    ]),
    times,
  });

  return {
    after: (next, put, { isAnew = false, round } = {}) =>
      seenWith(
        next,
        open,
        hold(),
        new Map<string | undefined, Frame & { isAnew: boolean }>([
          ...(round
            ? [ [ round.id, { ...round, isAnew: false, own: [] }] as const ]
            : []),
          ...[ ...stretches ].map(([ section, stretch ]) => {
            const by = cornerMoved(section, parts, next);
            const axes = {
              along: fromCorner(stretch.along, by[ 0 ]),
              down:  fromCorner(stretch.down, by[ 1 ]),
            };
            const partIn = (id: string) => {
              const part = next.get(id);

              return isPlaced(part) && part.in === section ? part : undefined;
            };
            const offs = new Map(
              [ ...stretch.offs ].filter(([ id ]) => partIn(id)),
            );
            const his = put && partIn(put.id);
            if (put && his) {
              const [ x, y ] = seenBy(axes, his.at);
              offs.set(put.id, [ put.at[ 0 ] - x, put.at[ 1 ] - y ]);
            }

            return [
              section,
              { ...axes, isAnew, offs, own: stretch.own },
            ] as const;
          }),
        ]),
        isOver,
      ),
    axesOf: (section) => stretches.get(section),
    beside: (section) => stretches.get(section)?.own ?? [],
    bundles,
    drawnAs,
    fileAt: (section, [ x, y ]) => {
      const { along, down } = stretches.get(section) ?? {};

      return [ Math.round(along?.from(x) ?? x), Math.round(down?.from(y) ?? y) ];
    },
    hold,
    offOf: (id, section) => stretches.get(section)?.offs.get(id),
    // in the order of the drawing itself
    parts: new Map(
      [ ...parts.keys() ].flatMap((id) => {
        const part = seen.get(id) ?? arrows.get(id);

        return part ? [ [ id, part ] as const ] : [];
      }),
    ),
    seenAt,
    times,
  };
};

/** the drawing as his page shows it: an open level lies over the rest, which stays where it is, and closes into its tile again */
export const seenOver = (
  parts: Parts,
  open: ReadonlySet<string>,
  held?: Hold,
) => seenWith(parts, open, held, undefined, true);

/** his last edit after which the same parts stood there, where they do, and seen as large */
const frameOf = (frames: readonly Frame[], own: readonly Beside[]) => {
  const now = new Map(own.map((one) => [ one.id, one ]));

  return frames.findLast(
    (frame) =>
      frame.own.length === now.size &&
      frame.own.every(({ id, part, size }) => {
        const one = now.get(id);

        return (
          one !== undefined &&
          isPair(one.part.at, part.at) &&
          isPair(one.size, size)
        );
      }),
  );
};
/** so many steps back all stands as he left it */
const MOST_FRAMES = 100;

/** by its left or top side he moves the corner all in a section is counted from, and what stands in it stays */
const cornerMoved = (
  section: string | undefined,
  parts: Parts,
  next: Parts,
): Pair => {
  const [ was, is ] = [ parts, next ].map((all) => all.get(section ?? ''));
  if (!isPlaced(was) || !isPlaced(is) || isPair(was.size, is.size))
    return [ 0, 0 ];

  return [ was.at[ 0 ] - is.at[ 0 ], was.at[ 1 ] - is.at[ 1 ] ];
};

const plus = (a: Pair, b: Pair): Pair => [ a[ 0 ] + b[ 0 ], a[ 1 ] + b[ 1 ] ];
/** the same places, counted from a corner that went `by` further out, in the file and as he sees it */
const fromCorner = (axis: Axis, by: number): Axis => {
  if (by === 0) return axis;
  const out = axis.to(-by);

  return {
    from: (seen) => axis.from(seen + out) + by,
    to:   (at) => axis.to(at - by) - out,
  };
};
const seenBy = (
  { along, down }: Pick<Frame, 'along' | 'down'>,
  at: Pair,
): Pair => [ along.to(at[ 0 ]), down.to(at[ 1 ]) ];

const isPair = (a: Pair, b: Pair) => a[ 0 ] === b[ 0 ] && a[ 1 ] === b[ 1 ];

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

/** letters this high in his window can be read */
export const LEAST_SEEN = 11;
/** what a window of 1,440 by 900 leaves for a whole drawing, its pads and the bars over it taken off */
const ROOM = [ 1340, 740 ] as const;
const MOST_TIMES = 3;
const SPARE = 1.01;

/**
 * Where a place on one axis goes once some spans on it are longer. Only a longer span moves what comes after it, and two over each other
 * move it once. What came after a part still does, so nothing lies on another that did not before.
 */
export const stretched = (spans: readonly Span[]): Axis => {
  const longer = spans.filter(({ is, was }) => is > was);
  const edges = [
    ...new Set(longer.flatMap(({ from, was }) => [ from, from + was ])),
  ].toSorted((a, b) => a - b);
  const ending = Map.groupBy(longer, ({ from, was }) => from + was);
  const now: number[] = [];
  const nowAt = new Map<number, number>();

  for (const [ index, edge ] of edges.entries()) {
    const least = (now[ index - 1 ] ?? edge) + edge - (edges[ index - 1 ] ?? edge);
    const is = (ending.get(edge) ?? []).reduce(
      (most, one) => Math.max(most, (nowAt.get(one.from) ?? one.from) + one.is),
      least,
    );
    now.push(is);
    nowAt.set(edge, is);
  }
  /** how many open levels lie over the stretch after each edge */
  const opened = new Map<number, number>();

  for (const { from, isScaled, was } of longer) {
    if (isScaled) continue;
    opened.set(from, (opened.get(from) ?? 0) + 1);
    opened.set(from + was, (opened.get(from + was) ?? 0) - 1);
  }
  let over = 0;
  /** a place in one that is only drawn larger is as far in it as before; an open level has room at its end that the file does not know */
  const isEven = edges.map((edge) => {
    over += opened.get(edge) ?? 0;

    return over === 0;
  });
  const along = (
    at: number,
    [ here, there ]: readonly [readonly number[], readonly number[]],
  ) => {
    const index = lastUpTo(here, at);
    const [ start, end ] = [ here[ index ], here[ index + 1 ] ];
    if (start === undefined) return { index, is: at };
    const by =
      isEven[ index ] && end !== undefined && end > start
        ? ((there[ index + 1 ] as number) - (there[ index ] as number)) /
          (end - start)
        : 1;

    return { index, is: (there[ index ] as number) + (at - start) * by };
  };

  return {
    from: (at) => {
      const { index, is } = along(at, [ now, edges ]);
      const after = edges[ index + 1 ];
      const seenAfter = now[ index + 1 ];
      if (
        index < 0 ||
        after === undefined ||
        seenAfter === undefined ||
        is < after
      )
        return is;

      // room that is there only while it is open: the nearer end of it
      return seenAfter - at < is - after ? after : after - 1;
    },
    to: (at) => along(at, [ edges, now ]).is,
  };
};

/** where the last one up to `at` stands in a sorted list; -1 before the first */
const lastUpTo = (sorted: readonly number[], at: number) => {
  let [ low, high ] = [ 0, sorted.length ];

  while (low < high) {
    const middle = (low + high) >> 1;
    if ((sorted[ middle ] as number) <= at) low = middle + 1;
    else high = middle;
  }

  return low - 1;
};

/** an arrow into a closed level ends on it, and several that run alike then are one, which says how many */
const seenArrows = (
  parts: Parts,
  seen: Parts,
  /** an end that goes nowhere yet: the section it is away in, or the word for where it is seen; none for a part */
  looseAs: (end: string) => { away: string } | { word: string } | undefined,
) => {
  const endOf = (id: string): string => {
    const loose = looseAs(id);
    if (loose && 'word' in loose) return loose.word;
    let at = loose?.away ?? id;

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
    const isLed = [
      [ from, part.from ],
      [ to, part.to ],
    ].some(([ now = '', its ]) => now !== its && !isLoose(now));
    // both ends are in there
    if (isLed && from === to) continue;
    const key = `${ from } ${ to }`;
    const one = alike.get(key);
    if (one && (isLed || one.isLed)) {
      one.ids.push(id);
      one.isLed = true;
      const { colour, fromAt, line, toAt, ...rest } = one.arrow;
      const its = ledTo(part, from, to);
      // where they run otherwise the one drawn for all says nothing of it
      one.arrow = {
        ...rest,
        ...(colour && colour === its.colour ? { colour } : {}),
        ...(fromAt && fromAt === its.fromAt ? { fromAt } : {}),
        ...(line && line === its.line ? { line } : {}),
        ...(toAt && toAt === its.toAt ? { toAt } : {}),
      };
    } else
      alike.set(one ? `${ key } ${ id }` : key, {
        arrow:
          from === part.from && to === part.to ? part : ledTo(part, from, to),
        ids: [ id ],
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

/** an arrow to a part in a closed level ends on that one as the layout likes: its own place is for when the level is open */
const ledTo = (part: Arrow, from: string, to: string): Arrow => {
  const { fromAt, toAt, ...rest } = part;

  return {
    ...rest,
    from,
    to,
    ...(fromAt && from === part.from ? { fromAt } : {}),
    ...(toAt && to === part.to ? { toAt } : {}),
  };
};

/** the levels a part sits in, the outermost first: to be seen it needs them open */
export const levelsAround = (parts: Parts, id: string) =>
  sectionsAround(parts, id).filter((one) => isLevel(parts.get(one)));

/** the levels that have to be open for all of it to be seen: a level itself too, and both ends of an arrow */
export const levelsFor = (parts: Parts, id: string): string[] => {
  const part = parts.get(id);
  if (part && isArrow(part))
    return [ part.from, part.to ].flatMap((end) => {
      const on = leansOn(end);
      if (on === undefined) return [];

      return isLoose(end) ? levelsFor(parts, on) : levelsAround(parts, on);
    });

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
export const openSize = (parts: Parts, id: string, title: Titled): Pair => {
  const [ wide, high ] = titleSize(title);
  const own = heldBy(parts).get(id) ?? [];

  return [
    Math.max(wide, ...own.map(([ , { at, size }]) => at[ 0 ] + size[ 0 ] + MARGIN)),
    Math.max(high, ...own.map(([ , { at, size }]) => at[ 1 ] + size[ 1 ] + MARGIN)),
  ];
};

/**
 * What else changes in the file once a section is that large there: what stands beside it moves aside, up to the level around it.
 * What a hand put there never does, nor what lies on that or under it. Where that leaves too little room, only what is in the way moves.
 */
export const besideGrown = (
  parts: Parts,
  id: string,
  size: Pair,
): { moved: ReadonlyMap<string, Placed> } | { refused: string } => {
  const held = insides(parts);
  const pins = pinsOf(parts, held);
  const moved = new Map<string, Placed>();
  const noRoom = (stay: readonly string[], pinned: readonly string[]) => ({
    refused: `${ id } needs the room where ${ stay.join(', ') } ${ stay.length > 1 ? 'stand' : 'stands' }, and ${ wayOut(parts, [ ...new Set(pinned) ], true) }`,
  });
  let [ grown, is ] = [ id, size ];

  for (;;) {
    const part = parts.get(grown);
    if (!isPlaced(part)) break;
    const own = held.get(part.in) ?? [];
    const [ along, down ] = ([ 0, 1 ] as const).map((axis) =>
      stretched([{ from: part.at[ axis ], is: is[ axis ], was: part.size[ axis ] }]),
    ) as [Axis, Axis];
    const itself = [ grown, part, sameAside(part, part.at, is) ] as const;
    const others = own
      .filter(([ one ]) => one !== grown)
      .map(([ one, its ]): Shift => [
        one,
        its,
        sameAside(its, [ along.to(its.at[ 0 ]), down.to(its.at[ 1 ]) ], its.size),
      ]);
    const stays = staying(others, pins);
    const free = others.filter(
      ([ one, before, after ]) => before !== after && !stays.has(one),
    );
    /** one for each pin that is in the way: the one that has it before one that only lies on it */
    const hitBy = (movers: readonly Shift[]) => {
      const hits = others.flatMap(([ one, its ]) =>
        stays.has(one) && movers.some((mover) => isNewlyOn(mover, its))
          ? [ one ]
          : [],
      );
      const isPin = (one: string) => stays.get(one) === one;

      return [
        ...new Map(
          [
            ...hits.filter((one) => !isPin(one)).toReversed(),
            ...hits.filter(isPin),
          ].map((one) => [ stays.get(one), one ]),
        ).values(),
      ];
    };
    let movers = [ itself, ...free ];
    const isTight = hitBy(movers).length > 0;
    if (isTight) movers = [ itself, ...inTheWay(itself, free) ];
    const hits = hitBy(movers);
    if (hits.length > 0)
      return noRoom(
        hits,
        hits.map((one) => stays.get(one) ?? one),
      );

    for (const [ one, , after ] of movers) moved.set(one, after);

    const around = part.in === undefined ? undefined : parts.get(part.in);
    if (part.in === undefined || !isPlaced(around) || isLevel(around)) break;
    grown = part.in;
    is = isTight
      ? (([ 0, 1 ] as const).map((axis) =>
          Math.max(
            around.size[ axis ],
            ...movers.map(
              ([ , , { at, size: its }]) => at[ axis ] + its[ axis ] + MARGIN,
            ),
          ),
        ) as Pair)
      : [ along.to(around.size[ 0 ]), down.to(around.size[ 1 ]) ];
  }
  const far = pinnedElsewhere(parts, moved);

  return far === undefined ? { moved } : noRoom([ far ], [ far ]);
};

/** a part that stays where a hand put it, or lies on such a one or under it, each with the one that has the pin */
const staying = (
  own: readonly Shift[],
  pins: (id: string) => readonly string[],
): ReadonlyMap<string, string> => {
  let last = own.filter(([ id ]) => pins(id).length > 0);
  const stays = new Map(last.map(([ id ]) => [ id, id ]));

  while (last.length > 0) {
    const next: Shift[] = [];

    for (const one of own) {
      if (stays.has(one[ 0 ])) continue;
      const by = last.find(([ , its ]) => isOn(rectOf(one[ 1 ]), rectOf(its), 0));
      if (!by) continue;
      stays.set(one[ 0 ], stays.get(by[ 0 ]) ?? by[ 0 ]);
      next.push(one);
    }
    last = next;
  }

  return stays;
};

/** of these the ones that what grew would lie on, or one that makes room for it, and what lies on those */
const inTheWay = (grown: Shift, free: readonly Shift[]) => {
  const way: Shift[] = [];
  let rest = free;
  let last = [ grown ];

  while (last.length > 0) {
    const next = rest.filter(([ , its ]) =>
      last.some(
        (one) =>
          isNewlyOn(one, its) ||
          (one !== grown && isOn(rectOf(one[ 1 ]), rectOf(its), 0)),
      ),
    );
    rest = rest.filter((one) => !next.includes(one));
    way.push(...next);
    last = next;
  }

  return way;
};

/** it lies on that one from now on, and did not before */
const isNewlyOn = ([ , before, after ]: Shift, its: Placed) =>
  isOn(rectOf(after), rectOf(its), 0) && !isOn(rectOf(before), rectOf(its), 0);

/** a pinned part that sits in another section, and that something that hangs out of its own now lies on */
const pinnedElsewhere = (parts: Parts, moved: ReadonlyMap<string, Placed>) => {
  const spotsIn = (all: Parts) => (id: string) => {
    let part = all.get(id);
    if (!isPlaced(part)) return undefined;
    let [ x, y ] = part.at;
    const [ w, h ] = part.size;

    while (isPlaced(part) && part.in !== undefined) {
      const around = all.get(part.in);
      // two are seen beside each other only in one level
      if (!isPlaced(around) || isLevel(around)) break;
      x += around.at[ 0 ];
      y += around.at[ 1 ];
      part = around;
    }

    return {
      level: isPlaced(part) ? part.in : undefined,
      rect:  { h, w, x, y },
    };
  };
  const [ was, is ] = [ spotsIn(parts), spotsIn(new Map([ ...parts, ...moved ])) ];
  const movers = [ ...moved ].flatMap(([ id, { in: section }]) => {
    const [ before, after ] = [ was(id), is(id) ];

    return parts.get(id) === moved.get(id) || !before || !after
      ? []
      : [{ after, before, id, section }];
  });

  return [ ...parts ].find(([ id, part ]) => {
    if (!isPlaced(part) || part.pin !== true) return false;
    const its = is(id);
    if (!its) return false;
    const around = sectionsAround(parts, id);

    return movers.some(
      ({ after, before, id: mover, section }) =>
        section !== part.in &&
        !around.includes(mover) &&
        after.level === its.level &&
        isOn(after.rect, its.rect, 0) &&
        !isOn(before.rect, its.rect, 0) &&
        !isWithin(parts, mover, id),
    );
  })?.[ 0 ];
};

const rectOf = ({ at: [ x, y ], size: [ w, h ] }: Placed) => ({ h, w, x, y });

/** the parts that lie on another, however it is looked at */
export const crowdsSeen = (parts: Parts) =>
  faultsSeen(parts, () => new Map()).filter(
    ({ is }) => is === 'on each other' || is === 'on a section',
  );

/** what reads badly however it is looked at: closed, each level open alone, and all of them open last */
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

type Parts = ReadonlyMap<string, BlueprintPart>;
/** a part as it stands and as it would */
type Shift = readonly [id: string, before: Placed, after: Placed];

export interface Span {
  from:      number;
  /** how long it is seen, and how long the file has it */
  is:        number;
  /** it is drawn larger as a whole; none for a level that is open */
  isScaled?: boolean | undefined;
  was:       number;
}

/** the way between a place in the file and where it is seen, on one axis */
export interface Axis {
  from: (seen: number) => number;
  to:   (at: number) => number;
}

/** how all stands aside in one section while these parts stand in it */
interface Frame {
  along: Axis;
  down:  Axis;
  own:   readonly Beside[];
  /** how far from there a part is seen that he made larger or smaller: the sides he does not hold stay, wherever its place in the file leads */
  offs:  ReadonlyMap<string, Pair>;
}

interface Stretch extends Frame {
  /** the one it is held by */
  frame: Frame | undefined;
  /** the far corner of all that stands in it */
  reach: Pair;
}

/** one of the parts that stand in one section together, and how large it is seen */
export interface Beside {
  id:        string;
  /** drawn larger as a whole; none for a section, whose size comes from what it holds */
  isScaled?: boolean | undefined;
  /** as large as he sees it, where it lies open over what stands beside it */
  opened?:   Pair | undefined;
  part:      Placed;
  size:      Pair;
}

/** how the drawing stood aside after each edit of his, by the section */
export interface Hold {
  frames: ReadonlyMap<string | undefined, readonly Frame[]>;
  times:  number;
}

export interface Seen {
  /** the drawing after an edit of his: all he did not move stands aside as it does now, and that one part is seen right there */
  after: (
    next: Parts,
    put?: { at: Pair; id: string },
    how?: {
      /** an open level takes its room along */
      isAnew?: boolean;
      /** how all stands in the section he drew round parts that are there */
      round?:  Omit<Frame, 'own'> & { id: string };
    },
  ) => Seen;
  axesOf: (
    section: string | undefined,
  ) => Pick<Frame, 'along' | 'down'> | undefined;
  /** what stands in that section, or in the top view */
  beside:  (section: string | undefined) => readonly Beside[];
  /** the arrows that stand for several, by the one that is drawn */
  bundles: ReadonlyMap<string, readonly string[]>;
  /** the part that stands for this one: itself, the arrow it is drawn as, or the closed level it is in */
  drawnAs: (id: string) => string;
  /** a spot from the corner of a section, or of the blueprint: where it is in the file, and where it is seen */
  fileAt:  (section: string | undefined, at: Pair) => Pair;
  /** all goes on to stand aside as it does now, and as it did after each edit before */
  hold:    () => Hold;
  /** how far a part he sized is seen from where its place leads */
  offOf:   (id: string, section: string | undefined) => Pair | undefined;
  parts:   Parts;
  seenAt:  (section: string | undefined, at: Pair) => Pair;
  /** how many times larger a closed part of the top view is drawn */
  times:   number;
}
