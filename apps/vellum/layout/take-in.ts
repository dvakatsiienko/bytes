import { isPlaced, placeOf } from '../wire/index.ts';
import type {
  Blueprint,
  BlueprintPart as Part,
  Placed,
} from '../wire/index.ts';
import type { Change } from './edit.ts';

/** what goes into a new section of those he drew it round: each that lies whole in it now, at the place where it stands */
export const takenIn = (
  blueprint: Blueprint,
  id: string,
  takes: readonly string[],
): Change[] => {
  const section = blueprint.get(id) as Placed;
  const corner = placeOf(blueprint, id);

  return [ ...new Set(takes) ].flatMap((one) => {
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
