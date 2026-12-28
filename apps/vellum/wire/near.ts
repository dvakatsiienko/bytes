import type { Part } from './blueprint.ts';
import { isPlaced } from './blueprint.ts';
import type { BlueprintSpot, Near } from './comments.ts';

/** an empty spot has nothing of its own to hold to, so it holds to the part that stands nearest to it */

type EmptySpot = Extract<BlueprintSpot, { at: unknown }>;

/** the part nearest to it in the same section, or on the blueprint itself, and how far it is from the edges it is closest to; none where nothing else stands */
export const nearTo = (
  parts: ReadonlyMap<string, Part>,
  { at: [ x, y ], in: section }: EmptySpot,
): Near | undefined => {
  let best: { far: number; near: Near } | undefined;

  for (const [ id, part ] of parts) {
    if (!isPlaced(part) || part.in !== section) continue;
    const [ along, down ] = [
      edgeBy(x, part.at[ 0 ], part.size[ 0 ]),
      edgeBy(y, part.at[ 1 ], part.size[ 1 ]),
    ];
    const far = Math.hypot(along.far, down.far);
    if (best && best.far <= far) continue;
    best = {
      far,
      near: {
        from: [ along.from, down.from ],
        off:  [ along.off, down.off ],
        part: id,
      },
    };
  }

  return best?.near;
};

/** where it is by that part, wherever the part stands now and however large it is */
export const spotBy = (
  part: Pick<Extract<Part, { at: unknown }>, 'at' | 'in' | 'size'>,
  { from, off }: Near,
): EmptySpot => ({
  at: [
    part.at[ 0 ] + from[ 0 ] * part.size[ 0 ] + off[ 0 ],
    part.at[ 1 ] + from[ 1 ] * part.size[ 1 ] + off[ 1 ],
  ],
  ...(part.in !== undefined && { in: part.in }),
});

/** the same spot in the drawing as it is now; as it was, once that part is gone */
export const spotNow = (
  parts: ReadonlyMap<string, Part>,
  spot: BlueprintSpot,
  near: Near | undefined,
): BlueprintSpot => {
  const part = near && parts.get(near.part);

  return isPlaced(part) && near ? spotBy(part, near) : spot;
};

/** one side of it: which edge is closer, how far from that one the spot is, and how far from the part itself */
const edgeBy = (at: number, start: number, size: number) => {
  const [ first, last ] = [ at - start, at - start - size ];
  const from: 0 | 1 = Math.abs(first) <= Math.abs(last) ? 0 : 1;

  return {
    far: Math.max(-first, last, 0),
    from,
    off: from === 0 ? first : last,
  };
};
