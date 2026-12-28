import { isLevel, isPlaced, kindOf } from '../wire/index.ts';
import type { BlueprintPart, Placed, Side } from '../wire/index.ts';
import { closedSize, heightFor, screenHigh, titleSize } from './part-size.ts';
import type { Shapes, Titled } from './part-size.ts';
import { GRID, MARGIN, onGrid, TITLE } from './place-parts.ts';
import type { Pair } from './place-parts.ts';

/** the size a part needs with these words in it, in letters of this size; none where it has it. A screen's is its page's */
export const sizeWithWords = (
  parts: Parts,
  id: string,
  part: BlueprintPart,
  words: Titled,
): Pair | undefined => {
  if (!isPlaced(part) || 'screen' in part) return undefined;
  const needed = isLevel(part)
    ? closedSize(words)
    : resizeTo(new Map(parts).set(id, { ...part, ...words }), id, {
        side: kindOf(id) === 'text' ? 'e' : 'se',
        size: part.size,
      })?.size;
  // his hand may leave a section narrower than its title; words said anew are whole
  const size: Pair | undefined =
    needed && kindOf(id) === 'section'
      ? [ Math.max(needed[ 0 ], titleSize(words)[ 0 ]), needed[ 1 ] ]
      : needed;

  return size && size.join() !== part.size.join() ? size : undefined;
};

/**
 * A part made larger or smaller by one of its sides or corners, for his mouse, his keys and the server alike. What he does not
 * hold stays where it is. It stops at its words, or at what it holds, and says which.
 */
export const resizeTo = (
  parts: Parts,
  id: string,
  { isByHand = false, isEven = false, side, size: [ wide, high ] }: Wanted,
  shapes: Shapes = new Map(),
): Resized | undefined => {
  const part = parts.get(id);
  if (!isPlaced(part)) return undefined;
  const isAlong = side.includes('e') || side.includes('w');
  const isDown = side.includes('n') || side.includes('s');
  // one he drew smaller does not jump in his hand
  const leasts = part.size.map((is) =>
    isByHand ? Math.min(LEAST, is) : LEAST,
  ) as Pair;
  const wanted: Pair = [
    isAlong ? Math.max(leasts[ 0 ], wide) : part.size[ 0 ],
    isDown ? Math.max(leasts[ 1 ], high) : part.size[ 1 ],
  ];
  const asked: Pair = [ wide, high ];
  const given = {
    asked,
    isAlong,
    isDown,
    isEven,
    least: leasts[ 0 ],
    part,
    step:  isByHand ? 1 : GRID,
    wanted,
  };
  const { size, stop } =
    kindOf(id) === 'section'
      ? sectionTo(parts, id, side, given)
      : 'screen' in part
        ? screenTo(given, shapes.get(part.screen))
        : wordsTo(id, given);

  // by his hand it stops there, though a line of words needs no more than the least
  const isLeast =
    part.text !== '' &&
    ((isAlong && wide < leasts[ 0 ]) || (isDown && high < leasts[ 1 ]));

  return {
    ...edgesOf(part, side, size),
    stop: stop ?? (isLeast ? 'words' : undefined),
  };
};

/** the sides he does not hold stay */
const edgesOf = (
  { at: [ x, y ], size: [ w, h ] }: Placed,
  side: Side,
  size: Pair,
) => ({
  at: [
    side.includes('w') ? x + w - size[ 0 ] : x,
    side.includes('n') ? y + h - size[ 1 ] : y,
  ] as Pair,
  size,
});

/** a box, a circle or a text: no word is cut, and none stands on two lines */
const wordsTo = (id: string, given: Given): Sized => {
  const { isAlong, isDown, isEven, part, step, wanted } = given;
  const kind = kindOf(id);
  if (part.text === '' && kind !== 'text')
    return isEven
      ? evenTo(given, () => true)
      : { size: wanted, stop: undefined };
  const needs = (w: number) => heightFor(kind, part, w);
  const isWhole = (w: number) => !needs(w).isBroken;
  if (isEven)
    return evenTo(given, ([ w, h ]) => isWhole(w) && h >= needs(w).high);
  if (!isAlong) {
    const least = needs(wanted[ 0 ]).high;

    return sizeOf(wanted, [ wanted[ 0 ], Math.max(wanted[ 1 ], least) ]);
  }
  const w = leastFrom(wanted[ 0 ], isWhole, step);
  // the lines of a text follow its width
  if (kind === 'text' && !isDown)
    return {
      size: [ w, needs(w).high ],
      stop: w > wanted[ 0 ] ? 'words' : undefined,
    };
  if (isDown) return sizeOf(wanted, [ w, Math.max(wanted[ 1 ], needs(w).high) ]);
  const high = part.size[ 1 ];
  // by its side alone it stays as high, but for one that was too low for its words before
  const most = Math.max(w, onGrid(part.size[ 0 ]));
  const isRoom = (one: number) => isWhole(one) && needs(one).high <= high;

  return isRoom(most)
    ? sizeOf(wanted, [
        // a wider circle may need more height for the same lines
        kind === 'circle'
          ? firstUpTo(most, w, isRoom, step)
          : leastFrom(w, isRoom, step),
        high,
      ])
    : sizeOf(wanted, [ w, Math.max(high, needs(w).high) ]);
};

/** a design's screen keeps the shape of its page, under its title */
const screenTo = (
  given: Given,
  shape: readonly [number, number] | undefined,
): Sized => {
  const { isAlong, isDown, part, wanted } = given;
  if (!shape)
    return evenTo(given, ([ w, h ]) => h >= heightFor('screen', part, w).high);
  // the size he saw, sent as his edit, comes out the same
  if (screenHigh(part, given.asked[ 0 ], shape) === given.asked[ 1 ])
    return { size: given.asked, stop: undefined };
  const highAt = (w: number) => screenHigh(part, w, shape) ?? Infinity;
  const isWhole = (w: number) => highAt(w) < Infinity;
  const least = leastFrom(LEAST, isWhole);
  const down = isDown
    ? lowestFor(wanted[ 1 ], { least, was: part.size[ 0 ] }, highAt, shape)
    : undefined;
  const w = Math.max(least, down?.w ?? 0, isAlong ? wanted[ 0 ] : 0);
  const isLeast = isAlong ? w === least && w > wanted[ 0 ] : down?.isLeast;

  return { size: [ w, highAt(w) ], stop: isLeast ? 'words' : undefined };
};

/**
 * How wide a design's screen is that he pulls to this height. A narrower one can be higher, once its title takes a line more, so
 * it is looked for from the wide side, and is never narrower than the lowest there is. Made lower it gets no wider.
 */
const lowestFor = (
  wish: number,
  { least, was }: { least: number; was: number },
  highAt: (w: number) => number,
  [ wide, high ]: readonly [number, number],
) => {
  const titleAt = (w: number) => highAt(w) - onGrid((w * high) / wide);
  // from here on its title is as short as it gets, so a wider one is always higher
  const even = leastFrom(least, (w) => titleAt(w) <= titleAt(FARTHEST));
  const from = highAt(was) > wish ? Math.min(even, onGrid(was)) : even;
  if (highAt(from) < wish)
    return { isLeast: false, w: leastFrom(from, (w) => highAt(w) >= wish) };
  let lowest = from;

  for (let w = from; w >= least; w -= GRID) {
    if (highAt(w) < wish) return { isLeast: false, w: w + GRID };
    if (highAt(w) < highAt(lowest)) lowest = w;
  }

  return { isLeast: highAt(lowest) > wish, w: lowest };
};

/** a section holds what it holds, with the room round it that it had at least */
const sectionTo = (
  parts: Parts,
  id: string,
  side: Side,
  given: Given,
): Sized => {
  const { isEven, part, wanted } = given;
  const inside = [ ...parts.values() ].flatMap((one) =>
    isPlaced(one) && one.in === id ? [ one ] : [],
  );
  const before: Pair = [ MARGIN, TITLE ];
  const leasts = ([ 0, 1 ] as const).map((axis) => {
    const was = part.size[ axis ];
    if (inside.length === 0) return Math.min(was, before[ axis ] + MARGIN);
    const from = Math.min(...inside.map(({ at }) => at[ axis ]));
    const to = Math.max(...inside.map(({ at, size }) => at[ axis ] + size[ axis ]));

    return side.includes(axis === 0 ? 'w' : 'n')
      ? was - Math.max(0, from - before[ axis ])
      : Math.min(was, to + MARGIN);
  }) as Pair;
  const title = Math.min(part.size[ 0 ], titleSize(part)[ 0 ]);
  const least: Pair = [ Math.max(title, leasts[ 0 ]), leasts[ 1 ] ];
  const isTitle = title > leasts[ 0 ];
  const made = isEven
    ? evenTo(given, ([ w, h ]) => w >= least[ 0 ] && h >= least[ 1 ])
    : sizeOf(wanted, [
        given.isAlong ? Math.max(wanted[ 0 ], least[ 0 ]) : wanted[ 0 ],
        given.isDown ? Math.max(wanted[ 1 ], least[ 1 ]) : wanted[ 1 ],
      ]);
  if (!made.stop) return made;

  return {
    ...made,
    stop: isTitle && wanted[ 1 ] >= least[ 1 ] ? 'title' : 'inside',
  };
};

/** in the shape it had, as near to his wish as `isRoom` lets it */
const evenTo = (
  { isAlong, isDown, least, part, step, wanted }: Given,
  isRoom: (size: Pair) => boolean,
): Sized => {
  const [ w, h ] = part.size;
  const sizeAt = (one: number): Pair => [
    one,
    step === GRID
      ? onGrid((one * h) / w)
      : Math.max(4, Math.round((one * h) / w)),
  ];
  // the size he saw, sent as his edit, comes out the same
  const asked = Math.max(
    least,
    isAlong ? wanted[ 0 ] : 0,
    isDown ? leastFrom(least, (one) => sizeAt(one)[ 1 ] >= wanted[ 1 ], step) : 0,
  );
  const wide = firstUpTo(w, asked, (one) => isRoom(sizeAt(one)), step);

  return { size: sizeAt(wide), stop: wide > asked ? 'words' : undefined };
};

/** the first length from here on that has the room, where a longer one may lack it: none is passed over up to `known`, which has it as a rule */
const firstUpTo = (
  known: number,
  from: number,
  isRoom: (length: number) => boolean,
  step: number,
) => {
  for (let one = from; one < known; one += step) if (isRoom(one)) return one;

  return leastFrom(Math.max(from, known), isRoom, step);
};

/** the first length from here on, step by step, that has the room; every longer one has it too */
const leastFrom = (
  from: number,
  isRoom: (length: number) => boolean,
  step: number = GRID,
) => {
  if (isRoom(from)) return from;
  let low = from;
  let far = step;

  while (!isRoom(low + far) && far < FARTHEST) far *= 2;
  let high = low + far;

  while (high - low > step) {
    const middle = low + Math.floor((high - low) / 2 / step) * step;
    if (isRoom(middle)) high = middle;
    else low = middle;
  }

  return high;
};

const sizeOf = (wanted: Pair, size: Pair): Sized => ({
  size,
  stop: size.some((one, axis) => one > (wanted[ axis ] ?? 0))
    ? 'words'
    : undefined,
});

/** small, and still there to take hold of */
const LEAST = 40;
/** the longest word is far shorter */
const FARTHEST = 2 ** 17;

type Parts = ReadonlyMap<string, BlueprintPart>;

interface Wanted {
  /** to the px, and as small as he drew it; else on the grid */
  isByHand?: boolean | undefined;
  /** it keeps its shape */
  isEven?:   boolean | undefined;
  side:      Side;
  size:      Pair;
}

interface Given {
  /** by a side alone the other length is the one it has */
  asked:   Pair;
  isAlong: boolean;
  isDown:  boolean;
  isEven:  boolean;
  /** the narrowest it gets */
  least:   number;
  part:    Placed;
  step:    number;
  wanted:  Pair;
}

interface Sized {
  size: Pair;
  stop: Stop | undefined;
}

interface Resized extends Sized {
  at: Pair;
}
/** what needs the room it has now */
export type Stop = 'inside' | 'title' | 'words';
