import {
  isArrow,
  isLevel,
  isPlaced,
  kindOf,
  sectionsAround,
} from '../wire/index.ts';
import type { BlueprintPart, Placed } from '../wire/index.ts';
import { inBestGaps } from './best-gaps.ts';
import { sayFault } from './check.ts';
import type { Fault } from './check.ts';
import { insides, pinsOf, wayOut } from './kept.ts';
import type { Named } from './kept.ts';
import { faultsSeen } from './levels.ts';
import {
  closedSize,
  isCutAt,
  MOST_LINES,
  overAll,
  sizeFor,
  titleSize,
} from './part-size.ts';
import type { Shapes } from './part-size.ts';
import {
  GAPS,
  HIGHEST_COLUMN,
  MARGIN,
  onGrid,
  placeParts,
  TITLE,
  WIDEST_ROW,
} from './place-parts.ts';
import type { Group, Pair, Part } from './place-parts.ts';
import { readOrder } from './reading-order.ts';
import type { Order } from './reading-order.ts';

/**
 * New places for the parts of a drawing, or of one section, in the order they are read now. What a hand put in its place
 * stays there. Nothing at all when one thing would still read badly.
 */
export const tidyParts = (
  parts: Parts,
  section?: string,
  shapes: Shapes = new Map(),
  dug?: Dug,
): Tidied => {
  const added = dug?.added ?? new Map<string, Order>();
  const tidiedWith = (lanes: Added) =>
    tidied(parts, section, shapes, dug && { ...dug, added: lanes });
  const made = tidiedWith(added);
  if (added.size === 0 || parts.size > MANY_PARTS) return made;
  const isRead = (one: Tidied, [ id, late ]: readonly [string, Order]) =>
    'blueprint' in one &&
    orderIn(one.blueprint, id).join() === orderWith(parts, id, late).join();
  const isAsWritten = (one: Tidied) =>
    [ ...added ].every((late) => isRead(one, late));
  if (isAsWritten(made)) return made;

  /** where it reads otherwise it goes in other rows, and the good ones keep theirs */
  const inRows = (rowsOf: (id: string, late: Order) => Order): Added =>
    new Map(
      [ ...added ].map(([ id, late ]) => [
        id,
        isRead(made, [ id, late ]) ? late : rowsOf(id, late),
      ]),
    );

  // three rows of two look like two columns of three: each new one in a row of its own then, else all there is in two
  // columns. Both are narrow, since a wide section pushes what stands beside it away
  for (const lanes of [
    inRows((_id, late) => ({
      flow: 'across',
      rows: late.rows.flat().map((one) => [ one ]),
    })),
    inRows((id, late) => {
      const all = orderWith(parts, id, late);
      const half = Math.ceil(all.length / 2);

      return { flow: 'down', rows: [ all.slice(0, half), all.slice(half) ] };
    }),
  ]) {
    const other = tidiedWith(lanes);
    if (isAsWritten(other)) return other;
  }

  return made;
};

const tidied = (
  parts: Parts,
  section: string | undefined,
  shapes: Shapes,
  dug: Dug | undefined,
): Tidied => {
  let made = tidyOnce(parts, section, shapes, dug);
  const since = dug && { ...dug, added: new Map() };

  // the new places may read in another order now, round a pinned part above all: a second tidy finds nothing left to do
  for (let again = 0; again < AGAIN && 'blueprint' in made; again += 1) {
    if (parts.size > MANY_PARTS) break;
    const next = tidyOnce(made.blueprint, section, shapes, since);
    if ('refused' in next || isSame(next.blueprint, made.blueprint)) break;
    made = next;
  }

  return made;
};
const AGAIN = 3;
/** each look at so many takes a second */
const MANY_PARTS = 600;
/** the last ones of a section that a new part may stand in line with */
const MANY_LINES = 12;
/** a screen that never had a page is as large as its words */
const isSizedByWords = (part: Placed, size: Placed[ 'size' ]) => {
  const sized = sizeFor('screen', part);

  return 'size' in sized && sized.size.join() === size.join();
};
const isSame = (one: Parts, other: Parts) =>
  [ ...one ].every(([ id, part ]) => {
    const its = other.get(id);

    return (
      !isPlaced(part) ||
      (isPlaced(its) &&
        [ ...part.at, ...part.size ].join() === [ ...its.at, ...its.size ].join())
    );
  });

const tidyOnce = (
  parts: Parts,
  section: string | undefined,
  shapes: Shapes,
  dug?: Dug,
): Tidied => {
  const inside = insides(parts);
  const pins = pinsOf(parts, inside);
  const isKept = (id: string) => pins(id).length > 0;
  const wrong: string[] = [];
  const kept = new Set<string>();

  const partOf = ([ id, part ]: Named): Part => {
    const kind = kindOf(id);
    if (kind === 'section') {
      const [ w, h ] = isLevel(part) ? closedSize(part) : titleSize(part);

      return {
        id,
        inner:    groupOf(id),
        isLevel:  isLevel(part),
        isPinned: part.pin,
        // tidied alone it keeps its line with what stands beside it
        size:
          part.pin || id === section
            ? [ Math.max(w, part.size[ 0 ]), Math.max(h, part.size[ 1 ]) ]
            : [ w, h ],
      };
    }
    // a design's screen that is not there now keeps the shape its page had
    const isThere = 'screen' in part && shapes.has(part.screen);
    const isAway =
      'screen' in part && !isThere && !isSizedByWords(part, part.size);
    if (
      kind === 'arrow' ||
      (dug && !isThere && !dug.isSaid(id)) ||
      ((part.pin || isAway) && !isCutAt(kind, part, part.size))
    )
      return { id, isShaped: isAway || isThere, size: part.size };
    const sized = sizeFor(kind, part, shapes);
    if ('lines' in sized) {
      // too long before the dig, and nothing it said
      if (dug && !dug.isSaid(id)) return { id, size: part.size };
      wrong.push(tooLong(id, kind, sized.lines));

      return { id, size: part.size };
    }

    return {
      id,
      isShaped: isThere,
      size:     part.pin
        ? [
            Math.max(sized.size[ 0 ], part.size[ 0 ]),
            Math.max(sized.size[ 1 ], part.size[ 1 ]),
          ]
        : sized.size,
      titleIn: kind === 'text' ? (most) => overAll(part, most) : undefined,
    };
  };
  const pinned = (one: Named) => {
    kept.add(one[ 0 ]);

    return { ...partOf(one), at: one[ 1 ].at };
  };
  const groupOf = (outer?: string): Group => {
    const own = inside.get(outer) ?? [];
    const free = new Map(own.filter(([ id ]) => !isKept(id)));
    const late = outer === undefined ? undefined : dug?.added.get(outer);
    const lateIds = new Set(late?.rows.flat());
    const { flow, rows } = joined(
      readOrder([ ...free ].filter(([ id ]) => !lateIds.has(id)).map(spotOf)),
      late,
    );

    return {
      flow,
      pinned: own.filter(([ id ]) => !free.has(id)).map(pinned),
      rows:   rows.map((row) =>
        row.flatMap((id) => {
          const part = free.get(id);

          return part ? [ partOf([ id, part ]) ] : [];
        }),
      ),
    };
  };
  const alone = section === undefined ? undefined : parts.get(section);
  const group: Group =
    section !== undefined && isPlaced(alone)
      ? { flow: 'across', pinned: [ pinned([ section, alone ]) ], rows: [] }
      : groupOf();
  if (wrong.length > 0) return { refused: wrong.join('; ') };

  /** how deep the section itself sits, since a row in it has less room */
  const depth =
    section === undefined ? 0 : sectionsAround(parts, section).length;
  // what reads badly elsewhere is no reason to leave this section as it is
  const before = new Set(
    dug || section === undefined
      ? []
      : faultsSeen(parts).map((one) => sayFault(one)),
  );
  const wasThere = (one: Fault) =>
    dug ? dug.isOld(one) : before.has(sayFault(one));
  /** an arrow has no place of its own: it is laid out anew when both its ends are, and one of them can move */
  const isLaid = (id: string, places: ReadonlyMap<string, unknown>) => {
    const part = parts.get(id);

    return part && isArrow(part)
      ? places.has(part.from) &&
          places.has(part.to) &&
          !(kept.has(part.from) && kept.has(part.to))
      : places.has(id);
  };
  const isStuck = (one: Fault) =>
    one.parts.every((id) => kept.has(id)) &&
    one.parts.some((id) => pins(id).length > 0);
  const laid = inBestGaps(
    (gap) => {
      const places = placeParts(group, gap, depth);

      return {
        blueprint: new Map(
          [ ...parts ].map(([ id, part ]) => [
            id,
            { ...part, ...places.get(id) } as BlueprintPart,
          ]),
        ),
        places,
      };
    },
    {
      // wider gaps move nothing that a hand put there
      isHopeless: (faults) => faults.some(isStuck),
      isOld:      (one) => dug?.isOld(one) === true,
      isOurs:     (one, { places }) =>
        !wasThere(one) || one.parts.some((id) => isLaid(id, places)),
    },
  );
  if ('laid' in laid) return { blueprint: laid.laid.blueprint };
  const stuck = laid.faults.filter(isStuck);
  const say = (one: Fault) => sayFault(one, dug?.called);

  return {
    refused:
      stuck.length > 0
        ? [ ...Map.groupBy(stuck, (one) => wayOut(parts, one.parts)) ]
            .map(([ way, all ]) => `${ all.map(say).join('; ') }, and ${ way }`)
            .join('. ')
        : `${ whatOf(section, dug) }: ${ laid.faults.map(say).join('; ') }`,
  };
};

const whatOf = (section: string | undefined, dug: Dug | undefined) => {
  if (section === undefined) return "it can't be laid out well";

  return dug
    ? `${ section } can't be laid out well`
    : `${ section } alone can't be laid out well, so tidy the whole blueprint`;
};

/** the parts of a section in the order they are read in, but for the ones a hand put there and these */
const orderIn = (parts: Parts, section: string, but = new Set<string>()) => {
  const inside = insides(parts);
  const pins = pinsOf(parts, inside);

  return readOrder(
    (inside.get(section) ?? [])
      .filter(([ id ]) => pins(id).length === 0 && !but.has(id))
      .map(spotOf),
  ).rows.flat();
};
const orderWith = (parts: Parts, section: string, late: Order) => {
  const ids = late.rows.flat();

  return [ ...orderIn(parts, section, new Set(ids)), ...ids ];
};

/** what is there in the order it is read in, and what is new after it in the rows it was written in */
const joined = (there: Order, late: Order | undefined): Order => {
  if (!late || late.rows.length === 0) return there;
  if (there.rows.length === 0) return late;
  if (there.flow === late.flow)
    return { flow: there.flow, rows: [ ...there.rows, ...late.rows ] };
  const [ lane = [], ...others ] = there.rows;

  // one column is as well some rows of one part, and the other way round
  return others.length === 0
    ? { flow: late.flow, rows: [ ...lane.map((id) => [ id ]), ...late.rows ] }
    : { flow: there.flow, rows: [ ...there.rows, late.rows.flat() ] };
};

/**
 * A place for one more part, after the last one of its section, and nothing else moves. It is read last there: a spot
 * from which the parts would read in another order is no spot for it, so it sticks out of a full section sooner, but
 * not over what stands beside that one while there is another way.
 */
export const spotFor = (
  parts: Parts,
  section: string | undefined,
  [ w, h ]: Pair,
  isSection: boolean,
): Pair => {
  const inside = insides(parts);
  const own = (inside.get(section) ?? []).map(spotOf);
  const around = section === undefined ? undefined : parts.get(section);
  const { flow, rows } = readOrder(own);
  const last = own.find(({ id }) => id === rows.at(-1)?.at(-1));
  if (!last) return around ? [ MARGIN, TITLE ] : [ 0, 0 ];
  // a level is as large as what it holds once it is open
  const tight = isPlaced(around) && !isLevel(around) ? around : undefined;
  const [ right, bottom ] = tight
    ? [ tight.size[ 0 ] - MARGIN, tight.size[ 1 ] - MARGIN ]
    : [ WIDEST_ROW, HIGHEST_COLUMN ];
  const [ gap, between ] = GAPS[ 0 ];
  // his own parts stand on no grid
  const left = onGrid(Math.min(...own.map(({ x }) => x)));
  const top = onGrid(Math.min(...own.map(({ y }) => y)));
  const wide = Math.max(...own.map((one) => one.x + one.w));
  const high = Math.max(...own.map((one) => one.y + one.h));
  const beside: Pair = [ onGrid(last.x + last.w + gap), onGrid(last.y) ];
  const under: Pair = [ onGrid(last.x), onGrid(last.y + last.h + between) ];
  const newRow: Pair = [ left, onGrid(high + between) ];
  const newColumn: Pair = [ onGrid(wide + gap), top ];
  // as the layout puts a short one: in the middle a row looks like no column
  const middleRow: Pair = [
    Math.max(left, onGrid((left + wide - w) / 2)),
    newRow[ 1 ],
  ];
  const middleColumn: Pair = [
    newColumn[ 0 ],
    Math.max(top, onGrid((top + high - h) / 2)),
  ];

  const isFree = ([ x, y ]: Pair) =>
    own.every(
      (one) =>
        x >= one.x + one.w + gap ||
        x + w + gap <= one.x ||
        y >= one.y + one.h + between ||
        y + h + between <= one.y,
    );
  const order = rows.flat().join();
  const isReadLast = ([ x, y ]: Pair) =>
    readOrder([ ...own, { h, id: '', isSection, w, x, y }])
      .rows.flat()
      .join() === `${ order },`;
  // with no edge round it a drawing ends only where its rows, or its columns, are to
  const hasRoom = ([ x, y ]: Pair) =>
    (x + w <= right || (!tight && flow === 'down')) &&
    (y + h <= bottom || (!tight && flow === 'across'));
  const others = tight
    ? (inside.get(tight.in) ?? []).filter(([ id ]) => id !== section)
    : [];
  const isOverOther = ([ x, y ]: Pair) => {
    const [ ox = 0, oy = 0 ] = tight?.at ?? [];

    return others.some(
      ([ , { at, size }]) =>
        ox + x < at[ 0 ] + size[ 0 ] &&
        at[ 0 ] < ox + x + w &&
        oy + y < at[ 1 ] + size[ 1 ] &&
        at[ 1 ] < oy + y + h,
    );
  };
  const middles = [ middleRow, middleColumn ];
  const isRow = flow === 'across';
  const inTurn = isRow
    ? [ beside, newRow, newColumn, ...middles ]
    : [ under, newColumn, newRow, ...middles ];
  // out of its section it goes down sooner than it makes a row longer
  const outTurn = isRow ? [ newRow, beside, newColumn, ...middles ] : inTurn;
  const isGood = (spot: Pair) => isFree(spot) && isReadLast(spot);
  /** in line with one that is there, right after it, or between the two, where it makes no column: first the ones that make the drawing the least larger */
  const inLine = () => {
    const near = own.slice(-MANY_LINES);
    const across = new Set(
      near.flatMap(({ w: long, x }) =>
        [ 0, (long + gap) / 2, long + gap ].map((step) => onGrid(x + step)),
      ),
    );
    const down = new Set(
      near.flatMap(({ h: long, y }) =>
        [ 0, (long + between) / 2, long + between ].map((step) =>
          onGrid(y + step),
        ),
      ),
    );
    const reach = ([ x, y ]: Pair) =>
      Math.max(wide, x + w) + Math.max(high, y + h);

    return [ ...across ]
      .flatMap((x) => [ ...down ].map((y): Pair => [ x, y ]))
      .toSorted((one, other) => reach(one) - reach(other));
  };

  return (
    inTurn.find((spot) => hasRoom(spot) && isGood(spot)) ??
    outTurn.find((spot) => !isOverOther(spot) && isGood(spot)) ??
    outTurn.find(isGood) ??
    inLine().find(isGood) ??
    (isRow ? newRow : newColumn)
  );
};

export const tooLong = (name: string, kind: string, lines: number) =>
  `the words of ${ name } take ${ lines } lines, and a ${ kind } holds ${ MOST_LINES }: say less, or make it a text`;

/** where a part stands, for the order it is read in */
export const spotOf = ([ id, { at, size }]: Named) => ({
  h:         size[ 1 ],
  id,
  isSection: kindOf(id) === 'section',
  w:         size[ 0 ],
  x:         at[ 0 ],
  y:         at[ 1 ],
});

type Parts = ReadonlyMap<string, BlueprintPart>;
/** what is new in a section, by the section: its places say nothing yet */
type Added = ReadonlyMap<string, Order>;

/** what a dig put into a level before it is laid out, and how that is judged */
interface Dug {
  added:  Added;
  /** the name its writer gave a part that has no other yet */
  called: (id: string) => string;
  /** it read badly before, and not by what this dig says */
  isOld:  (fault: Fault) => boolean;
  /** the dig gives it its words */
  isSaid: (id: string) => boolean;
}

export type Tidied = { blueprint: Parts } | { refused: string };
