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
  const { parts, rects, routes } = drawn;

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
        // said anew each time, so a second press keeps it as long as the first
        if (file.has(selected)) given.sayNothingInside(selected);

        return;
      }
      if (isClosed) given.openLevel(selected);
      pick(inner);
    },
    stepOut: () => {
      const part = selected === undefined ? undefined : file.get(selected);
      pick(isPlaced(part) ? part.in : undefined);
    },
    walk: (way: Way) => {
      // the next Tab is for what he picks here, and not for the page's head
      given.toDesk();
      if (from !== undefined && rects.has(from))
        return pick(partBeside(rects, from, way) ?? from);
      // from an arrow to the next arrow, and there is no other way to those by keys
      if (from !== undefined && routes.has(from))
        return pick(arrowBeside(routes, from, way, given.coming) ?? from);
      pick(partNear(parts, rects, given.middleNow()));
    },
  };
};

interface Given {
  /** where he is: what is picked, or the section he is in */
  at:               string | undefined;
  closeLevel:       (id: string) => void;
  coming:           readonly string[] | undefined;
  drawn:            Drawn;
  file:             Parts;
  /** what is shown as picked */
  from:             string | undefined;
  middleNow:        () => Point;
  open:             ReadonlySet<string>;
  openLevel:        (id: string) => void;
  pick:             (id: string | undefined) => void;
  sayNothingInside: (id: string) => void;
  selected:         string | undefined;
  toDesk:           () => void;
}
