import { isArrow, isLevel, isPlaced, kindOf } from '../wire/index.ts';
import type { CanvasPart, Placed } from '../wire/index.ts';
import { inBestGaps } from './best-gaps.ts';
import { sayFault } from './check.ts';
import type { Fault } from './check.ts';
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

/**
 * New places for the parts of a drawing, or of one section, in the order they are read now. What a hand put in its place
 * stays there. Nothing at all when one thing would still read badly.
 */
export const tidyParts = (
  parts: Parts,
  section?: string,
  shapes: Shapes = new Map(),
): Tidied => {
  let made = tidyOnce(parts, section, shapes);

  // the new places may read in another order now, round a pinned part above all: a second tidy finds nothing left to do
  for (let again = 0; again < AGAIN && 'canvas' in made; again += 1) {
    if (parts.size > MANY_PARTS) break;
    const next = tidyOnce(made.canvas, section, shapes);
    if ('refused' in next || isSame(next.canvas, made.canvas)) break;
    made = next;
  }

  return made;
};
const AGAIN = 3;
/** each look at so many takes a second */
const MANY_PARTS = 600;
/** a board that never had a page is as large as its words */
const isSizedByWords = (part: Placed, size: Placed[ 'size' ]) => {
  const sized = sizeFor('board', part);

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
): Tidied => {
  const inside = insides(parts);
  const isKept = (id: string): boolean => {
    const part = parts.get(id);

    // a section that moved would take a pinned part with it
    return (
      (isPlaced(part) && part.pin === true) ||
      (inside.get(id) ?? []).some(([ one ]) => isKept(one))
    );
  };
  const wrong: string[] = [];
  const kept = new Set<string>();

  const partOf = ([ id, part ]: Named): Part => {
    const kind = kindOf(id);
    if (kind === 'section') {
      const [ w, h ] = isLevel(part)
        ? closedSize(part.text)
        : titleSize(part.text);

      return {
        id,
        inner:   groupOf(id),
        isLevel: isLevel(part),
        // tidied alone it keeps its line with what stands beside it
        size:
          part.pin || id === section
            ? [ Math.max(w, part.size[ 0 ]), Math.max(h, part.size[ 1 ]) ]
            : [ w, h ],
      };
    }
    // a design board that is not there now keeps the shape its page had
    const isThere = 'board' in part && shapes.has(part.board);
    const isAway =
      'board' in part && !isThere && !isSizedByWords(part, part.size);
    if (
      kind === 'arrow' ||
      ((part.pin || isAway) && !isCutAt(kind, part, part.size))
    )
      return { id, isShaped: isAway || isThere, size: part.size };
    const sized = sizeFor(kind, part, shapes);
    if ('lines' in sized) {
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
    const { flow, rows } = readOrder([ ...free ].map(spotOf));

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
  let depth = 0;

  for (let at = alone; isPlaced(at) && at.in !== undefined; depth += 1)
    at = parts.get(at.in);
  // what reads badly elsewhere is no reason to leave this section as it is
  const before = new Set(
    section === undefined ? [] : faultsSeen(parts).map((one) => sayFault(one)),
  );
  /** an arrow has no place of its own: it is laid out anew when both its ends are, and one of them can move */
  const isLaid = (id: string, places: ReadonlyMap<string, unknown>) => {
    const part = parts.get(id);

    return part && isArrow(part)
      ? places.has(part.from) &&
          places.has(part.to) &&
          !(kept.has(part.from) && kept.has(part.to))
      : places.has(id);
  };
  const isStuck = (one: Fault) => one.parts.every((id) => kept.has(id));
  const laid = inBestGaps(
    (gap) => {
      const places = placeParts(group, gap, depth);

      return {
        canvas: new Map(
          [ ...parts ].map(([ id, part ]) => [
            id,
            { ...part, ...places.get(id) } as CanvasPart,
          ]),
        ),
        places,
      };
    },
    {
      // wider gaps move nothing that a hand put there
      isHopeless: (faults) => faults.some(isStuck),
      isOurs:     (one, { places }) =>
        !before.has(sayFault(one)) ||
        one.parts.some((id) => isLaid(id, places)),
    },
  );
  if ('laid' in laid) return { canvas: laid.laid.canvas };
  const stuck = laid.faults.filter(isStuck);

  return {
    refused:
      stuck.length > 0
        ? `${ stuck.map((one) => sayFault(one)).join('; ') }, and what a hand put in its place stays there: move it, or free it`
        : `${ section === undefined ? "it can't be laid out well" : `${ section } alone can't be laid out well, so tidy the whole canvas` }: ${ laid.faults.map((one) => sayFault(one)).join('; ') }`,
  };
};

/** a place for one more part, after the last one of its section, and nothing else moves; it may stick out of a full section */
export const spotFor = (
  parts: Parts,
  section: string | undefined,
  [ w, h ]: Pair,
): Pair => {
  const own = (insides(parts).get(section) ?? []).map(spotOf);
  const around = section === undefined ? undefined : parts.get(section);
  const { flow, rows } = readOrder(own);
  const last = own.find(({ id }) => id === rows.at(-1)?.at(-1));
  if (!last) return around ? [ MARGIN, TITLE ] : [ 0, 0 ];
  // a level is as large as what it holds once it is open
  const [ right, bottom ] =
    isPlaced(around) && !isLevel(around)
      ? [ around.size[ 0 ] - MARGIN, around.size[ 1 ] - MARGIN ]
      : [ WIDEST_ROW, HIGHEST_COLUMN ];
  const [ gap, between ] = GAPS[ 0 ];
  const next: Pair =
    flow === 'across'
      ? [ onGrid(last.x + last.w + gap), last.y ]
      : [ last.x, onGrid(last.y + last.h + between) ];
  const isFree =
    (flow === 'across' ? next[ 0 ] + w <= right : next[ 1 ] + h <= bottom) &&
    own.every(
      (one) =>
        next[ 0 ] >= one.x + one.w + gap ||
        next[ 0 ] + w + gap <= one.x ||
        next[ 1 ] >= one.y + one.h + between ||
        next[ 1 ] + h + between <= one.y,
    );
  if (isFree) return next;
  const [ left, top ] = [
    Math.min(...own.map(({ x }) => x)),
    Math.min(...own.map(({ y }) => y)),
  ];

  return flow === 'across'
    ? [ left, onGrid(Math.max(...own.map((one) => one.y + one.h)) + between) ]
    : [ onGrid(Math.max(...own.map((one) => one.x + one.w)) + gap), top ];
};

export const tooLong = (name: string, kind: string, lines: number) =>
  `the words of ${ name } take ${ lines } lines, and a ${ kind } holds ${ MOST_LINES }: say less, or make it a text`;

/** what sits in each section, and in none */
const insides = (parts: Parts) => {
  const inside = new Map<string | undefined, Named[]>();

  for (const [ id, part ] of parts) {
    if (!isPlaced(part)) continue;
    const own = inside.get(part.in);
    if (own) own.push([ id, part ]);
    else inside.set(part.in, [[ id, part ]]);
  }

  return inside;
};

/** where a part stands, for the order it is read in */
export const spotOf = ([ id, { at, size }]: Named) => ({
  h:         size[ 1 ],
  id,
  isSection: kindOf(id) === 'section',
  w:         size[ 0 ],
  x:         at[ 0 ],
  y:         at[ 1 ],
});

type Named = readonly [id: string, part: Placed];
type Parts = ReadonlyMap<string, CanvasPart>;

export type Tidied = { canvas: Parts } | { refused: string };
