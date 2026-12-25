import { EMOJI, LETTERS, WIDE } from './widths.ts';

/** how much room words need, with no page: from a table of the page's own letters, and a little to spare */

/** how the page draws words: a part's own, its bold ones, a title's and an arrow's */
export const FACES = {
  arrow:  { size: 12, weight: 500 },
  plain:  { size: 14, weight: 400 },
  strong: { size: 14, weight: 500 },
  title:  { size: 14, weight: 600 },

  'large plain':  { size: 20, weight: 400 },
  'large strong': { size: 20, weight: 500 },
  'large title':  { size: 20, weight: 600 },
  'small plain':  { size: 12, weight: 400 },
  'small strong': { size: 12, weight: 500 },
  'small title':  { size: 12, weight: 600 },
} as const;

/** words on one line, in canvas px; the page never needs more */
export const widthOf = (words: string, face: Face) =>
  Math.ceil(sumOf(words, face) / 64);

/** how many lines words take in a room so wide, the way a browser fills them; a word wider than the room is broken in it */
export const linesOf = (words: Lines, wide: number): Filled => {
  const byWords = fill(words, wide, SPACES);
  const byPaths = byWords.isBroken ? fill(words, wide, SLASHES) : byWords;
  const all = [ byWords, byPaths, fill(words, wide, ANY_MARK) ];

  return {
    isBroken: byWords.isBroken,
    isTorn:   byPaths.isBroken,
    lines:    Math.max(...all.map(({ lines }) => lines)),
    widest:   Math.max(...all.map(({ widest }) => widest)),
  };
};
/** a browser may also end a line after a mark, like `-` or `/`; with a word wider than the room that can cost one more */
const SPACES = / +/u;
/** a browser ends no line after a slash by itself, so the page tells it of each of these */
export const afterSlashes = (text: string) =>
  text.split(/(?<=[^\s/]\/)(?=[^\s/])/u);
/** where a line of an arrow's words ends: there, and after a hyphen */
const SLASHES = /(?<=[^ /]\/)(?=[^ /])|(?<=[\p{L}\p{N}]-)(?=\p{L})| +/u;
const ANY_MARK = /(?<=[^\p{L}\p{N}\p{M} ])(?=[^ ])| +/u;

const fill = (words: Lines, wide: number, breaks: RegExp): Row => {
  let lines = 0;
  let widest = 0;
  let isBroken = false;

  for (const { face, text } of words) {
    const space = sumOf(' ', face) / 64;
    let x = 0;
    lines += 1;

    for (const word of text
      .replaceAll(/[\t\r ]+/gu, ' ')
      .trim()
      .split(breaks)) {
      const width = sumOf(word, face) / 64;
      // one space more than a browser sets where a line may end after a mark
      const next = x === 0 ? width : x + space + width;
      if (next <= wide) {
        x = next;
      } else if (width <= wide) {
        lines += 1;
        x = width;
      } else {
        isBroken = true;
        if (x > 0) lines += 1;
        x = 0;

        for (const { segment } of LETTER.segment(word)) {
          const letter = sumOf(segment, face) / 64;
          if (x > 0 && x + letter > wide) {
            lines += 1;
            widest = Math.max(widest, x);
            x = 0;
          }
          x += letter;
        }
      }
      widest = Math.max(widest, x);
    }
  }

  return { isBroken, lines, widest };
};

/** in 1/64 px, what a browser lays out in */
const sumOf = (words: string, face: Face) => {
  let sum = 0;

  for (const { segment } of LETTER.segment(words))
    sum += letterOf(segment, face);

  return sum * SPARE;
};
/** two letters side by side can stand a little further apart than each alone */
const SPARE = 1.01;
const LETTER = new Intl.Segmenter('en', { granularity: 'grapheme' });

const letterOf = (letter: string, face: Face) => {
  const known = TABLES[ face ].get(letter);
  if (known !== undefined) return known;
  if (/^\p{RGI_Emoji}$/v.test(letter)) return EMOJI[ face ];
  let width = 0;

  // what no font joins stands side by side; an accent stands on its letter
  for (const one of letter)
    if (!/[\p{M}\p{Cf}]/u.test(one))
      width +=
        TABLES[ face ].get(one) ??
        (/\p{Extended_Pictographic}/u.test(one) ? EMOJI[ face ] : WIDE[ face ]);

  return width;
};

const tableOf = (face: Face) =>
  new Map(
    Object.entries(LETTERS)
      .filter(([ key ]) => key.startsWith(`${ face } `))
      .flatMap(([ key, widths ]) => {
        const first = Number.parseInt(key.slice(face.length + 1), 16);

        return widths
          .split(' ')
          .map(
            (width, index) =>
              [ String.fromCodePoint(first + index), Number(width) ] as const,
          );
      }),
  );
const TABLES = Object.fromEntries(
  (Object.keys(FACES) as Face[]).map((face) => [ face, tableOf(face) ]),
) as Record<Face, ReturnType<typeof tableOf>>;

export type Face = keyof typeof FACES;
export type Lines = readonly { face: Face; text: string }[];

interface Filled extends Row {
  /** a word stands on two lines, and not as a path does, which ends one after a slash */
  isTorn: boolean;
}

interface Row {
  /** a word stands on two lines */
  isBroken: boolean;
  lines:    number;
  widest:   number;
}
