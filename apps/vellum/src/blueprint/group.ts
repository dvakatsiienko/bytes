import { isOn, levelsAround } from '../../layout/index.ts';
import { isLevel, isPlaced, kindOf } from '../../wire/index.ts';
import { isCarried } from '@/blueprint/hand.ts';
import { levelsHolding } from '@/blueprint/place.ts';
import type { Parts } from '@/blueprint/place.ts';
import type { Drawn } from '@/blueprint/view.ts';
import type { Rect } from '@/geometry';

/** several parts picked at once: which ones, worked out from the drawing as he sees it. An arrow is never one of them: it goes with its ends */

/** the ones that stand in no other of them: what is done to a section is done to all in it, once */
export const rootsOf = (parts: Parts, ids: readonly string[]) => {
  const all = new Set(ids);

  return ids.filter((id) => {
    const part = parts.get(id);

    return !(isPlaced(part) && isCarried(parts, part.in, all));
  });
};

/** each part he can take hold of that his frame touches; a section he sees into counts once the frame goes over its edge, for a frame in its room means what stands there */
export const touchedBy = (
  { near: { rects } }: Pick<Drawn, 'near'>,
  file: Parts,
  open: ReadonlySet<string>,
  frame: Rect,
) =>
  [ ...rects ].flatMap(([ id, rect ]) => {
    const isRoom =
      kindOf(id) === 'section' && (open.has(id) || !isLevel(file.get(id)));
    const isInside =
      frame.x >= rect.x &&
      frame.y >= rect.y &&
      frame.x + frame.w <= rect.x + rect.w &&
      frame.y + frame.h <= rect.y + rect.h;

    return isOn(frame, rect, 0) && !(isRoom && isInside) ? [ id ] : [];
  });

/** all parts of the level he is in: the one round what he picked, else the whole; what a level in it holds is that one's */
export const allBeside = (
  { near, rects }: Pick<Drawn, 'near' | 'rects'>,
  file: Parts,
  picked: string | undefined,
) => {
  const levelOf = (id: string) => levelsAround(file, id).at(-1);
  const level =
    picked === undefined ? near.level : levelsHolding(file, picked).at(-1);

  return [ ...rects.keys() ].filter((id) => levelOf(id) === level);
};

/** round all of them */
export const roundAll = (
  rects: ReadonlyMap<string, Rect>,
  ids: readonly string[],
): Rect | undefined => {
  const all = ids.flatMap((id) => rects.get(id) ?? []);
  if (all.length === 0) return undefined;
  const [ x, y ] = [
    Math.min(...all.map((one) => one.x)),
    Math.min(...all.map((one) => one.y)),
  ];

  return {
    h: Math.max(...all.map((one) => one.y + one.h)) - y,
    w: Math.max(...all.map((one) => one.x + one.w)) - x,
    x,
    y,
  };
};
