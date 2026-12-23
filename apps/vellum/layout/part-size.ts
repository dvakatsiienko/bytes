import type { Kind, Placed } from '../wire/index.ts';
import { GRID } from './place-parts.ts';
import { linesOf } from './words-width.ts';
import type { Lines } from './words-width.ts';

/** how large a part is, by its words alone: as wide as they read well in, and as high as their lines */

/** the place its words need, on the 4 px grid; more lines than a part may hold say how many there would be */
export const sizeFor = (
  kind: Exclude<Kind, 'arrow' | 'section'>,
  part: Pick<Placed, 'text'> & { board?: string; look?: string },
): Sized => {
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
  const high = (lines + (kind === 'board' ? 1 : 0)) * LINE;
  if (kind === 'text') return { size: [ w, high + 2 * TEXT_PAD ] };
  if (kind === 'circle') return { size: aroundWords(w, words.length, fill) };

  return { size: [ w, high + 2 * PAD ] };
};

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

/** a part's words in the letters the page gives them */
const wordsOf = (
  kind: Kind,
  { board = '', look, text }: { board?: string; look?: string; text: string },
): Lines => {
  const lines = (text || board).split('\n');

  return lines.map((line, index) => {
    if (kind === 'text') return { face: 'plain', text: line };
    if (look !== 'card') return { face: 'strong', text: line };

    return { face: index === 0 ? 'title' : 'plain', text: line };
  });
};

/** what the page sets round words, and one line of them */
const PAD = 16;
const TEXT_PAD = 10;
const LINE = 20;
const NARROWEST = 120;
const WIDEST = 320;
const WIDTHS = [ 200, 240, 280 ];
/** so many lines more than its words have themselves are easy to read */
const EASY_LINES = 2;
export const MOST_LINES = 6;

export type Sized = { lines: number } | { size: [number, number] };
