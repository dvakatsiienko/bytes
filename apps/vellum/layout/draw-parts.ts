import { KINDS } from '../wire/index.ts';
import type { CanvasPart, Kind } from '../wire/index.ts';
import { inBestGaps } from './best-gaps.ts';
import { sayFault } from './check.ts';
import { overAll, sizeFor, titleSize } from './part-size.ts';
import type { Shapes } from './part-size.ts';
import { readPartsFile } from './parts-file.ts';
import type { Item, Tree } from './parts-file.ts';
import { placeParts } from './place-parts.ts';
import type { Group, Pair, Part } from './place-parts.ts';
import { tooLong } from './tidy.ts';

/** a parts file as a whole new drawing: every part with an id, a place and a size, or what stands in its way. `highest` is the highest number of each kind a drawing of this name ever gave */
export const drawParts = (
  text: string,
  highest: Partial<Record<Kind, number>> = {},
  shapes: Shapes = new Map(),
): Drawn => {
  const file = readPartsFile(text);
  if ('refused' in file) return file;
  const ids = new Map<string, string>();
  const items: (Item & { in: string | undefined })[] = [];
  const last = { ...highest };
  const idFor = (kind: Kind) => {
    last[ kind ] = (last[ kind ] ?? 0) + 1;

    return `${ LETTERS[ kind ] }${ last[ kind ] }`;
  };
  const wrong: string[] = [];

  const sizeOf = (item: Item): Pair => {
    const { inner, kind, name, text: words } = item;
    if (kind === 'section' || inner) return titleSize(words);
    const sized = sizeFor(kind, item, shapes);
    if ('size' in sized) return sized.size;
    wrong.push(
      `line ${ item.index + 1 }: ${ tooLong(name, item.look ?? kind, sized.lines) }`,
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
            isShaped: shapes.has(item.board ?? ''),
            size:     sizeOf(item),
            titleIn:
              item.kind === 'text' ? (most) => overAll(item, most) : undefined,
            ...(item.inner ? { inner: groupOf(item.inner, id) } : {}),
          };
        }),
      ),
  });
  const group = groupOf(file.root);
  if (wrong.length > 0) return { refused: wrong.join('\n') };
  const canvasAt = (gap: Pair) => {
    const places = placeParts(group, gap);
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

    for (const [ id, arrow ] of arrows) canvas.set(id, arrow);

    return canvas;
  };
  const called = new Map([ ...ids ].map(([ name, id ]) => [ id, name ]));
  const arrows = file.arrows.map(({ from, line, text: words, to }) => {
    const id = idFor('arrow');
    called.set(id, `the arrow from ${ from } to ${ to }`);

    return [
      id,
      {
        from: ids.get(from) ?? '',
        to:   ids.get(to) ?? '',
        ...(line ? { line } : {}),
        ...(words ? { text: words } : {}),
      },
    ] as const;
  });
  const laid = inBestGaps((gap) => ({ canvas: canvasAt(gap) }));
  if ('laid' in laid) return { canvas: laid.laid.canvas, ids };

  return {
    refused: `it can't be laid out well: ${ laid.faults.map((one) => sayFault(one, (id) => called.get(id) ?? id)).join('; ') }`,
  };
};

const LETTERS = Object.fromEntries(
  Object.entries(KINDS).map(([ letter, kind ]) => [ kind, letter ]),
) as Record<Kind, string>;

export type Drawn =
  | {
      canvas: ReadonlyMap<string, CanvasPart>;
      ids:    ReadonlyMap<string, string>;
    }
  | { refused: string };
