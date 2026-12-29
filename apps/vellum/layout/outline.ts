import { isArrow, isLevel, isPlaced, kindOf } from '../wire/index.ts';
import type { BlueprintOutline, BlueprintPart } from '../wire/index.ts';
import { roundnessOf } from './arrow-places.ts';
import { rectsOf } from './arrows.ts';
import { groundsIn, layersIn } from './grounds.ts';
import { seenWith } from './levels.ts';
import { routesOf } from './routes.ts';

/** a drawing with its levels closed, as shapes with no words: enough to know it by, small, in a list */
export const outlineOf = (
  file: ReadonlyMap<string, BlueprintPart>,
): BlueprintOutline => {
  const { parts } = seenWith(file, new Set());
  const rects = rectsOf(parts);
  const layers = layersIn(parts, rects, groundsIn(parts, rects));
  const shapes = [ ...rects ]
    // what stands on another is drawn over it
    .toSorted(
      ([ one ], [ other ]) =>
        (layers.get(one) ?? Infinity) - (layers.get(other) ?? Infinity) || 0,
    )
    .flatMap(([ id, { h, w, x, y }]) => {
      const part = parts.get(id);
      const kind = kindOf(id);
      if (!isPlaced(part) || kind === 'arrow') return [];
      const round = roundnessOf(parts, id);

      return [
        {
          at:     [ x, y, w, h ] as const,
          colour: 'colour' in part ? part.colour : undefined,
          // closed, a level is a tile with the ground of a box
          kind:   isLevel(part) ? 'box' : kind,
          round:  Math.min(
            round === 'ellipse' ? Infinity : round,
            Math.min(w, h) / 2,
          ),
        },
      ];
    });
  const ways = [ ...routesOf(parts, rects) ].flatMap(([ id, { corners }]) => {
    const arrow = parts.get(id);

    return arrow && isArrow(arrow)
      ? [
          {
            colour:  arrow.colour,
            corners: corners.map(({ x, y }) => [ x, y ] as const),
          },
        ]
      : [];
  });

  return { shapes, ways };
};
