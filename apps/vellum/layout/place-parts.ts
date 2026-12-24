/**
 * Where parts stand, by their order alone: rows with equal gaps, one height a row, sections in sections. Turned round
 * it is columns, one width a column. Nobody guesses what a drawing means.
 */

/** the place of every part from the corner of what it sits in, and its size; `depth` is how many sections the group itself sits in */
export const placeParts = (
  group: Group,
  gap: Pair,
  depth = 0,
): ReadonlyMap<string, Place> => {
  const places = new Map<string, Place>();
  const widest = WIDEST_ROW - 2 * MARGIN * depth;
  fillGroup(
    { ...group, rows: withTitle(group, gap, widest) },
    [ 0, 0 ],
    gap,
    widest,
    places,
  );

  return places;
};

/** words alone above all the rest are its title, and may be as wide as that */
const withTitle = ({ flow, rows }: Group, gap: Pair, widest: number) => {
  const [ [ title, ...after ] = [], ...others ] = rows;
  const isColumn = flow === 'down';
  // one of the two is empty: a title has nothing beside it, and a column with one has no other column
  const rest = isColumn ? [ after ] : others;
  const beside = isColumn ? others : after;
  if (!title?.titleIn || beside.length > 0 || rest.flat().length === 0)
    return rows;
  const places = new Map<string, Place>();
  let [ wide ] = fillGroup(
    { flow, pinned: [], rows: rest },
    [ 0, 0 ],
    gap,
    widest,
    places,
  );

  const sizes = after.map(({ id, size }) => places.get(id)?.size ?? size);
  // the parts of a column share one width with its title, and none is made wider for its sake
  const shared = sizes.filter((_, index) => !after[ index ]?.inner);
  if (shared.length > 0) wide = Math.max(...shared.map(([ w ]) => w));
  if (wide <= title.size[ 0 ]) return rows;
  const sized = { ...title, size: title.titleIn(wide) };
  if (!isColumn) return [[ sized ], ...rest ];
  const high = sizes.reduce((sum, [ , h ]) => sum + gap[ 1 ] + h, sized.size[ 1 ]);

  // one so high goes on in a second column, and the title stands over the first alone
  return high > HIGHEST_COLUMN ? rows : [[ sized, ...after ]];
};

/** puts the parts of one group in their places from `corner` on; how far they reach */
const fillGroup = (
  group: Group,
  corner: Pair,
  gap: Pair,
  widest: number,
  places: Map<string, Place>,
): Pair => {
  // every length in here is first along the row, then across it; a column is a row turned round
  const turn = ([ a, b ]: Pair): Pair =>
    group.flow === 'across' ? [ a, b ] : [ b, a ];
  const [ next, between ] = turn(gap);
  const most = group.flow === 'across' ? widest : HIGHEST_COLUMN;
  const sized = (part: Part): Sized => ({
    id:        part.id,
    isSection: part.inner !== undefined,
    isShaped:  part.isShaped,
    size:      turn(sizeOf(part, gap, widest, places)),
  });
  const pins = group.pinned.map((part) => {
    const { id, size } = sized(part);
    places.set(id, { at: part.at, size: turn(size) });
    const [ x, y ] = part.at;

    return { at: turn([ x - corner[ 0 ], y - corner[ 1 ] ]), size };
  });
  const rows = group.rows
    .flatMap((row) => inRows(row.map(sized), next, most))
    .map(alike);
  const longest = Math.max(0, ...rows.map((row) => lengthOf(row, next)));
  let from = 0;
  let far = 0;

  for (const row of rows) {
    // beside a part that stands where it was put, a short row begins at the edge and not in the middle
    let along = pins.length > 0 ? 0 : half(longest - lengthOf(row, next));
    const high = acrossOf(row);
    let isBegun = false;

    for (const {
      id,
      size: [ long, size ],
    } of row) {
      for (;;) {
        const hit = pins.find(
          ({ at, size: pin }) =>
            along < at[ 0 ] + pin[ 0 ] + next &&
            along + long + next > at[ 0 ] &&
            from < at[ 1 ] + pin[ 1 ] + between &&
            from + high + between > at[ 1 ],
        );
        if (!hit) break;
        along = onGrid(hit.at[ 0 ] + hit.size[ 0 ] + next);
        if (along + long <= most) continue;
        // no room beside it: on under it, and under what this row holds already
        along = 0;
        from = onGrid(
          Math.max(hit.at[ 1 ] + hit.size[ 1 ], isBegun ? from + high : from) +
            between,
        );
        isBegun = false;
      }
      const [ x, y ] = turn([ along, from + half(high - size) ]);
      places.set(id, {
        at:   [ corner[ 0 ] + x, corner[ 1 ] + y ],
        size: turn([ long, size ]),
      });
      isBegun = true;
      far = Math.max(far, along + long);
      along += long + next;
    }
    from += high + between;
  }

  return turn([
    Math.max(far, ...pins.map(({ at, size }) => at[ 0 ] + size[ 0 ])),
    Math.max(0, from - between, ...pins.map(({ at, size }) => at[ 1 ] + size[ 1 ])),
  ]);
};

/** a section is as large as what it holds and a margin round it, where an arrow to its own part is seen */
const sizeOf = (
  part: Part,
  gap: Pair,
  widest: number,
  places: Map<string, Place>,
): Pair => {
  if (!part.inner) return part.size;
  const [ w, h ] = fillGroup(
    part.inner,
    [ MARGIN, TITLE ],
    gap,
    widest - 2 * MARGIN,
    places,
  );
  if (part.isLevel) return part.size;
  const isEmpty =
    part.inner.pinned.length + part.inner.rows.flat().length === 0;
  if (isEmpty && part.isPinned) return part.size;
  const [ least, low ] = isEmpty ? EMPTY : [ 0, 0 ];

  return [
    onGrid(Math.max(part.size[ 0 ], w + 2 * MARGIN, least)),
    onGrid(Math.max(part.size[ 1 ], TITLE + h + MARGIN, low)),
  ];
};

/** a row longer than there is room for goes on in the next */
const inRows = (row: readonly Sized[], next: number, most: number) => {
  const rows: Sized[][] = [];
  let length = most;

  for (const part of row) {
    length += next + part.size[ 0 ];
    if (length > most) {
      rows.push([]);
      length = part.size[ 0 ];
    }
    rows.at(-1)?.push(part);
  }

  return rows;
};

/** one height a row: the parts share theirs, and so do the sections beside them; what has a shape of its own keeps it */
const alike = (row: readonly Sized[]): Sized[] =>
  row.map((part) =>
    part.isShaped
      ? part
      : {
          ...part,
          size: [
            part.size[ 0 ],
            acrossOf(
              row.filter(
                ({ isSection, isShaped }) =>
                  isSection === part.isSection && !isShaped,
              ),
            ),
          ],
        },
  );

const acrossOf = (row: readonly Sized[]) =>
  Math.max(...row.map(({ size }) => size[ 1 ]));
const lengthOf = (row: readonly Sized[], next: number) =>
  row.reduce((sum, { size }) => sum + size[ 0 ], (row.length - 1) * next);
/** the middle, on the grid */
const half = (length: number) => Math.floor(length / 2 / GRID) * GRID;

export const GRID = 4;
export const onGrid = (length: number) => Math.ceil(length / GRID) * GRID;

/** round what a section holds, and above it, where its title stands */
export const MARGIN = 36;
export const TITLE = 56;
/** a section with nothing in it has room for a first part */
export const EMPTY: Pair = [ 272, 160 ];
export const WIDEST_ROW = 1400;
export const HIGHEST_COLUMN = 1000;

/** between two parts, along and down; tried from the narrowest on, until every arrow and its words find room */
export const GAPS: readonly [Pair, ...Pair[]] = [
  [ 64, 64 ],
  [ 96, 64 ],
  [ 96, 96 ],
  [ 128, 64 ],
  [ 128, 96 ],
  [ 176, 96 ],
  [ 176, 128 ],
  [ 240, 160 ],
];

/** the parts that sit in one section, or in none */
export interface Group {
  flow:   'across' | 'down';
  /** what a hand put in its place: it stays there, and the rest goes round it */
  pinned: (Part & { at: Pair })[];
  /** columns, when it goes down */
  rows:   Part[][];
}
export interface Part {
  id:         string;
  inner?:     Group;
  /** what it holds is away, so it is as large as it says and no larger */
  isLevel?:   boolean;
  /** a hand gave it its size: with nothing in it, it stays as small as that */
  isPinned?:  boolean | undefined;
  /** a picture is in it: it is never made as high as what stands beside it */
  isShaped?:  boolean | undefined;
  /** no size holds its words, so it has none by them */
  isTooLong?: boolean;
  /** by its words alone; a section is at least as large as its title */
  size:       Pair;
  /** for words with nothing round them: their size where they may be as wide as `most` */
  titleIn?:   ((most: number) => Pair) | undefined;
}
export interface Place {
  at:   Pair;
  size: Pair;
}
export type Pair = [number, number];

interface Sized {
  id:        string;
  isSection: boolean;
  isShaped:  boolean | undefined;
  size:      Pair;
}
