import { changedIn, cornerBy, fieldsIn, isSameIn } from '../../layout/index.ts';
import type { Change } from '../../layout/index.ts';
import { isArrow, isLoose, isPlaced, kindOf } from '../../wire/index.ts';
import type { Blueprint, BlueprintPart } from '../../wire/index.ts';
import type { Edit, EditLog, Past } from './edit-log.ts';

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
    if ('parts' in said) noteHand(known, said);
    else if (said.is === 'done')
      noteEdit(known, said, edits.get(said.undoes ?? ''));

  return known;
};

const noteHand = (known: Map<string, Known>, { parts, seq: at }: Past) => {
  for (const { fields, id, isNew } of parts) {
    const isMade = isNew === true;
    const one = known.get(id) ?? {
      fields: new Map(),
      last:   DRAWN,
      made:   isMade ? at : DRAWN,
      steps:  [],
    };
    known.set(id, one);

    for (const field of fields)
      touch(one, field, { at, by: undefined, isHand: true, isMade, same: [] });
  }
};

/** `taken`: the edit that this one takes back */
const noteEdit = (
  known: Map<string, Known>,
  edit: Edit,
  taken: Edit | undefined,
) => {
  const at = edit.seq;

  for (const change of edit.changes) {
    const { after, before, id } = change;
    const isMade = !before && !known.has(id);
    /** the edit it takes back did nothing to this part: it only made room */
    const isAside = taken !== undefined && !isAbout(taken, id);
    const one: Known = known.get(id) ?? {
      fields: new Map(),
      last:   at,
      made:   before ? DRAWN : at,
      steps:  [],
    };
    known.set(id, one);
    one.last = at;
    if (before) one.steps.push({ by: undefined, isHand: true, state: before });
    one.steps.push({ by: edit.asked.by, isHand: false, state: after });
    if (!after) continue;

    // a place is one word: where it is and in what
    for (const field of before ? changedIn(before, after) : fieldsIn(after)) {
      const all = one.fields.get(field) ?? [];
      const last = all.at(-1);
      const own: Touch = {
        at,
        by:    edit.asked.by,
        isMade,
        same:  [ at ],
        state: after,
      };
      const place = all.findIndex(({ same }) => same.at(-1) === taken?.seq);
      // a part that is back after a delete is the work of whoever it was before
      const was = taken === undefined || place === -1 ? last : all[ place - 1 ];
      if (taken !== undefined && !isAside)
        touch(one, field, {
          ...(was ?? NOBODYS),
          same:  [ ...(was?.same ?? []), at ],
          state: after,
        });
      else
        touch(
          one,
          field,
          isAside || isPushed(edit, change, field)
            ? {
                ...(was ?? NOBODYS),
                pushedBy: own,
                same:     [ at ],
                state:    after,
              }
            : own,
        );
    }
  }
};
/** what stands in a section comes along with its corner, and that is no word on it */
const isAbout = ({ changes }: Edit, id: string) => {
  const sized = changes.find(({ isResize }) => isResize);

  return sized ? sized.id === id : changes.some((its) => its.id === id);
};
const touch = ({ fields }: Known, field: string, last: Touch) =>
  fields.set(field, [ ...(fields.get(field) ?? []), last ]);

/** the part as the last edit that knew it left it, or took it away */
export const standsIn = ({ steps }: Pick<Known, 'steps'>) =>
  steps.findLast(({ state }) => state !== undefined)?.state;

/** the pinned parts that stand where this one put them, by hand and nobody since */
export const placedBy = (
  blueprint: Blueprint,
  known: Touched,
  who: string,
): string[] =>
  [ ...blueprint ].flatMap(([ id, part ]) => {
    if (!isPlaced(part) || !part.pin) return [];
    const last = known.get(id)?.fields.get('at')?.at(-1);

    // git can put it elsewhere in a file that no line of the log tells of
    const isThere =
      last?.state !== undefined &&
      [ 'at', 'in' ].every((field) =>
        isSameIn(field, last.state as BlueprintPart, part),
      );

    return last?.by === who && isThere ? [ id ] : [];
  });

/**
 * How far the corner of each section went from what stands still in it, by all its resizes together. Git may bring any drawing
 * back, so it is told by how the section stands: what went before that state counts, and nothing after it.
 */
export const cornersIn = (
  blueprint: Blueprint,
  { edits }: Pick<EditLog, 'edits'>,
): Corners => {
  const far = new Map<string, Pair>();
  const last = new Map<string, Pair>();
  const stateOf = (id: string, part: BlueprintPart) =>
    isPlaced(part) ? JSON.stringify([ id, part.at, part.in, part.size ]) : '';

  for (const { changes } of [ ...edits.values() ]
    .filter(({ is }) => is === 'done')
    .toSorted((one, other) => one.seq - other.seq))
    for (const change of changes) {
      const { after, before, id } = change;
      if (kindOf(id) !== 'section' || !after) continue;
      const [ x, y ] = (before && far.get(stateOf(id, before))) ??
        last.get(id) ?? [ 0, 0 ];
      const [ along, down ] = cornerBy(change) ?? [ 0, 0 ];
      if (before) far.set(stateOf(id, before), [ x, y ]);
      far.set(stateOf(id, after), [ x + along, y + down ]);
      last.set(id, [ x + along, y + down ]);
    }

  return new Map(
    [ ...last ].flatMap(([ id, by ]) => {
      const part = blueprint.get(id);

      return part ? [ [ id, far.get(stateOf(id, part)) ?? by ] as const ] : [];
    }),
  );
};
export type Pair = readonly [number, number];
export type Corners = ReadonlyMap<string, Pair>;

/** a layout did it, and no writer said it */
const isPushed = (
  { asked }: Edit,
  { after, before, id }: Change,
  field: string,
) =>
  before !== undefined &&
  (PLACED.has(field) || isCarried(field, before, after)) &&
  (asked.does === 'tidy' ||
    asked.does === 'dig' ||
    ((asked.does === 'change' || asked.does === 'resize') &&
      asked.part !== id));
/** a loose end goes along with its section, and is a loose end still */
const isCarried = (field: string, ...states: (BlueprintPart | undefined)[]) => {
  // an end and its place on a part are one word
  const end = ([ 'from', 'to' ] as const).find((one) =>
    [ one, `${ one }At` ].includes(field),
  );

  return (
    end !== undefined &&
    states.every((part) => part && isArrow(part) && isLoose(part[ end ]))
  );
};
export const PLACED: ReadonlySet<string> = new Set([ 'at', 'in', 'pin', 'size' ]);

/** a parts file drew it so, before the first line */
const DRAWN = -1;
const NOBODYS = { at: DRAWN, by: undefined, isMade: true, same: [] };

export interface Touch {
  /** the place in the log of the line that said it */
  at:        number;
  by:        string | undefined;
  /** git or a hand did it, past vellum */
  isHand?:   boolean;
  /** the part came with it, and nobody changed it since */
  isMade:    boolean;
  /** a layout moved it since */
  pushedBy?: Touch;
  /** every edit after which it stood like this, the last one last */
  same:      readonly number[];
  /** the part as an edit left it; none in what a line tells of a hand */
  state?:    BlueprintPart;
}

export interface Known {
  fields: Map<string, readonly Touch[]>;
  /** where in the log the last edit of it stands, -1 with none */
  last:   number;
  /** where in the log it was made, -1 when a parts file drew it */
  made:   number;
  /** how it stood, one after another, and who made it stand so; no state once it was gone */
  steps:  Step[];
}

interface Step {
  by:     string | undefined;
  isHand: boolean;
  state:  BlueprintPart | undefined;
}
export type Touched = ReadonlyMap<string, Known>;
