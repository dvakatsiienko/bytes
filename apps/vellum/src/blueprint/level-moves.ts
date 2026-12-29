import { seenOver } from '../../layout/index.ts';
import type { BlueprintSpot } from '../../wire/index.ts';
import { blueprintPath, isWithin } from '../../wire/index.ts';
import { NONE, sectionAt } from '@/blueprint/hand.ts';
import { keepOpenLevels } from '@/blueprint/open-levels.ts';
import { chainOf, closedOver } from '@/blueprint/place.ts';
import type { Parts, Point } from '@/blueprint/place.ts';
import { sheetAt } from '@/blueprint/sheets.ts';
import type { Drawn, ViewEvent } from '@/blueprint/view.ts';
import { leadOn } from '@/nav';

/** a level opens over the drawing, and closes into its tile again: by its own keys, or by a press beside it */
export const levelMovesOf = (given: Given) => {
  const { drawing, drawn, fade, file, name, open, selected, tell } = given;

  const openLevels = (ids: readonly string[]) => {
    const more = ids.filter((id) => !open.has(id));
    const last = more.at(-1);
    if (last === undefined) return open;
    // another one that is open beside it closes into its tile
    const levels = new Set(chainOf(file, [ ...open, ...more ]));
    tell({ is: 'opens', level: last }, levels);
    fade('opens');
    keepOpenLevels(name, drawing, levels);

    return levels;
  };
  const openLevel = (id: string) => openLevels([ id ]);
  /** the open ones that this spot of the file is not in */
  const beside = (into: string | undefined) =>
    [ ...open ].filter(
      (id) => into === undefined || (into !== id && !isWithin(file, into, id)),
    );
  /** he has a comment open in it, or writes one */
  const isHeld = (id: string) => {
    const left = new Set([ ...open ].filter((one) => one !== id));
    const then = seenOver(file, left);

    return given.held.some(
      (spot) => spot && closedOver(file, then, left, spot) !== undefined,
    );
  };
  /** closes these, but none over a comment he has open or writes: which one that is */
  const closeLevels = (ids: readonly string[], level?: string) => {
    const held = ids.filter((id) => isHeld(id));
    const left = new Set(
      [ ...open ].filter((id) => !ids.includes(id) || held.includes(id)),
    );
    const [ first ] = held;
    if (first === undefined) given.onLeave();
    else given.onHeld(first);
    if (left.size === open.size) return open;
    const isWhole = level === undefined || given.isBackAtWhole(left);
    tell({ is: 'closes', level: isWhole ? undefined : level }, left);
    fade('closes');
    // what he picked goes with it, so the level itself is picked; and no link holds it open any more
    const over =
      selected === undefined
        ? undefined
        : closedOver(file, seenOver(file, left), left, { part: selected });
    // the whole has nothing picked in it, and so no card over it
    if (isWhole && selected !== undefined) leadOn(blueprintPath(name));
    else
      leadOn(
        over === undefined ? location.pathname : blueprintPath(name, over),
      );
    keepOpenLevels(name, drawing, left);

    return left;
  };
  /** the closed level under the dimmed sheet there */
  const shutAt = (at: Point | undefined) => {
    const on = at && sectionAt(drawn, NONE, at);

    return on !== undefined && given.isShut(on) && !given.isComing(on)
      ? on
      : undefined;
  };

  return {
    closeLevel: (id: string) => closeLevels([ id ], id),
    closeLevels,
    /** he put a part there himself: a level that would lie over it closes */
    landIn:     (into: string | null) => {
      const over = beside(into ?? undefined);
      if (over.length === 0) return;
      fade('closes');
      keepOpenLevels(
        name,
        drawing,
        [ ...open ].filter((id) => !over.includes(id)),
      );
    },
    openLevel,
    openLevels,
    /** a press on what an open level lies over closes it, and opens the closed one he pressed there; nothing else hears of it */
    pressOutside: (at: Point | undefined) => {
      if (!at) return;
      const other = shutAt(at);
      if (other !== undefined) {
        const held = beside(other).find(isHeld);
        if (held !== undefined) return given.onHeld(held);
        openLevel(other);

        return given.pick(other);
      }
      const over = drawn.sheets
        .slice(sheetAt(drawn, at) + 1)
        .flatMap(({ level }) => level ?? []);
      closeLevels(over, over[ 0 ]);
    },
    shutAt,
  };
};

interface Given {
  drawing:       number;
  drawn:         Drawn;
  fade:          (how: 'closes' | 'opens') => void;
  file:          Parts;
  /** the spots no level closes over */
  held:          readonly (BlueprintSpot | undefined)[];
  /** with these open he is back at the whole he began with */
  isBackAtWhole: (levels: ReadonlySet<string>) => boolean;
  /** its number may be another one's yet */
  isComing:      (id: string) => boolean;
  isShut:        (id: string) => boolean;
  name:          string;
  /** this one stays open over what he reads or writes in it */
  onHeld:        (level: string) => void;
  onLeave:       () => void;
  open:          ReadonlySet<string>;
  pick:          (id: string | undefined) => void;
  selected:      string | undefined;
  tell:          (event: ViewEvent, levels: ReadonlySet<string>) => void;
}
