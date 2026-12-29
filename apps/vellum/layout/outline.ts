import {
  isArrow,
  isLevel,
  isLoose,
  isPlaced,
  kindOf,
  leansOn,
} from '../wire/index.ts';
import type { BlueprintOutline, BlueprintPart } from '../wire/index.ts';
import { roundnessOf } from './arrow-places.ts';
import { rectsOf } from './arrows.ts';
import { groundsIn, layersIn } from './grounds.ts';
import { seenWith } from './levels.ts';
import { routesOf } from './routes.ts';

/** a drawing with its levels closed, or what one of them holds, as shapes with no words: enough to know it by, small */
export const outlineOf = (
  file: ReadonlyMap<string, BlueprintPart>,
  level?: string,
): BlueprintOutline => {
  const { parts } = seenWith(
    level === undefined ? file : insideOf(file, level),
    new Set(),
  );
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

/** all that sits in a level as a drawing of its own */
const insideOf = (file: ReadonlyMap<string, BlueprintPart>, level: string) => {
  const isInside = (id: string): boolean => {
    const part = file.get(id);
    if (!isPlaced(part) || part.in === undefined) return false;

    return part.in === level || isInside(part.in);
  };

  return new Map(
    [ ...file ].flatMap(([ id, part ]): (readonly [string, BlueprintPart])[] => {
      if (isArrow(part)) {
        const isHere = (end: string) =>
          isLoose(end)
            ? leansOn(end) === level || isInside(leansOn(end) ?? '')
            : isInside(end);
        // counted from the level's own corner, which is the drawing's here
        const own = (end: string) =>
          isLoose(end) && leansOn(end) === level
            ? end.slice(0, end.indexOf(' '))
            : end;

        return isHere(part.from) && isHere(part.to)
          ? [[ id, { ...part, from: own(part.from), to: own(part.to) }]]
          : [];
      }
      if (!isInside(id)) return [];

      return [[ id, part.in === level ? { ...part, in: undefined } : part ]];
    }),
  );
};
