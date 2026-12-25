import { isPlaced, placeOf } from '../wire/index.ts';
import type { Canvas, CanvasPart as Part, Placed } from '../wire/index.ts';
import type { Change } from './edit.ts';

/** what goes into a new section of those he drew it round: each that lies whole in it now, at the place where it stands */
export const takenIn = (
  canvas: Canvas,
  id: string,
  takes: readonly string[],
): Change[] => {
  const section = canvas.get(id) as Placed;
  const corner = placeOf(canvas, id);

  return [ ...new Set(takes) ].flatMap((one) => {
    const before = canvas.get(one);
    if (!isPlaced(before) || !canTake(canvas, section.in, one, before))
      return [];
    const [ x, y ] = placeOf(canvas, one);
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
  canvas: ReadonlyMap<string, Part>,
  into: string | undefined,
  id: string,
  part: Placed,
) => {
  if (part.in === into) return true;
  if (part.in !== undefined) return false;

  for (let around = into; around !== undefined;) {
    if (around === id) return false;
    const section = canvas.get(around);
    around = isPlaced(section) ? section.in : undefined;
  }

  return true;
};
