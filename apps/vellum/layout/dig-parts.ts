import { isArrow, isLevel, isPlaced, kindOf } from '../wire/index.ts';
import type { Arrow, CanvasPart, Placed } from '../wire/index.ts';
import { inBestGaps } from './best-gaps.ts';
import { isByPlace, sayFault } from './check.ts';
import type { Fault } from './check.ts';
import { fieldsOf, isId, numbered, sayFull } from './draw-parts.ts';
import type { Highest, Numbered } from './draw-parts.ts';
import { faultsSeen, insideOf } from './levels.ts';
import { isCutAt } from './part-size.ts';
import type { Shapes } from './part-size.ts';
import { readPartsFile } from './parts-file.ts';
import type { Item } from './parts-file.ts';
import { MARGIN, onGrid, placeParts, TITLE } from './place-parts.ts';
import type { Group, Pair } from './place-parts.ts';
import type { Order } from './reading-order.ts';
import { tidyParts } from './tidy.ts';

/**
 * A parts file dug into one level of a drawing. A name in it that is an id of that level means that part, so what is dug again keeps its
 * id, its link and its comments; it moves only to make room, and one that is pinned never does. What the file leaves out stays; only `gone` takes a part away.
 */
export const digParts = (
  canvas: Parts,
  level: string,
  text: string,
  highest: Highest,
  shapes: Shapes = new Map(),
): Dug => {
  const around = canvas.get(level);
  if (!around) return { refused: `there is no ${ level }` };
  if (!isLevel(around))
    return {
      refused: `${ level } is no level: only a section that opens can be dug, so change it with --level yes first`,
    };
  const file = readPartsFile(text, true);
  if ('refused' in file) return file;
  const own = new Set(insideOf(canvas, level));
  const made = numbered(
    file,
    highest,
    shapes,
    level,
    new Map([ ...own ].map((id) => [ id, textIn(canvas, id) ?? '' ])),
  );
  if (made.refused !== undefined) return { refused: made.refused };
  const { arrows, called, group, ids, items, partsAt } = made;
  const gone = new Set(
    file.gone.flatMap(({ name }) => [ name, ...insideOf(canvas, name) ]),
  );
  const isEnd = (name: string) =>
    ids.has(name) || (isPlaced(canvas.get(name)) && !gone.has(name));
  const wrong = [
    ...items.map((item) =>
      gone.has(item.name)
        ? `line ${ item.index + 1 }: ${ item.name } goes by this same file`
        : slipOf(canvas, own, level, item),
    ),
    ...file.gone.map(({ index, name }) =>
      own.has(name)
        ? undefined
        : `line ${ index + 1 }: there is no ${ name } in ${ level }`,
    ),
    ...file.abouts.map(({ index, name }) =>
      ids.has(name) || own.has(name)
        ? undefined
        : `line ${ index + 1 }: no part of ${ level } has the name ${ name }`,
    ),
    ...file.arrows.flatMap(({ from, index, to }) =>
      [ from, to ].map((end) =>
        isEnd(end)
          ? undefined
          : `line ${ index + 1 }: there is no part ${ end } to end on`,
      ),
    ),
  ].find((one) => one !== undefined);
  if (wrong !== undefined) return { refused: wrong };

  const next = new Map(canvas);

  for (const [ id, part ] of canvas)
    if (
      gone.has(id) ||
      (isArrow(part) && (gone.has(part.from) || gone.has(part.to)))
    )
      next.delete(id);

  let isLaid = gone.size > 0;
  const sizeWith = ({ id, kind }: Numbered, size: Pair): Pair => {
    const sized = sizesIn(group).get(id);
    if (!sized) return size;

    // what it holds is there still
    return kind === 'section'
      ? [ Math.max(sized[ 0 ], size[ 0 ]), Math.max(sized[ 1 ], size[ 1 ]) ]
      : sized;
  };
  const abouts = new Map(file.abouts.map((one) => [ one.name, one.text ]));

  for (const [ name, description ] of abouts) {
    const part = own.has(name) ? next.get(name) : undefined;
    if (part && isPlaced(part)) next.set(name, { ...part, description });
  }

  for (const item of items) {
    const part = next.get(item.id);
    if (!own.has(item.id) || !isPlaced(part)) continue;
    const { at, in: section, pin, size } = part;
    const said = {
      ...fieldsOf(item, abouts.get(item.name) ?? part.description),
      ...(item.isByName ? { text: part.text } : {}),
      // a line that says none of these takes none off
      ...worn(part, item),
      // where it sits is told by the drawing, and a move changes that
      ...(section === undefined ? {} : { in: section }),
      ...(pin ? { pin } : {}),
    };
    // a line with its name alone says nothing new of it, nor does one with its own words; another look or size gives the same words other letters
    const isSaidAnew =
      said.text !== part.text || facesIn(said) !== facesIn(part);
    const sized =
      isSaidAnew && isCutAt(item.kind, said, size)
        ? sizeWith(item, size)
        : size;
    isLaid ||= sized.join() !== size.join();
    next.set(item.id, { ...said, at, size: sized });
  }

  // one that ran that way is said anew, and a second one of the file is a second one
  const said = sameArrows(arrows, next);

  for (const [ id, arrow ] of arrows) {
    const old = said.get(id);

    // its ends stay where they were put, and its colour, unless the file says otherwise
    const { colour, fromAt, toAt }: Partial<Arrow> = old?.[ 1 ] ?? {};
    next.set(old?.[ 0 ] ?? id, {
      ...(colour ? { colour } : {}),
      ...(fromAt ? { fromAt } : {}),
      ...(toAt ? { toAt } : {}),
      ...arrow,
    });
  }

  const fresh = without(group, own);
  const isNew = items.some(({ id }) => !own.has(id));
  const isEmpty = [ ...own ].every((id) => gone.has(id));
  const before = new Set(faultsSeen(canvas).map((one) => sayFault(one)));
  const isSaid = (id: string) =>
    textIn(next, id) !== textIn(canvas, id) ||
    facesIn(next.get(id)) !== facesIn(canvas.get(id));
  // words that are too long are this dig's when it said them
  const isOld = (one: Fault) =>
    isByPlace(next, one) ||
    (before.has(sayFault(one)) &&
      !(one.is.startsWith('word') && isSaid(one.parts[ 0 ] ?? '')));

  /** the new parts from this corner of the level on */
  const withNew = (gap: Pair, corner: Pair) => {
    const places = placeParts(fresh, gap, 1);
    const moved = new Map(
      [ ...places ].map(([ id, { at, size }]) => [
        id,
        {
          at: (fresh.rows.flat().some((one) => one.id === id)
            ? [ at[ 0 ] + corner[ 0 ], at[ 1 ] + corner[ 1 ] ]
            : at) as Pair,
          size,
        },
      ]),
    );

    return new Map([ ...next, ...partsAt(moved) ]);
  };
  let laid: Parts = next;
  if (isNew && isEmpty) {
    const best = inBestGaps(
      (gap) => ({ canvas: withNew(gap, [ MARGIN, TITLE ]) }),
      {
        isOurs: (one) =>
          isByPlace(next, one) ? !before.has(sayFault(one)) : !isOld(one),
      },
    );
    if ('faults' in best)
      return {
        refused: `${ level } can't be laid out well: ${ best.faults.map((one) => sayFault(one, called)).join('; ') }`,
      };
    laid = best.laid.canvas;
  } else if (isNew || isLaid || faultsSeen(next).some((one) => !isOld(one))) {
    const under = Math.max(
      TITLE,
      ...[ ...next.values() ].flatMap((part) =>
        isPlaced(part) && part.in === level
          ? [ part.at[ 1 ] + part.size[ 1 ] + MARGIN ]
          : [],
      ),
    );
    const rough = isNew
      ? withNew([ 64, 64 ], [ MARGIN, onGrid(under) ])
      : new Map(next);

    // one that is new in a section that was there has no place yet, only its row
    for (const item of items) {
      if (own.has(item.id) || rough.has(item.id)) continue;
      const size = sizesIn(group).get(item.id) ?? [ 0, 0 ];
      rough.set(item.id, {
        ...fieldsOf(item, abouts.get(item.name)),
        at: [ MARGIN, TITLE ],
        size,
      } as CanvasPart);
    }
    const tidied = tidyParts(rough, level, shapes, {
      added: rowsIn(level, group, own),
      called,
      isOld,
      isSaid,
    });
    if ('refused' in tidied) return tidied;
    laid = tidied.canvas;
  }
  const full = sayFull(laid, called, canvas);
  if (full !== undefined) return { refused: full };

  return {
    canvas: laid,
    left:   [ ...own ].filter(
      (id) => !gone.has(id) && !items.some((item) => item.id === id),
    ),
    made: items.flatMap(({ id, name }) => (own.has(id) ? [] : [{ id, name }])),
  };
};

const slipOf = (
  canvas: Parts,
  own: ReadonlySet<string>,
  level: string,
  { in: section, index, isLevel: isDug, kind, name }: Numbered,
) => {
  const line = `line ${ index + 1 }`;
  if (own.has(name)) {
    const part = canvas.get(name);
    if (kindOf(name) !== kind || isLevel(part) !== (isDug === true))
      return `${ line }: ${ name } is a ${ isLevel(part) ? 'level' : kindOf(name) }, and a part never changes its kind`;

    // all of a level may be named in one row, whatever section of it each sits in
    return section === level || (isPlaced(part) && part.in === section)
      ? undefined
      : `${ line }: ${ name } does not sit in that section, and a dig moves nothing: move ${ name } --in puts it there`;
  }

  return isId(name) && canvas.has(name)
    ? `${ line }: ${ name } does not sit in ${ level }`
    : undefined;
};

/** the group with only what is new in it, sections that are new with all they hold */
const without = (group: Group, known: ReadonlySet<string>): Group => ({
  ...group,
  rows: group.rows
    .map((row) => row.filter(({ id }) => !known.has(id)))
    .filter((row) => row.length > 0),
});

/** the rows of each section as they are written, with what is new alone */
const rowsIn = (
  section: string,
  group: Group,
  known: ReadonlySet<string>,
): ReadonlyMap<string, Order> => {
  const { flow, rows } = without(group, known);

  return new Map([
    [ section, { flow, rows: rows.map((row) => row.map(({ id }) => id)) }],
    ...group.rows
      .flat()
      .flatMap(({ id, inner }) => (inner ? [ ...rowsIn(id, inner, known) ] : [])),
  ]);
};

/** in which letters its words stand */
const facesIn = (part: object | undefined) =>
  JSON.stringify([
    part && 'look' in part && part.look,
    part && 'letters' in part && part.letters,
  ]);
const worn = (part: Placed, { colour, letters }: Item) => ({
  ...(!colour && 'colour' in part && part.colour
    ? { colour: part.colour }
    : {}),
  ...(!letters && 'letters' in part && part.letters
    ? { letters: part.letters }
    : {}),
});
const textIn = (parts: Parts, id: string) => parts.get(id)?.text;

const sizesIn = ({ rows }: Group): ReadonlyMap<string, Pair> =>
  new Map(
    rows
      .flat()
      .flatMap(({ id, inner, isTooLong, size }) => [
        ...(isTooLong ? [] : [ [ id, size ] as const ]),
        ...(inner ? sizesIn(inner) : []),
      ]),
  );

type Parts = ReadonlyMap<string, CanvasPart>;

export type Dug =
  | {
      canvas: Parts;
      /** what the level held and the file does not name: it stays */
      left:   readonly string[];
      /** each new name of the file with the id it got, in the order of its lines */
      made:   readonly { id: string; name: string }[];
    }
  | { refused: string };

/** which arrow of the drawing each one of the file is */
const sameArrows = (
  arrows: readonly (readonly [id: string, arrow: Arrow])[],
  canvas: Parts,
): ReadonlyMap<string, Named> => {
  const endsOf = ({ from, to }: Arrow) => `${ from } ${ to }`;
  const ran = Map.groupBy(
    [ ...canvas ].flatMap(([ id, part ]) =>
      isArrow(part) ? [ [ id, part ] as const ] : [],
    ),
    ([ , arrow ]) => endsOf(arrow),
  );
  const said = new Map<string, Named>();

  for (const [ ends, asked ] of Map.groupBy(arrows, ([ , one ]) => endsOf(one))) {
    const olds = ran.get(ends) ?? [];
    const taken = new Set<string>();
    const pairs = asked
      .flatMap(([ id, arrow ]) =>
        olds.map((old) => ({ alike: alikeOf(arrow, old[ 1 ]), id, old })),
      )
      .toSorted((one, other) => {
        const at = one.alike.findIndex(
          (by, index) => by !== other.alike[ index ],
        );

        return at < 0 ? 0 : (other.alike[ at ] ?? 0) - (one.alike[ at ] ?? 0);
      });

    for (const { alike, id, old } of pairs) {
      if (said.has(id) || taken.has(old[ 0 ])) continue;
      const [ words, noWords ] = alike;
      // one alone may get other words; among several nobody knows which was meant, so theirs stay and this is a new one
      if (!words && !noWords && pairs.length > 1) continue;
      said.set(id, old);
      taken.add(old[ 0 ]);
    }
  }

  return said;
};
/** how sure it is that the one of the file is that one, the surest first: its words, then that no words get lost, its line, its places */
const alikeOf = (one: Arrow, old: Arrow) =>
  [
    likeWords(one.text ?? '', old.text ?? ''),
    Number(!old.text),
    Number(one.line === old.line),
    Number(one.fromAt === old.fromAt && one.toAt === old.toAt),
  ] as const;
/** 1 for the same words, 0 for others; between them the share of the letter pairs both have */
const likeWords = (one: string, other: string) => {
  if (one === other) return 1;
  const [ mine, its ] = [ pairsIn(one), pairsIn(other) ];
  const both = [ ...mine ].filter((two) => its.has(two)).length;
  const share = (2 * both) / (mine.size + its.size || 1);

  return share < ALIKE ? 0 : Math.min(share, 0.99);
};
const pairsIn = (text: string) =>
  new Set(
    Array.from(
      text.toLowerCase().slice(1),
      (letter, index) => `${ text.toLowerCase()[ index ] }${ letter }`,
    ),
  );
const ALIKE = 0.3;
type Named = readonly [id: string, arrow: Arrow];
