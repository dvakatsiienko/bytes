import type { Kind } from '../wire/index.ts';
import { GRID, onGrid } from './place-parts.ts';
import { FACES, linesOf, widthOf } from './words-width.ts';
import type { Lines } from './words-width.ts';

/** how large a part is, by its words alone: as wide as they read well in, and as high as their lines */

/** the place its words need, on the 4 px grid; more lines than a part may hold say how many there would be */
export const sizeFor = (
  kind: Exclude<Kind, 'arrow' | 'section'>,
  part: Worded,
  shapes: Shapes = new Map(),
): Sized => {
  const shape = kind === 'board' && shapes.get(part.board ?? '');
  if (shape) return aroundPage(wordsOf(kind, part), shape);
  const words = wordsOf(kind, part);
  const pad = kind === 'text' ? 0 : PAD;
  const most = kind === 'text' ? Number.POSITIVE_INFINITY : MOST_LINES;
  const fill = (wide: number) => linesOf(words, wide - 2 * pad);
  // a few lines in a narrow part before one long one, and no word on two lines while a wider part holds it
  const wide =
    WIDTHS.find((width) => {
      const { isBroken, lines } = fill(width);

      return !isBroken && lines <= words.length + EASY_LINES;
    }) ?? WIDEST;
  const { isBroken, lines } = fill(wide);
  if (lines > most) return { lines };
  let w = wide;

  for (let less = wide - GRID; less >= NARROWEST; less -= GRID) {
    const tried = fill(less);
    if (tried.lines > lines || (tried.isBroken && !isBroken)) break;
    w = less;
  }
  // the line that says what a board is
  const high = (lines + (kind === 'board' && !saysBoard(part) ? 1 : 0)) * LINE;
  if (kind === 'text') return { size: [ w, high + 2 * TEXT_PAD ] };
  if (kind === 'circle') return { size: aroundWords(w, words.length, fill) };

  return { size: [ w, high + 2 * PAD ] };
};

/** a design board has its page's own shape under its title, the whole of it */
const aroundPage = (
  words: Lines,
  [ wide, high ]: readonly [number, number],
): Sized => {
  let title = LINE;

  for (;;) {
    const most = PAGE[ 1 ] - title - 2 * TEXT_PAD;
    const scale = Math.min(PAGE[ 0 ] / wide, most / high);
    const w = Math.max(NARROWEST, onGrid(wide * scale));
    const { lines } = linesOf(words, w - 2 * PAD);
    if (lines > MOST_LINES) return { lines };
    if (lines * LINE <= title)
      return { size: [ w, onGrid(high * scale) + title + 2 * TEXT_PAD ] };
    title = lines * LINE;
  }
};
/** the most a board takes, its title and its page */
const PAGE = [ 320, 480 ] as const;

/** the words over a whole drawing: as few lines as `most` lets them have */
export const overAll = (part: Worded, most: number): [number, number] => {
  const words = wordsOf('text', part);
  const wide = Math.min(most, WIDEST_OVER_ALL);
  const { lines } = linesOf(words, wide);
  let w = wide;

  while (w > NARROWEST && linesOf(words, w - GRID).lines === lines) w -= GRID;

  return [ w, lines * LINE + 2 * TEXT_PAD ];
};
/** a longer line is hard to read */
const WIDEST_OVER_ALL = 720;

/** the least a section takes, by its title; what it holds makes it larger */
export const titleSize = (text: string): [number, number] => [
  onGrid(widthOf(text, 'title') + 2 * PAD),
  0,
];

/** why a section or a level can't have this title: it stands on one line, and makes its section that wide */
export const titleTooLong = (name: string, text: string) => {
  const wide = widthOf(text, 'title');

  return wide > WIDEST_TITLE
    ? `the title of ${ name } takes ${ wide } px, and one holds ${ WIDEST_TITLE }, some 45 letters: say less, and the rest in its about`
    : undefined;
};

const WIDEST_TITLE = 360;

/** a closed level is a tile: its title, and under it how much it holds */
export const closedSize = (text: string): [number, number] => [
  Math.max(onGrid(titleSize(text)[ 0 ] + SIGN), 240),
  72,
];
/** beside the title of a level stands the sign that opens or closes it: its room, the wider of the two */
export const SIGN = 40;

/** a circle's words stand inside its curve, corners and all; a wider one fills its lines anew. `own` lines the words have themselves */
const aroundWords = (
  least: number,
  own: number,
  fill: (wide: number) => { lines: number; widest: number },
): [number, number] => {
  let w = least;
  let h = fill(w).lines * LINE + 2 * PAD;

  for (;;) {
    const { lines, widest: seen } = fill(w);
    // the page's own letters are a little narrower, so a line that goes on in the next may be as long as the room
    const widest = lines > own ? w - 2 * PAD : seen;
    if ((widest / w) ** 2 + ((lines * LINE) / h) ** 2 <= 1) return [ w, h ];
    h += GRID;
    if (w < WIDEST) w += GRID;
  }
};

/** how high a part so wide has to be for all of its words, and whether one of them would stand on two lines */
export const heightFor = (kind: Kind, part: Worded, w: number) => {
  const words = wordsOf(kind, part);
  const wide = w - 2 * (kind === 'text' ? 0 : sidePad(w));
  const { isBroken, lines, widest: seen } = linesOf(words, wide);
  const own = kind === 'board' && !saysBoard(part) ? 1 : 0;
  const high = (lines + own) * LINE + 2 * TEXT_PAD;
  if (kind !== 'circle') return { high, isBroken };
  // its words stand inside its curve; a line that goes on in the next may be as long as the room
  const widest = lines > words.length ? wide : seen;

  return {
    high: Math.max(
      high,
      onGrid((lines * LINE) / Math.sqrt(1 - (widest / w) ** 2)),
    ),
    isBroken,
  };
};

/** how high a design board so wide is, with its page's own shape under its title; none where that has no room */
export const boardHigh = (
  part: Worded,
  w: number,
  [ wide, high ]: readonly [number, number],
) => {
  const { isBroken, lines } = linesOf(wordsOf('board', part), w - 2 * PAD);

  return isBroken || lines > MOST_LINES
    ? undefined
    : onGrid((w * high) / wide) + lines * LINE + 2 * TEXT_PAD;
};

/** how high the title over a board's picture is, all of it */
export const boardTitleHigh = (part: Worded, w: number) =>
  linesOf(wordsOf('board', part), w - 2 * sidePad(w)).lines * LINE +
  2 * TEXT_PAD;

/** under all of a board's title there is room for one more line, which says that it is a board, or gone */
export const hasLineUnder = (part: Worded, [ w, h ]: readonly [number, number]) =>
  boardTitleHigh(part, w) + LINE <= h;

/** the page draws so many whole lines of a part's words, and here that is not all of them */
export const isCutAt = (
  kind: Kind,
  part: Worded,
  [ w, h ]: readonly [number, number],
) => {
  const pad = kind === 'text' ? 0 : sidePad(w);
  // a title has one line
  if (kind === 'section')
    return (
      part.text.includes('\n') ||
      widthOf(part.text, 'title') > w - 2 * pad - (part.level ? SIGN : 0)
    );
  const most = Math.max(1, Math.floor((h - 2 * TEXT_PAD) / LINE));

  return linesOf(wordsOf(kind, part), w - 2 * pad).lines > most;
};

/** the largest letters, up to `most`, in which a room still holds all of a part's words; the page's own size where none does */
export const largestLetters = (
  kind: Kind,
  part: Worded,
  [ w, h ]: readonly [number, number],
  most: number,
) => {
  const words = wordsOf(kind, part);

  for (let size = Math.floor(most); size > LETTERS; size -= 1) {
    const scale = LETTERS / size;
    const lines = Math.max(1, Math.floor((h * scale) / LINE));
    if (linesOf(words, w * scale).lines <= lines) return size;
  }

  return LETTERS;
};
export const LETTERS = FACES.plain.size;

/** its own words tell what it is, so no line under them has to */
export const saysBoard = ({ board = '', text }: Worded) =>
  /\bboard\b/iu.test(text || board);

/** a part's words in the letters the page gives them */
const wordsOf = (kind: Kind, { board = '', look, text }: Worded): Lines => {
  const lines = (text || board).split('\n');

  return lines.map((line, index) => {
    if (kind === 'text') return { face: 'plain', text: line };
    if (kind === 'section') return { face: 'title', text: line };
    if (look !== 'card') return { face: 'strong', text: line };

    return { face: index === 0 ? 'title' : 'plain', text: line };
  });
};

/** what the page sets beside words, less in a narrow part, above and under them, and how high one line of them is */
const PAD = 16;
export const sidePad = (w: number) => Math.min(PAD, w / 5);
export const TEXT_PAD = 10;
export const LINE = 20;
const NARROWEST = 120;
const WIDEST = 320;
const WIDTHS = [ 200, 240, 280 ];
/** so many lines more than its words have themselves are easy to read */
const EASY_LINES = 2;
export const MOST_LINES = 6;

/** what of a part says how many words it has, and in which letters */
interface Worded {
  board?: string | undefined;
  /** a section that opens and closes */
  level?: boolean | undefined;
  look?:  string | undefined;
  text:   string;
}
/** how wide and how high the page of each design board is, by the words that name it; none for one that is not there */
export type Shapes = ReadonlyMap<string, readonly [number, number]>;
export type Sized = { lines: number } | { size: [number, number] };
