import { isArrow, kindOf } from '../wire/index.ts';
import type { CanvasPart } from '../wire/index.ts';
import { rectsOf } from './arrows.ts';
import { areFork, isAlong, isOn, linesIn, routesOf } from './routes.ts';

/** the arrows that read wrong for want of room: one that runs behind a part it does not join, and one that lies on another for a stretch. Arrows that leave one part together, or come to one together, read as a fork */
export const tanglesOf = (parts: Parts): ReadonlyMap<string, Tangle> => {
  const rects = rectsOf(parts);
  const solid = [ ...rects ].filter(([ id ]) => kindOf(id) !== 'section');
  const runs = [ ...routesOf(parts, rects) ].flatMap(([ id, { corners }]) => {
    const arrow = parts.get(id);

    return arrow && isArrow(arrow)
      ? [{ arrow, id, pieces: linesIn(corners) }]
      : [];
  });

  return new Map(
    runs.flatMap(({ arrow, id, pieces }) => {
      const behind = solid
        .filter(
          ([ part, rect ]) =>
            part !== arrow.from &&
            part !== arrow.to &&
            pieces.some((piece) => isOn(piece, rect, 0)),
        )
        .map(([ part ]) => part);
      const along = runs
        .filter(
          (other) =>
            other.id !== id &&
            !areFork(other.arrow, arrow) &&
            pieces.some((piece) =>
              other.pieces.some((one) => isAlong(piece, one)),
            ),
        )
        .map((other) => other.id);

      return behind.length + along.length > 0
        ? [ [ id, { along, behind }] as const ]
        : [];
    }),
  );
};

type Parts = ReadonlyMap<string, CanvasPart>;

export interface Tangle {
  /** the arrows it lies on for a stretch */
  along:  string[];
  /** the parts it runs behind */
  behind: string[];
}
