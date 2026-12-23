import { isArrow, isLevel, isPlaced, kindOf } from '../wire/index.ts';
import type { CanvasPart } from '../wire/index.ts';
import { inBestGaps } from './best-gaps.ts';
import { sayFault } from './check.ts';
import { fieldsOf, isId, numbered, sayFull } from './draw-parts.ts';
import type { Highest, Numbered } from './draw-parts.ts';
import { faultsSeen, insideOf } from './levels.ts';
import { isCutAt } from './part-size.ts';
import type { Shapes } from './part-size.ts';
import { readPartsFile } from './parts-file.ts';
import type { Item, Tree } from './parts-file.ts';
import { MARGIN, onGrid, placeParts, TITLE } from './place-parts.ts';
import type { Group, Pair } from './place-parts.ts';
import { spotFor, tidyParts } from './tidy.ts';

/**
 * A parts file dug into one level of a drawing. A name in it that is an id of that level means that part, so what is dug again keeps its
 * id, its link, its comments and its place. What the file leaves out stays; only `gone` takes a part away.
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
  const made = numbered(file, highest, shapes, level, own);
  if (made.refused !== undefined) return { refused: made.refused };
  const { arrows, called, group, ids, items, partsAt } = made;
  const wrong = [
    ...items.map((item) => slipOf(canvas, own, level, item)),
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
        ids.has(end) || canvas.has(end)
          ? undefined
          : `line ${ index + 1 }: there is no ${ end }`,
      ),
    ),
  ].find((one) => one !== undefined);
  if (wrong !== undefined) return { refused: wrong };

  const next = new Map(canvas);
  const gone = new Set(
    file.gone.flatMap(({ name }) => [ name, ...insideOf(canvas, name) ]),
  );

  for (const [ id, part ] of canvas)
    if (
      gone.has(id) ||
      (isArrow(part) && (gone.has(part.from) || gone.has(part.to)))
    )
      next.delete(id);

  let isLaid = gone.size > 0;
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
      // where it sits is told by the drawing, and a move changes that
      ...(section === undefined ? {} : { in: section }),
      ...(pin ? { pin } : {}),
    };
    const isCut = item.kind !== 'section' && isCutAt(item.kind, said, size);
    isLaid ||= isCut;
    next.set(item.id, {
      ...said,
      at,
      size: isCut ? (sizesIn(group).get(item.id) ?? size) : size,
    });
  }

  for (const [ id, arrow ] of arrows) {
    const same = [ ...next ].find(
      ([ , part ]) =>
        isArrow(part) && part.from === arrow.from && part.to === arrow.to,
    );
    next.set(same?.[ 0 ] ?? id, arrow);
  }

  const fresh = without(group, own);
  const isNew = items.some(({ id }) => !own.has(id));
  const isEmpty = [ ...own ].every((id) => gone.has(id));
  const before = new Set(faultsSeen(canvas).map((one) => sayFault(one)));
  const isOurs = (one: Parameters<typeof sayFault>[ 0 ]) =>
    !before.has(sayFault(one));
  const refusedBy = (faults: Parameters<typeof sayFault>[ 0 ][]) => ({
    refused: `${ level } can't be laid out well: ${ faults.map((one) => sayFault(one, called)).join('; ') }`,
  });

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
      { isOurs },
    );
    if ('faults' in best) return refusedBy(best.faults);
    laid = best.laid.canvas;
  } else if (isNew || isLaid) {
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

    // one that is new in a section that was there gets the next spot of it
    for (const item of items) {
      if (own.has(item.id) || rough.has(item.id)) continue;
      const size = sizesIn(group).get(item.id) ?? [ 0, 0 ];
      rough.set(item.id, {
        ...fieldsOf(item, abouts.get(item.name)),
        at: spotFor(rough, item.in, size),
        size,
      } as CanvasPart);
    }
    const tidied = tidyParts(rough, level, shapes);
    if ('refused' in tidied) return tidied;
    laid = tidied.canvas;
  }
  const full = sayFull(laid, called);
  if (full !== undefined) return { refused: full };

  return {
    canvas: laid,
    ids,
    left:   [ ...own ].filter(
      (id) => !gone.has(id) && !items.some((item) => item.id === id),
    ),
  };
};

const slipOf = (
  canvas: Parts,
  own: ReadonlySet<string>,
  level: string,
  { index, kind, name }: Numbered,
) => {
  const line = `line ${ index + 1 }`;
  if (own.has(name))
    return kindOf(name) === kind
      ? undefined
      : `${ line }: ${ name } is a ${ kindOf(name) }, and a part never changes its kind`;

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

const sizesIn = ({ rows }: Group): ReadonlyMap<string, Pair> =>
  new Map(
    rows
      .flat()
      .flatMap(({ id, inner, size }) => [
        [ id, size ] as const,
        ...(inner ? sizesIn(inner) : []),
      ]),
  );

/** what became of the names of a file that was dug: the id of each new one, in the order of its lines, and what it left out */
export const saysOfDig = (
  text: string,
  level: string,
  before: Parts,
  after: Parts,
) => {
  const file = readPartsFile(text, true);
  if ('refused' in file) return { left: [], made: [] };
  const own = insideOf(before, level);
  const fresh = [ ...after.keys() ].filter((id) => !before.has(id));
  const named = itemsIn(file.root);
  const known = new Set([ ...named, ...file.gone ].map(({ name }) => name));

  return {
    left: own.filter((id) => !known.has(id) && after.has(id)),
    // ids of one kind are given in the order of the lines
    made: named
      .filter(({ name }) => !own.includes(name))
      .flatMap(({ kind, name }) => {
        const at = fresh.findIndex((id) => kindOf(id) === kind);
        const [ id ] = at < 0 ? [] : fresh.splice(at, 1);

        return id === undefined ? [] : [{ id, name }];
      }),
  };
};
const itemsIn = ({ rows }: Tree): Item[] =>
  rows
    .flat()
    .flatMap((item) => [ item, ...(item.inner ? itemsIn(item.inner) : []) ]);

type Parts = ReadonlyMap<string, CanvasPart>;

export type Dug =
  | {
      canvas: Parts;
      /** each name of the file with the id it has */
      ids:    ReadonlyMap<string, string>;
      /** what the level held and the file does not name: it stays */
      left:   readonly string[];
    }
  | { refused: string };
