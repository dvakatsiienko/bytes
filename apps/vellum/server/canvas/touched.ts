import { fieldsIn, isSameIn } from '../../layout/index.ts';
import type { Change } from '../../layout/index.ts';
import type { CanvasPart } from '../../wire/index.ts';
import type { Edit, EditLog, Edits, Past } from './edit-log.ts';

/**
 * Who had which field of a part last, by the log. What a layout moved to make room stays the work of whoever put it
 * there, and what an undo brings back is again the work of whoever wrote it.
 */
export const touchedIn = ({
  edits,
  past,
}: Pick<EditLog, 'edits' | 'past'>): Touched => {
  const known = new Map<string, Known>();
  const byPlace = [ ...edits.values(), ...past ].toSorted(
    (one, other) => one.seq - other.seq,
  );

  for (const said of byPlace)
    if ('parts' in said) noteHand(known, said, edits);
    else if (said.is === 'done')
      noteEdit(known, said, edits.get(said.undoes ?? '')?.seq);

  return known;
};

const noteHand = (
  known: Map<string, Known>,
  { parts, seq: at }: Past,
  edits: Edits,
) => {
  for (const { back, fields, id, isNew, mark } of parts) {
    // a death can leave the same line twice
    if (known.get(id)?.stands === mark) continue;
    const isMade = isNew === true && !known.has(id);
    const one: Known = known.get(id) ?? {
      fields: new Map(),
      made:   isMade ? at : DRAWN,
      steps:  [],
    };
    known.set(id, one);
    one.stands = mark;

    for (const field of fields) {
      const edit = edits.get(back?.[ field ] ?? '');
      const again =
        edit &&
        one.fields.get(field)?.findLast(({ same }) => same.at(-1) === edit.seq);
      touch(
        one,
        field,
        again ?? { at, by: undefined, isHand: true, isMade, same: [] },
      );
    }
  }
};

/** `taken`: the place of the edit that this one takes back */
const noteEdit = (
  known: Map<string, Known>,
  edit: Edit,
  taken: number | undefined,
) => {
  const at = edit.seq;

  for (const change of edit.changes) {
    const { after, before, id } = change;
    const isMade = !before && !known.has(id);
    const one: Known = known.get(id) ?? {
      fields: new Map(),
      made:   before ? DRAWN : at,
      steps:  [],
    };
    known.set(id, one);
    one.stands = undefined;
    if (before) {
      one.steps.push({ by: undefined, isHand: true, state: before });

      // a line tells which fields a hand changed, and the next edit what they were then
      for (const touches of one.fields.values()) {
        const last = touches.at(-1);
        if (last && !last.state) last.state = before;
      }
    }
    one.steps.push({ by: edit.asked.by, isHand: false, state: after });
    if (!after) continue;

    for (const field of fieldsIn(before, after)) {
      if (before && isSameIn(field, before, after)) continue;
      const all = one.fields.get(field) ?? [];
      const last = all.at(-1);
      const own: Touch = {
        at,
        by:    edit.asked.by,
        edit:  edit.asked.id,
        isMade,
        same:  [ at ],
        state: after,
      };
      const place = all.findIndex(({ same }) => same.at(-1) === taken);
      // a part that is back after a delete is the work of whoever it was before
      const was = taken === undefined || place === -1 ? last : all[ place - 1 ];
      if (taken !== undefined)
        touch(one, field, {
          ...(was ?? NOBODYS),
          edit:  edit.asked.id,
          same:  [ ...(was?.same ?? []), at ],
          state: after,
        });
      else
        touch(
          one,
          field,
          isPushed(edit, change, field)
            ? {
                ...(was ?? NOBODYS),
                edit:     edit.asked.id,
                pushedBy: own,
                same:     [ at ],
                state:    after,
              }
            : own,
        );
    }
  }
};
const touch = ({ fields }: Known, field: string, last: Touch) =>
  fields.set(field, [ ...(fields.get(field) ?? []), last ]);

/** the part as the last edit that knew it left it, or took it away */
export const standsIn = ({ steps }: Pick<Known, 'steps'>) =>
  steps.findLast(({ state }) => state !== undefined)?.state;

/** a layout did it, and no writer said it */
const isPushed = ({ asked }: Edit, { before, id }: Change, field: string) =>
  before !== undefined &&
  PLACED.has(field) &&
  (asked.does === 'tidy' ||
    asked.does === 'dig' ||
    (asked.does === 'change' && asked.part !== id));
export const PLACED: ReadonlySet<string> = new Set([ 'at', 'in', 'pin', 'size' ]);

/** a parts file drew it so, before the first line */
const DRAWN = -1;
const NOBODYS = { at: DRAWN, by: undefined, isMade: true, same: [] };

export interface Touch {
  /** the place in the log of the line that said it */
  at:        number;
  by:        string | undefined;
  /** the edit after which it stood like this, and how the part stood then; none after a hand */
  edit?:     string;
  /** git or a hand did it, past vellum */
  isHand?:   boolean;
  /** the part came with it, and nobody changed it since */
  isMade:    boolean;
  /** a layout moved it since */
  pushedBy?: Touch;
  /** every edit after which it stood like this, the last one last */
  same:      readonly number[];
  state?:    CanvasPart;
}

export interface Known {
  fields:  Map<string, readonly Touch[]>;
  /** where in the log it was made, -1 when a parts file drew it */
  made:    number;
  /** how it stood, one after another, and who made it stand so; no state once it was gone */
  /** the mark of the part as a hand left it, until the next edit of it */
  stands?: string | undefined;
  steps:   Step[];
}

interface Step {
  by:     string | undefined;
  isHand: boolean;
  state:  CanvasPart | undefined;
}
export type Touched = ReadonlyMap<string, Known>;
