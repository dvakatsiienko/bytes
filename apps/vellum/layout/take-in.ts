import {
  isArrow,
  isPlaced,
  looseMoved,
  placeOf,
  readLoose,
} from '../wire/index.ts';
import type {
  Blueprint,
  BlueprintPart as Part,
  Placed,
} from '../wire/index.ts';
import type { Change } from './edit.ts';

/** what goes into a new section of those he drew it round: each that lies whole in it now, at the place where it stands, and an arrow's end that goes nowhere yet */
export const takenIn = (
  blueprint: Blueprint,
  id: string,
  takes: readonly string[],
): Change[] => {
  const section = blueprint.get(id) as Placed;
  const corner = placeOf(blueprint, id);

  const parts = [ ...new Set(takes) ].flatMap((one): Change[] => {
    const before = blueprint.get(one);
    if (!isPlaced(before) || !canTake(blueprint, section.in, one, before))
      return [];
    const [ x, y ] = placeOf(blueprint, one);
    const at: [number, number] = [ x - corner[ 0 ], y - corner[ 1 ] ];
    const isIn = at.every(
      (far, axis) =>
        far >= 0 && far + (before.size[ axis ] ?? 0) <= (section.size[ axis ] ?? 0),
    );

    return isIn && one !== id
      ? [{ after: { ...before, at, in: id }, before, id: one }]
      : [];
  });
  /** counted from the new corner, for one on the same ground that lies in it */
  const endIn = (end: string) => {
    const loose = readLoose(end);
    if (!loose || loose.in !== section.in) return end;
    const by = section.at.map((far) => -far) as [number, number];
    const isIn = loose.at.every(
      (far, axis) =>
        far >= (section.at[ axis ] ?? 0) &&
        far <= (section.at[ axis ] ?? 0) + (section.size[ axis ] ?? 0),
    );

    return isIn ? looseMoved(end, by, id) : end;
  };
  const arrows = [ ...blueprint ].flatMap(([ one, before ]): Change[] => {
    if (!isArrow(before)) return [];
    const [ from, to ] = [ endIn(before.from), endIn(before.to) ];

    return from === before.from && to === before.to
      ? []
      : [{ after: { ...before, from, to }, before, id: one }];
  });

  return [ ...parts, ...arrows ];
};

/** a section in `into` takes what stands beside it, or on the desk: what another section holds comes along with that one alone, and none goes into itself */
export const canTake = (
  blueprint: ReadonlyMap<string, Part>,
  into: string | undefined,
  id: string,
  part: Placed,
) => {
  if (part.in === into) return true;
  if (part.in !== undefined) return false;

  for (let around = into; around !== undefined;) {
    if (around === id) return false;
    const section = blueprint.get(around);
    around = isPlaced(section) ? section.in : undefined;
  }

  return true;
};
