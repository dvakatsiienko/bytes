import {
  endsOn,
  endWord,
  inOldNames,
  isArrow,
  isLevel,
  isLoose,
  isPlaced,
  jsonOf,
  MARK_LETTERS,
} from '../wire/index.ts';
import type { Blueprint, BlueprintPart, EndPlace } from '../wire/index.ts';

/**
 * A part as an agent reads it, with its mark: a short sign of how the part stood, `b4~k3f9`. Sent back with an edit it says what the
 * agent had seen. When a delete would take more along, a second half stands for all of that.
 */

/** the part itself, all that sits in it at any depth, and every arrow on them */
export const goneWith = (
  blueprint: Blueprint,
  id: string,
): ReadonlySet<string> => {
  const gone = new Set([ id ]);
  let count = 0;

  while (gone.size > count) {
    count = gone.size;

    for (const [ one, part ] of blueprint)
      if (isPlaced(part) && part.in !== undefined && gone.has(part.in))
        gone.add(one);
  }

  for (const [ one, part ] of blueprint)
    if (isArrow(part) && endsOn(part).some((end) => gone.has(end)))
      gone.add(one);

  return gone;
};

/** the first half of a mark: the part itself */
export const ownMark = (id: string, part: BlueprintPart) =>
  signOf(markedText(id, part));

/** a mark an agent has, or a press that waits in a browser, may be of the build before: a mark is made of the names that one knew, in its order */
const markedText = (id: string, part: BlueprintPart) => {
  const now = jsonOf(id, part);
  const old = inOldNames(now);
  if (old === now) return now;
  const fields = Object.entries(JSON.parse(old) as object);

  return JSON.stringify(
    Object.fromEntries(fields.toSorted(([ a ], [ b ]) => (a < b ? -1 : 1))),
  );
};

/** the second half: what goes with it, none when nothing does */
export const restMark = (blueprint: Blueprint, id: string) => {
  const rest = [ ...goneWith(blueprint, id) ]
    .filter((one) => one !== id)
    .toSorted();

  return rest.length === 0
    ? ''
    : signOf(
        rest
          .map((one) => {
            const part = blueprint.get(one);

            return part ? `${ one }${ markedText(one, part) }` : one;
          })
          .join('\n'),
      );
};

/** `b4~k3f9`; an id that is not there has none */
export const markedId = (blueprint: Blueprint, id: string) => {
  const part = blueprint.get(id);

  return part ? `${ id }~${ ownMark(id, part) }${ restMark(blueprint, id) }` : id;
};

/** the whole part in one line */
export const partLine = (
  blueprint: Blueprint,
  id: string,
  placedByDima: ReadonlySet<string> = new Set(),
) => {
  const part = blueprint.get(id);
  if (!part) return `there is no ${ id }`;
  const name = markedId(blueprint, id);
  const text = part.text ? ` ${ quoted(part.text) }` : '';
  if (isArrow(part))
    return `${ name } ${ endSaid(part.from, part.fromAt) } → ${ endSaid(part.to, part.toAt) }${ part.line ? ` ${ part.line }` : '' }${ part.colour ? ` ${ part.colour }` : '' }${ text }`;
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

const endSaid = (end: string, place: EndPlace | undefined) =>
  isLoose(end) ? `${ end } (${ NOWHERE })` : endWord(end, place);
export const NOWHERE = 'goes nowhere yet';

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
