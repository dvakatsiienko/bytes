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

/** what has to be there for an end: the part, or the section a loose one is counted from; none on the drawing's own ground */
export const leansOn = (end: string): string | undefined => {
  const loose = readLoose(end);

  return loose ? loose.in : end;
};
/** the same for both ends of an arrow */
export const endsOn = ({ from, to }: { from: string; to: string }) =>
  [ from, to ].flatMap((end) => leansOn(end) ?? []);

/** the same spot, once the corner it is counted from went out by so much, or as far away */
export const looseMoved = (
  end: string,
  [ x, y ]: readonly [number, number],
  /** the section it is counted from then; none on the drawing's own ground */
  into: string | undefined,
) => {
  const loose = readLoose(end);

  return loose
    ? looseWord({ at: [ loose.at[ 0 ] + x, loose.at[ 1 ] + y ], in: into })
    : end;
};

/** a place is on a part, so an end that goes nowhere has none */
export const placeSlip = (arrow: {
  from:    string;
  fromAt?: unknown;
  to:      string;
  toAt?:   unknown;
}) => {
  const end = (
    [
      [ arrow.from, arrow.fromAt ],
      [ arrow.to, arrow.toAt ],
    ] as const
  ).find(([ one, at ]) => at !== undefined && isLoose(one));

  return end && `has a place on a part for ${ end[ 0 ] }, where there is none`;
};

export interface LooseEnd {
  at:  readonly [number, number];
  in?: string | undefined;
}
