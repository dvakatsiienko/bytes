import { KINDS, partId } from '../wire/index.ts';
import type { BlueprintPart, Kind } from '../wire/index.ts';
import { inBestGaps } from './best-gaps.ts';
import { sayFault } from './check.ts';
import { MOST_PARTS, tooFull } from './levels.ts';
import {
  closedSize,
  overAll,
  sizeFor,
  titleSize,
  titleTooLong,
} from './part-size.ts';
import type { Shapes } from './part-size.ts';
import { readPartsFile } from './parts-file.ts';
import type { Item, PartsFile, Tree } from './parts-file.ts';
import { placeParts } from './place-parts.ts';
import type { Group, Part } from './place-parts.ts';
import { tooLong } from './tidy.ts';

/** a parts file as a whole new drawing: every part with an id, a place and a size, or what stands in its way. `highest` is the highest number of each kind a drawing of this name ever gave */
export const drawParts = (
  text: string,
  highest: Highest = {},
  shapes: Shapes = new Map(),
): Drawn => {
  const file = readPartsFile(text);
  if ('refused' in file) return file;
  const made = numbered(file, highest, shapes);
  if (made.refused !== undefined) return { refused: made.refused };
  const { arrows, called, group, ids, partsAt } = made;
  const laid = inBestGaps((gap) => ({
    blueprint: new Map<string, BlueprintPart>([
      ...partsAt(placeParts(group, gap)),
      ...arrows,
    ]),
  }));
  if ('faults' in laid)
    return {
      refused: `it can't be laid out well: ${ laid.faults.map((one) => sayFault(one, called)).join('; ') }`,
    };
  const { blueprint } = laid.laid;
  const full = sayFull(blueprint, called);

  return full === undefined ? { blueprint, ids } : { refused: full };
};

/** the parts of a file with their ids and sizes and no place yet. `known` are the names that mean a part which is there already */
export const numbered = (
  file: PartsFile,
  highest: Highest,
  shapes: Shapes,
  into?: string,
  known: ReadonlyMap<string, BlueprintPart> = new Map(),
) => {
  const ids = new Map<string, string>();
  const items: Numbered[] = [];
  const last = { ...highest };
  const idFor = (kind: Kind) => {
    last[ kind ] = (last[ kind ] ?? 0) + 1;

    return `${ LETTERS[ kind ] }${ last[ kind ] }`;
  };
  const wrong: string[] = [];

  const sizeOf = (said: Item): Pick<Part, 'isTooLong' | 'size'> => {
    const { inner, isLevel, kind, name } = said;
    const old = known.get(name);
    // what its line leaves out stays as it is
    const item = {
      ...said,
      letters:
        said.letters ?? (old && 'letters' in old ? old.letters : undefined),
      text: said.isByName ? (old?.text ?? said.text) : said.text,
    };
    // one that stands there so already stays
    const isThere = old?.text === item.text;
    const long =
      kind === 'section' && !isThere ? titleTooLong(name, item) : undefined;
    if (long !== undefined) wrong.push(`line ${ item.index + 1 }: ${ long }`);
    if (isLevel) return { size: closedSize(item) };
    if (kind === 'section' || inner) return { size: titleSize(item) };
    const sized = sizeFor(kind, item, shapes);
    if ('size' in sized) return sized;
    if (!isThere)
      wrong.push(
        `line ${ item.index + 1 }: ${ tooLong(name, item.look ?? kind, sized.lines) }`,
      );

    return { isTooLong: true, size: [ 0, 0 ] };
  };
  const groupOf = (tree: Tree, section?: string): Group => ({
    flow:   tree.flow,
    pinned: [],
    rows:   tree.rows
      .filter((row) => row.length > 0)
      .map((row) =>
        row.map((item): Part => {
          const id = known.has(item.name) ? item.name : idFor(item.kind);
          ids.set(item.name, id);
          items.push({ ...item, id, in: section });

          return {
            id,
            isShaped: shapes.has(item.screen ?? ''),
            ...sizeOf(item),
            titleIn:
              item.kind === 'text' ? (most) => overAll(item, most) : undefined,
            ...(item.inner ? { inner: groupOf(item.inner, id) } : {}),
            ...(item.isLevel ? { isLevel: true } : {}),
          };
        }),
      ),
  });
  const group = groupOf(file.root, into);
  if (wrong.length > 0) return { refused: wrong.join('\n') };
  const names = new Map([ ...ids ].map(([ name, id ]) => [ id, name ]));
  const abouts = new Map(file.abouts.map(({ name, text }) => [ name, text ]));
  const arrows = file.arrows.map(
    ({ colour, from, fromAt, line, text: words, to, toAt }) => {
      const id = idFor('arrow');
      names.set(id, `the arrow from ${ from } to ${ to }`);

      return [
        id,
        {
          from: ids.get(from) ?? from,
          to:   ids.get(to) ?? to,
          ...(fromAt ? { fromAt } : {}),
          ...(toAt ? { toAt } : {}),
          ...(colour ? { colour } : {}),
          ...(line ? { line } : {}),
          ...(words ? { text: words } : {}),
        },
      ] as const;
    },
  );

  return {
    arrows,
    called:  (id: string) => names.get(id) ?? id,
    group,
    ids,
    items,
    /** the parts of the file that got a place */
    partsAt: (places: ReturnType<typeof placeParts>) =>
      items.flatMap((item) => {
        const place = places.get(item.id);

        return place
          ? [
              [
                item.id,
                { ...place, ...fieldsOf(item, abouts.get(item.name)) },
              ] as const,
            ]
          : [];
      }),
  };
};

/** all of a part but its place and its size */
export const fieldsOf = (
  { screen, colour, in: section, isLevel, letters, look, text }: Numbered,
  description: string | undefined,
) => ({
  text,
  ...(description === undefined ? {} : { description }),
  ...(section === undefined ? {} : { in: section }),
  ...(colour ? { colour } : {}),
  ...(letters ? { letters } : {}),
  ...(look ? { look } : {}),
  ...(screen === undefined ? {} : { screen }),
  ...(isLevel ? { level: true as const } : {}),
});

/** why a drawing or a dig is refused for how much one look would have to take in; what was as full before is not its doing */
export const sayFull = (
  blueprint: ReadonlyMap<string, BlueprintPart>,
  called = (id: string) => id,
  before: ReadonlyMap<string, BlueprintPart> = new Map(),
) => {
  const had = new Map(
    tooFull(before).map(({ count, section }) => [ section, count ]),
  );
  const full = tooFull(blueprint).find(
    ({ count, section }) => count > (had.get(section) ?? 0),
  );

  return (
    full &&
    sayMost(
      full.section === undefined ? 'the top view' : called(full.section),
      full.count,
    )
  );
};
export const sayMost = (name: string, count: number) =>
  `${ name } would hold ${ count } parts, and one look takes in ${ MOST_PARTS }: put some of them one level down`;

/** what an agent wrote for a name may be an id of the drawing */
export const isId = (name: string) => partId.safeParse(name).success;

const LETTERS = Object.fromEntries(
  Object.entries(KINDS).map(([ letter, kind ]) => [ kind, letter ]),
) as Record<Kind, string>;

export type Highest = Partial<Record<Kind, number>>;

/** a part of the file with its id and the section it sits in */
export interface Numbered extends Item {
  id: string;
  in: string | undefined;
}

export type Drawn =
  | {
      blueprint: ReadonlyMap<string, BlueprintPart>;
      ids:       ReadonlyMap<string, string>;
    }
  | { refused: string };
