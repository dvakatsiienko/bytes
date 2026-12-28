import {
  endWord,
  isArrow,
  isLevel,
  isPlaced,
  jsonOf,
  MARK_LETTERS,
} from '../wire/index.ts';
import type { Canvas, CanvasPart } from '../wire/index.ts';

/**
 * A part as an agent reads it, with its mark: a short sign of how the part stood, `b4~k3f9`. Sent back with an edit it says what the
 * agent had seen. When a delete would take more along, a second half stands for all of that.
 */

/** the part itself, all that sits in it at any depth, and every arrow on them */
export const goneWith = (canvas: Canvas, id: string): ReadonlySet<string> => {
  const gone = new Set([ id ]);
  let count = 0;

  while (gone.size > count) {
    count = gone.size;

    for (const [ one, part ] of canvas)
      if (isPlaced(part) && part.in !== undefined && gone.has(part.in))
        gone.add(one);
  }

  for (const [ one, part ] of canvas)
    if (isArrow(part) && (gone.has(part.from) || gone.has(part.to)))
      gone.add(one);

  return gone;
};

/** the first half of a mark: the part itself */
export const ownMark = (id: string, part: CanvasPart) =>
  signOf(jsonOf(id, part));

/** the second half: what goes with it, none when nothing does */
export const restMark = (canvas: Canvas, id: string) => {
  const rest = [ ...goneWith(canvas, id) ].filter((one) => one !== id).toSorted();

  return rest.length === 0
    ? ''
    : signOf(
        rest
          .map((one) => {
            const part = canvas.get(one);

            return part ? `${ one }${ jsonOf(one, part) }` : one;
          })
          .join('\n'),
      );
};

/** `b4~k3f9`; an id that is not there has none */
export const markedId = (canvas: Canvas, id: string) => {
  const part = canvas.get(id);

  return part ? `${ id }~${ ownMark(id, part) }${ restMark(canvas, id) }` : id;
};

/** the whole part in one line */
export const partLine = (
  canvas: Canvas,
  id: string,
  placedByDima: ReadonlySet<string> = new Set(),
) => {
  const part = canvas.get(id);
  if (!part) return `there is no ${ id }`;
  const name = markedId(canvas, id);
  const text = part.text ? ` ${ quoted(part.text) }` : '';
  if (isArrow(part))
    return `${ name } ${ endWord(part.from, part.fromAt) } → ${ endWord(part.to, part.toAt) }${ part.line ? ` ${ part.line }` : '' }${ part.colour ? ` ${ part.colour }` : '' }${ text }`;
  const more = [
    part.pin && ' pinned',
    placedByDima.has(id) && ', placed by dima',
    part.in && ` in ${ part.in }`,
    'look' in part && part.look && ` ${ part.look }`,
    isLevel(part) && ' level',
    'colour' in part && part.colour && ` ${ part.colour }`,
    'letters' in part && part.letters && ` ${ part.letters } letters`,
    'screen' in part && ` shows ${ quoted(part.screen) }`,
  ];
  const about = part.description ? `, about ${ quoted(part.description) }` : '';

  return `${ name } at ${ part.at.join() } size ${ part.size.join() }${ more.filter(Boolean).join('') }${ text }${ about }`;
};

/** on one line for whoever reads it: json leaves three signs that end a line as they are */
export const quoted = (words: string) =>
  JSON.stringify(words).replaceAll(
    /[\u0085\p{Zl}\p{Zp}]/gu,
    (sign) => `\\u${ sign.charCodeAt(0).toString(16).padStart(4, '0') }`,
  );

/** no secret, only short: two states of one part share a sign once in 1.6 million */
const signOf = (text: string) => {
  let [ one, two ] = [ 0xde_ad_be_ef, 0x41_c6_ce_57 ];

  for (let at = 0; at < text.length; at += 1) {
    const code = text.charCodeAt(at);
    one = Math.imul(one ^ code, 2_654_435_761);
    two = Math.imul(two ^ code, 1_597_334_677);
  }
  one = Math.imul(one ^ (one >>> 16), 2_246_822_507) ^ (two >>> 13);

  return ((one >>> 0) % 36 ** MARK_LETTERS)
    .toString(36)
    .padStart(MARK_LETTERS, '0');
};
