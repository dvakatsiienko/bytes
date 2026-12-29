import {
  endsOn,
  isArrow,
  isLevel,
  isLoose,
  isPlaced,
  kindOf,
  leansOn,
} from '../wire/index.ts';
import type { Arrow, BlueprintPart, Placed } from '../wire/index.ts';
import { inBestGaps } from './best-gaps.ts';
import { isByPlace, sayFault } from './check.ts';
import type { Fault } from './check.ts';
import { fieldsOf, isId, numbered, sayFull } from './draw-parts.ts';
import type { Highest, Numbered } from './draw-parts.ts';
import { faultsSeen, insideOf } from './levels.ts';
import { heightFor, isCutAt, screenHigh } from './part-size.ts';
import type { Shapes } from './part-size.ts';
import { readPartsFile } from './parts-file.ts';
import type { Item } from './parts-file.ts';
import { MARGIN, onGrid, placeParts, TITLE } from './place-parts.ts';
import type { Group, Pair } from './place-parts.ts';
import { readOrder } from './reading-order.ts';
import type { Order } from './reading-order.ts';
import { sizeWithWords } from './resize.ts';
import { spotOf, tidyParts } from './tidy.ts';

/**
 * A parts file dug into one level of a drawing. A name in it that is an id of that level means that part, so what is dug again keeps its
 * id, its link and its comments; it moves only to make room, and one that is pinned never does. What the file leaves out stays; only `gone` takes a part away.
 */
export const digParts = (
  blueprint: Parts,
  level: string,
  text: string,
  highest: Highest,
  shapes: Shapes = new Map(),
): Dug => {
  const around = blueprint.get(level);
  if (!around) return { refused: `there is no ${ level }` };
  if (!isLevel(around))
    return {
      refused: `${ level } is no level: only a section that opens can be dug, so change it with --level yes first`,
    };
  const file = readPartsFile(text, true);
  if ('refused' in file) return file;
  const own = new Set(insideOf(blueprint, level));
  const made = numbered(
    file,
    highest,
    shapes,
    level,
    new Map([ ...blueprint ].filter(([ id ]) => own.has(id))),
  );
  if (made.refused !== undefined) return { refused: made.refused };
  const { arrows, called, group, ids, items, partsAt } = made;
  const gone = new Set(
    file.gone.flatMap(({ name }) => [ name, ...insideOf(blueprint, name) ]),
  );
  const isEnd = (name: string) =>
    ids.has(name) || (isPlaced(blueprint.get(name)) && !gone.has(name));
  // one that ends on a part of the level is named in the answer, so it can be taken away here too
  const arrowsHere = new Set(
    [ ...blueprint ].flatMap(([ id, part ]) =>
      isArrow(part) &&
      [ part.from, part.to ].some(
        (end) =>
          own.has(leansOn(end) ?? '') ||
          // a spot in the level itself
          (isLoose(end) && leansOn(end) === level),
      )
        ? [ id ]
        : [],
    ),
  );
  const wrong = [
    ...items.map((item) =>
      gone.has(item.name)
        ? `line ${ item.index + 1 }: ${ item.name } goes by this same file`
        : slipOf(blueprint, own, level, item),
    ),
    ...file.gone.map(({ index, name }) =>
      own.has(name) || arrowsHere.has(name)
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

  const next = new Map(blueprint);

  for (const [ id, part ] of blueprint)
    if (
      gone.has(id) ||
      (isArrow(part) && endsOn(part).some((end) => gone.has(end)))
    )
      next.delete(id);

  let isLaid = [ ...gone ].some((id) => isPlaced(blueprint.get(id)));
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
    // a size that was given only grows; the one its same words had does too, till a tidy sizes a part nobody holds anew
    const grown =
      pin === true || said.text === part.text
        ? larger(
            size,
            'screen' in said
              ? screenWith(said, size, shapes)
              : sizeWithWords(next, item.id, part, said),
          )
        : undefined;
    const sized = isSaidAnew
      ? (grown ??
        (isCutAt(item.kind, said, size) ? sizeWith(item, size) : size))
      : size;
    isLaid ||= sized.join() !== size.join();
    next.set(item.id, { ...said, at, size: sized });
  }

  // one that ran that way is said anew, and a second one of the file is a second one
  const said = sameArrows(arrows, next, blueprint);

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

  const isSaidAgain = new Set([ ...said.values() ].map(([ id ]) => id));
  const arrowsLeft = [ ...arrowsHere ].filter(
    (id) => next.has(id) && !isSaidAgain.has(id),
  );
  const fresh = without(group, own);
  const isNew = items.some(({ id }) => !own.has(id));
  const isEmpty = [ ...own ].every((id) => gone.has(id));
  const before = new Set(faultsSeen(blueprint).map((one) => sayFault(one)));
  const isSaid = (id: string) =>
    textIn(next, id) !== textIn(blueprint, id) ||
    facesIn(next.get(id)) !== facesIn(blueprint.get(id));
  // words that are too long are this dig's when it said them
  const isOld = (one: Fault) =>
    isByPlace(next, one) ||
    (before.has(sayFault(one)) &&
      !(one.is.startsWith('word') && isSaid(one.parts[ 0 ] ?? '')));

  /** one it brings: what comes of a given place too, which only stops nothing */
  const isOurs = (one: Fault) =>
    isByPlace(next, one) ? !before.has(sayFault(one)) : !isOld(one);
  const oursIn = (parts: Parts) => faultsSeen(parts).filter(isOurs);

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
  const bad = isNew || isLaid ? [] : oursIn(next);
  if (isNew && isEmpty) {
    const best = inBestGaps(
      (gap) => ({ blueprint: withNew(gap, [ MARGIN, TITLE ]) }),
      { isOurs },
    );
    if ('faults' in best)
      return {
        refused: `${ level } can't be laid out well: ${ best.faults.map((one) => sayFault(one, called)).join('; ') }`,
      };
    laid = best.laid.blueprint;
  } else if (isNew || isLaid || bad.length > 0) {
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
      } as BlueprintPart);
    }
    const tidied = tidyParts(rough, level, shapes, {
      added: rowsIn(level, group, own),
      called,
      isOld,
      isSaid,
    });
    // it is named and stops nothing, so for that alone nothing moves that would not mend it or would change the order he reads
    const isPlaceAlone =
      bad.length > 0 && bad.every((one) => isByPlace(next, one));
    if (!isPlaceAlone) {
      if ('refused' in tidied) return tidied;
      laid = tidied.blueprint;
    } else if (
      'blueprint' in tidied &&
      oursIn(tidied.blueprint).length < bad.length &&
      orderIn(tidied.blueprint, level) === orderIn(next, level)
    )
      laid = tidied.blueprint;
  }
  const full = sayFull(laid, called, blueprint);
  if (full !== undefined) return { refused: full };

  return {
    blueprint: laid,
    left:      [
      ...[ ...own ].filter(
        (id) => !gone.has(id) && !items.some((item) => item.id === id),
      ),
      ...arrowsLeft,
    ],
    made: items.flatMap(({ id, name }) => (own.has(id) ? [] : [{ id, name }])),
  };
};

const slipOf = (
  blueprint: Parts,
  own: ReadonlySet<string>,
  level: string,
  { in: section, index, isLevel: isDug, kind, name }: Numbered,
) => {
  const line = `line ${ index + 1 }`;
  if (own.has(name)) {
    const part = blueprint.get(name);
    if (kindOf(name) !== kind || isLevel(part) !== (isDug === true))
      return `${ line }: ${ name } is a ${ isLevel(part) ? 'level' : kindOf(name) }, and a part never changes its kind`;

    // all of a level may be named in one row, whatever section of it each sits in
    return section === level || (isPlaced(part) && part.in === section)
      ? undefined
      : `${ line }: ${ name } does not sit in that section, and a dig moves nothing: move ${ name } --in puts it there`;
  }

  return isId(name) && blueprint.has(name)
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

const larger = (size: Pair, needed: Pair | undefined): Pair | undefined =>
  needed && [ Math.max(size[ 0 ], needed[ 0 ]), Math.max(size[ 1 ], needed[ 1 ]) ];
/** a screen as wide as it is, with room for its title */
const screenWith = (
  said: Parameters<typeof screenHigh>[ 0 ],
  [ w ]: Pair,
  shapes: Shapes,
): Pair => {
  const shape = shapes.get(said.screen ?? '');
  const page = shape ? onGrid((w * shape[ 1 ]) / shape[ 0 ]) : 0;
  const high = shape && screenHigh(said, w, shape);

  // more lines than a new one may have still stand over its page
  return [ w, high ?? heightFor('screen', said, w).high + page ];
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
/** how a level reads, and each section in it */
const orderIn = (parts: Parts, level: string): string =>
  [ level, ...insideOf(parts, level) ]
    .filter((id) => kindOf(id) === 'section')
    .map((section) =>
      readOrder(
        [ ...parts ].flatMap(([ id, part ]) =>
          isPlaced(part) && part.in === section ? [ spotOf([ id, part ]) ] : [],
        ),
      ).rows.join(),
    )
    .join(' ');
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

type Parts = ReadonlyMap<string, BlueprintPart>;

export type Dug =
  | {
      blueprint: Parts;
      /** what the level held and the file does not name: it stays */
      left:      readonly string[];
      /** each new name of the file with the id it got, in the order of its lines */
      made:      readonly { id: string; name: string }[];
    }
  | { refused: string };

/**
 * Which arrow of the drawing each one of the file is, among those between the same two parts: the one with its words, or with the very places
 * it gives, else one of its colour, or that has no words and no colour to lose. Words are written over only when the file says as many arrows as there are; with fewer nobody knows which was meant, so it is a new one.
 */
const sameArrows = (
  arrows: readonly Named[],
  blueprint: Parts,
  /** with those the same file takes away */
  before: Parts,
): ReadonlyMap<string, Named> => {
  const endsOf = ({ from, to }: Arrow) => `${ from } ${ to }`;
  const ran = Map.groupBy(
    [ ...blueprint ].flatMap(([ id, part ]) =>
      isArrow(part) ? [ [ id, part ] as const ] : [],
    ),
    ([ , arrow ]) => endsOf(arrow),
  );
  const said = new Map<string, Named>();
  const wereThere = (ends: string) =>
    [ ...before.values() ].filter((one) => isArrow(one) && endsOf(one) === ends)
      .length;

  for (const [ ends, asked ] of Map.groupBy(arrows, ([ , one ]) => endsOf(one))) {
    const olds = ran.get(ends) ?? [];
    const isAll = asked.length >= wereThere(ends);
    const taken = new Set<string>();
    const pairs = asked
      .flatMap(([ id, one ]) => {
        const there = olds.filter(([ , old ]) => isWhere(one, old));
        const alike = olds.filter(([ , old ]) => hasWordsOf(one, old));
        // which of several with these words is to go to another place, or to get another colour, nobody knows
        const isMoot = (old: Named) =>
          (alike.length > 1 &&
            there.length === 0 &&
            Boolean(one.fromAt ?? one.toAt)) ||
          // no words are none to know it by
          ((alike.length > 1 || !one.text) && hasOtherColour(one, old[ 1 ]));

        return olds.map((old) => {
          const hasWords = alike.includes(old);
          const isPlaced = there.length === 1 && there[ 0 ] === old;

          return {
            id,
            isSafe:
              (hasWords && !isMoot(old)) ||
              isPlaced ||
              !(old[ 1 ].text || hasOtherColour(one, old[ 1 ])),
            old,
            // the surest first
            rank:
              16 * Number(hasWords) +
              8 * Number(isPlaced) +
              4 * Number(one.colour === old[ 1 ].colour) +
              2 * Number(!hasOtherColour(one, old[ 1 ])) +
              Number(one.line === old[ 1 ].line),
          };
        });
      })
      .toSorted((one, other) => other.rank - one.rank);

    for (const { id, isSafe, old } of pairs) {
      if (said.has(id) || taken.has(old[ 0 ])) continue;
      if (!isSafe && !isAll) continue;
      said.set(id, old);
      taken.add(old[ 0 ]);
    }
  }

  return said;
};
/** it ends at each place this one gives */
const isWhere = ({ fromAt, toAt }: Arrow, old: Arrow) =>
  Boolean(fromAt ?? toAt) &&
  (!fromAt || fromAt === old.fromAt) &&
  (!toAt || toAt === old.toAt);
/** both have one, so it would be written over */
const hasOtherColour = (one: Arrow, old: Arrow) =>
  Boolean(one.colour && old.colour) && one.colour !== old.colour;
const hasWordsOf = (one: Arrow, old: Arrow) =>
  (one.text ?? '') === (old.text ?? '');
type Named = readonly [id: string, arrow: Arrow];
