/**
 * An arrow's end that goes nowhere yet: one word, `40,80` from the drawing's corner or `40,80 in s1` from a section's. It stands in the
 * file, in a parts map and in every print alike, where another arrow has a part's id.
 */

const LOOSE =
  /^(?<x>0|-?[1-9]\d{0,6}),(?<y>0|-?[1-9]\d{0,6})(?: in (?<section>s[1-9]\d{0,8}))?$/u;
/** as far as any part may stand */
const FAR = 1_000_000;

export const readLoose = (end: string): LooseEnd | undefined => {
  const { section, x, y } = LOOSE.exec(end)?.groups ?? {};
  const at: [number, number] = [ Number(x), Number(y) ];
  // no word at all is no number either
  if (!at.every((one) => Math.abs(one) <= FAR)) return undefined;

  return section === undefined ? { at } : { at, in: section };
};

export const isLoose = (end: string) => readLoose(end) !== undefined;

/** whole numbers: a hand lets go between two */
export const looseWord = ({ at, in: section }: LooseEnd) =>
  `${ at.map((one) => String(Math.round(one))).join() }${ section === undefined ? '' : ` in ${ section }` }`;

/** the section it is counted from, none on the drawing's own ground and for a part */
export const looseIn = (end: string) => readLoose(end)?.in;

export interface LooseEnd {
  at:  readonly [number, number];
  in?: string | undefined;
}
