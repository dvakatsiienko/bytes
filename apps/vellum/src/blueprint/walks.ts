import { isLevel, isPlaced } from '../../wire/index.ts';
import {
  arrowBeside,
  levelsHolding,
  partBeside,
  partNear,
} from '@/blueprint/place.ts';
import type { Parts, Point } from '@/blueprint/place.ts';
import type { Drawn } from '@/blueprint/view.ts';
import { drawnWith } from '@/blueprint/view.ts';
import type { Way } from '@/keys';

/** the ways of his keys through a drawing: to the part beside, into what is picked, and out again */
export const walksOf = (given: Given) => {
  const { drawn, file, from, open, pick, selected } = given;
  // what an open level lies over is out of his reach
  const { parts } = drawn;
  const { level, rects, routes } = drawn.near;

  return {
    closeOne: () => {
      const { at } = given;
      const level =
        (at !== undefined &&
          [ ...levelsHolding(file, at), at ].findLast((id) => open.has(id))) ||
        // he is in none: the one he opened last
        [ ...open ].at(-1);
      if (level) given.closeLevel(level);
    },
    goIn: () => {
      if (selected === undefined) return;
      // in a closed one nothing is seen yet, but where each stands in it is known
      const isClosed = isLevel(file.get(selected)) && !open.has(selected);
      const within = isClosed
        ? drawnWith(file, new Set([ ...open, selected ]))
        : drawn;
      const rect = within.rects.get(selected);
      const inner =
        rect && partNear(within.parts, within.rects, rect, selected);
      if (!inner) {
        return;
      }
      if (isClosed) given.openLevel(selected);
      pick(inner);
    },
    stepOut: () => {
      // it lies over all else, and goes back into its tile first
      if (selected !== undefined && open.has(selected))
        return given.closeLevel(selected);
      const part = selected === undefined ? undefined : file.get(selected);
      pick(isPlaced(part) ? part.in : undefined);
    },
    walk: (way: Way) => {
      // the next Tab is for what he picks here, and not for the page's head
      given.toDesk();
      // all that is in the open level stands inside its edges, and no way leads there from them
      if (from !== undefined && from !== level && rects.has(from))
        return pick(partBeside(rects, from, way) ?? from);
      // from an arrow to the next arrow, and there is no other way to those by keys
      if (from !== undefined && routes.has(from))
        return pick(arrowBeside(routes, from, way, given.coming) ?? from);
      pick(partNear(parts, rects, given.middleNow(), level) ?? level);
    },
  };
};

interface Given {
  /** where he is: what is picked, or the section he is in */
  at:         string | undefined;
  closeLevel: (id: string) => void;
  coming:     readonly string[] | undefined;
  drawn:      Drawn;
  file:       Parts;
  /** what is shown as picked */
  from:       string | undefined;
  middleNow:  () => Point;
  open:       ReadonlySet<string>;
  openLevel:  (id: string) => void;
  pick:       (id: string | undefined) => void;
  selected:   string | undefined;
  toDesk:     () => void;
}
