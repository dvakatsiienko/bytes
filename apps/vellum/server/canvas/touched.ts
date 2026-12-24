import { fieldOf, fieldsIn, isSameIn } from '../../layout/index.ts';
import type { Change } from '../../layout/index.ts';
import type { CanvasPart } from '../../wire/index.ts';
import type { Edit, Edits } from './edit-log.ts';

/**
 * Who had which field of a part last, by the log. What a layout moved to make room stays the work of whoever put it
 * there, and what an undo brings back is again the work of whoever wrote it.
 */
export const touchedIn = (edits: Edits): Touched => {
  const known = new Map<string, Known>();
  const places = new Map([ ...edits.keys() ].map((id, at) => [ id, at ]));

  for (const [ at, edit ] of [ ...edits.values() ].entries()) {
    if (edit.is !== 'done') continue;
    const taken =
      edit.undoes === undefined ? undefined : places.get(edit.undoes);

    for (const change of edit.changes) {
      const { after, before, id } = change;
      const isMade = !before && !known.has(id);
      const one: Known = known.get(id) ?? {
        fields: new Map(),
        // one that a parts file drew was there before the first edit
        made:   before ? -1 : at,
        states: [],
      };
      known.set(id, one);
      one.states.push(
        ...[ before, after ].filter((state) => state !== undefined),
      );
      if (!after) continue;

      for (const field of fieldsIn(before, after)) {
        const value = JSON.stringify(fieldOf(after, field));
        const all = one.fields.get(field) ?? [];
        const last = all.at(-1);
        const isSame = before
          ? isSameIn(field, before, after)
          : last?.value === value;
        if (isSame && !isMade) continue;
        const own: Touch = { at, by: edit.asked.by, isMade, same: [ at ], value };
        const was = taken === undefined ? last : beforeOf(all, taken);
        one.fields.set(field, [
          ...all,
          taken !== undefined
            ? { ...(was ?? NOBODYS), same: [ ...(was?.same ?? []), at ], value }
            : isPushed(edit, change, field)
              ? { ...(was ?? NOBODYS), pushedBy: own, same: [ at ], value }
              : own,
        ]);
      }
    }
  }

  return known;
};

/** the touch that stood before the one of this edit */
const beforeOf = (all: readonly Touch[], taken: number) => {
  const at = all.findIndex(({ same }) => same.at(-1) === taken);

  return at < 1 ? undefined : all[ at - 1 ];
};

/** a layout did it, and no writer said it */
const isPushed = ({ asked }: Edit, { before, id }: Change, field: string) =>
  before !== undefined &&
  PLACED.has(field) &&
  (asked.does === 'tidy' ||
    asked.does === 'dig' ||
    (asked.does === 'change' && asked.part !== id));
export const PLACED: ReadonlySet<string> = new Set([ 'at', 'in', 'pin', 'size' ]);

const NOBODYS = { at: -1, by: undefined, isMade: true, same: [] };

export interface Touch {
  /** the place in the log of the edit that said it */
  at:        number;
  by:        string | undefined;
  /** the part came with it, and nobody changed it since */
  isMade:    boolean;
  /** a layout moved it since */
  pushedBy?: Touch;
  /** every edit after which it stood like this, the last one last */
  same:      readonly number[];
  value:     string | undefined;
}

interface Known {
  fields: Map<string, readonly Touch[]>;
  /** where in the log it was made, -1 when a parts file drew it */
  made:   number;
  states: CanvasPart[];
}
export type Touched = ReadonlyMap<string, Known>;
