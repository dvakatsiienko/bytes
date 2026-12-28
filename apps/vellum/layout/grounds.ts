import { isPlaced, kindOf, tilesIn } from '../wire/index.ts';
import type { BlueprintPart } from '../wire/index.ts';
import type { Rect } from './arrows.ts';

/**
 * The boxes, circles and screens that others stand on, each with how many it stands on itself: a page he drew as a box, with a list and
 * a form over it. Such a one is no thing in an arrow's way but the ground it runs on, as a section is.
 */
export const groundsIn = (
  parts: ReadonlyMap<string, BlueprintPart>,
  rects: ReadonlyMap<string, Rect>,
): ReadonlySet<string> => {
  const all = [ ...rects ]
    .filter(([ id ]) => isPlaced(parts.get(id)))
    .toSorted(([ , one ], [ , other ]) => one.x - other.x);
  const grounds = new Set<string>();

  for (const [ index, [ id, ground ]] of all.entries()) {
    if (kindOf(id) === 'section' || kindOf(id) === 'text') continue;

    // what lies in it begins at its left side, or after it
    let at = index;

    while (all[ at - 1 ]?.[ 1 ].x === ground.x) at -= 1;

    for (; at < all.length; at += 1) {
      const [ other, rect ] = all[ at ] as [string, Rect];
      if (rect.x > ground.x + ground.w) break;
      if (other === id || !isStandingOn(rect, ground)) continue;
      grounds.add(id);
      break;
    }
  }

  return grounds;
};

/** it lies in the other whole, and is the smaller one */
export const isStandingOn = (one: Rect, ground: Rect) =>
  one.x >= ground.x &&
  one.y >= ground.y &&
  one.x + one.w <= ground.x + ground.w &&
  one.y + one.h <= ground.y + ground.h &&
  one.w * one.h < ground.w * ground.h;

/** how high each section and each ground lies, the one that holds all others lowest */
export const layersIn = (
  parts: ReadonlyMap<string, BlueprintPart>,
  rects: ReadonlyMap<string, Rect>,
  grounds: ReadonlySet<string>,
): ReadonlyMap<string, number> => {
  const layers = new Map<string, number>();
  const low = [ ...rects ]
    .filter(([ id ]) => kindOf(id) === 'section' || grounds.has(id))
    .toSorted(([ , one ], [ , other ]) => other.w * other.h - one.w * one.h);
  const layerOf = (id: string, rect: Rect): number => {
    const part = parts.get(id);
    const around = isPlaced(part) ? part.in : undefined;
    const known = layers.get(id);
    if (known !== undefined) return known;
    const its = around === undefined ? undefined : rects.get(around);
    let layer = around === undefined || !its ? 0 : layerOf(around, its) + 1;

    // with no ground among them the sections alone say it
    for (const [ under, ground ] of grounds.size > 0 ? low : [])
      if (under !== id && layers.has(under) && isStandingOn(rect, ground))
        layer = Math.max(layer, (layers.get(under) as number) + 1);
    layers.set(id, layer);

    return layer;
  };

  for (const [ id, rect ] of low) layerOf(id, rect);

  return layers;
};

/** what arrows run on: a section that shows what it holds, and a ground */
export const floorsIn = (
  parts: ReadonlyMap<string, BlueprintPart>,
  rects: ReadonlyMap<string, Rect>,
) => {
  const [ tiles, grounds ] = [ tilesIn(parts), groundsIn(parts, rects) ];

  return {
    grounds,
    isFloor: (id: string) =>
      grounds.has(id) || (kindOf(id) === 'section' && !tiles.has(id)),
  };
};
