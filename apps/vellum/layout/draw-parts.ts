import { KINDS } from '../wire/index.ts';
import type { CanvasPart, Kind } from '../wire/index.ts';
import { MOST_LINES, sizeFor } from './part-size.ts';
import { readPartsFile } from './parts-file.ts';
import type { Item, Tree } from './parts-file.ts';
import { placeParts } from './place-parts.ts';
import type { Group, Pair, Part } from './place-parts.ts';
import { widthOf } from './words-width.ts';

/** a parts file as a whole new drawing: every part with an id, a place and a size, or what stands in its way */
export const drawParts = (text: string): Drawn => {
  const file = readPartsFile(text);
  if ('refused' in file) return file;
  const ids = new Map<string, string>();
  const items: (Item & { in: string | undefined })[] = [];
  const last: Partial<Record<Kind, number>> = {};
  const idFor = (kind: Kind) => {
    last[ kind ] = (last[ kind ] ?? 0) + 1;

    return `${ LETTERS[ kind ] }${ last[ kind ] }`;
  };
  const wrong: string[] = [];

  const sizeOf = (item: Item): Pair => {
    const { inner, kind, name, text: words } = item;
    if (kind === 'section' || inner)
      return [ widthOf(words, 'title') + TITLE_PAD, 0 ];
    const sized = sizeFor(kind, item);
    if ('size' in sized) return sized.size;
    wrong.push(
      `line ${ item.index + 1 }: the words of ${ name } take ${ sized.lines } lines, and a ${ item.look ?? kind } holds ${ MOST_LINES }: say less, or make it a text`,
    );

    return [ 0, 0 ];
  };
  const groupOf = (tree: Tree, section?: string): Group => ({
    flow:   tree.flow,
    pinned: [],
    rows:   tree.rows
      .filter((row) => row.length > 0)
      .map((row) =>
        row.map((item): Part => {
          const id = idFor(item.kind);
          ids.set(item.name, id);
          items.push({ ...item, in: section });

          return {
            id,
            size: sizeOf(item),
            ...(item.inner ? { inner: groupOf(item.inner, id) } : {}),
          };
        }),
      ),
  });
  const group = groupOf(file.root);
  if (wrong.length > 0) return { refused: wrong.join('\n') };
  const places = placeParts(group, [ 64, 64 ]);
  const canvas = new Map<string, CanvasPart>();

  for (const { board, in: section, look, name, text: words } of items) {
    const id = ids.get(name) ?? '';
    const place = places.get(id);
    if (!place) continue;
    canvas.set(id, {
      ...place,
      text: words,
      ...(section ? { in: section } : {}),
      ...(look ? { look } : {}),
      ...(board ? { board } : {}),
    });
  }

  for (const { from, line, text: words, to } of file.arrows)
    canvas.set(idFor('arrow'), {
      from: ids.get(from) ?? '',
      to:   ids.get(to) ?? '',
      ...(line ? { line } : {}),
      ...(words ? { text: words } : {}),
    });

  return { canvas, ids };
};

const LETTERS = Object.fromEntries(
  Object.entries(KINDS).map(([ letter, kind ]) => [ kind, letter ]),
) as Record<Kind, string>;
/** beside a section's title, both sides together */
const TITLE_PAD = 32;

export type Drawn =
  | {
      canvas: ReadonlyMap<string, CanvasPart>;
      ids:    ReadonlyMap<string, string>;
    }
  | { refused: string };
