import { changedIn, cornerBy, fieldsIn, isSameIn } from '../../layout/index.ts';
import type { Change } from '../../layout/index.ts';
import { isPlaced, kindOf } from '../../wire/index.ts';
import type { Canvas, CanvasPart } from '../../wire/index.ts';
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
      made:   before ? DRAWN : at,
      steps:  [],
    };
    known.set(id, one);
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
  canvas: Canvas,
  known: Touched,
  who: string,
): string[] =>
  [ ...canvas ].flatMap(([ id, part ]) => {
    if (!isPlaced(part) || !part.pin) return [];
    const last = known.get(id)?.fields.get('at')?.at(-1);

    // git can put it elsewhere in a file that no line of the log tells of
    const isThere =
      last?.state !== undefined &&
      [ 'at', 'in' ].every((field) =>
        isSameIn(field, last.state as CanvasPart, part),
      );

    return last?.by === who && isThere ? [ id ] : [];
  });

/** the parts that came after this line of the log, or stand otherwise than they did then: one that was put back is as it was */
export const placedSince = (
  { edits, past }: Pick<EditLog, 'edits' | 'past'>,
  seq: number,
): ReadonlySet<string> => {
  /** how each part stood then, and stands now */
  const parts = new Map<string, Record<'is' | 'was', CanvasPart | undefined>>();

  for (const { changes, seq: at } of [ ...edits.values() ]
    .filter((edit) => edit.is === 'done')
    .toSorted((one, other) => one.seq - other.seq))
    for (const { after, before, id } of changes)
      parts.set(id, {
        is:  after,
        was: at <= seq ? after : (parts.get(id) ?? { was: before }).was,
      });

  return new Set([
    // what a hand or git did to a part is not told, only that it did
    ...past.flatMap(({ parts: byHand, seq: at }) =>
      at > seq ? byHand.map(({ id }) => id) : [],
    ),
    ...[ ...parts ].flatMap(([ id, { is, was }]) =>
      is && (!was || changedIn(was, is).some((field) => PLACED.has(field)))
        ? [ id ]
        : [],
    ),
  ]);
};

/** the parts that somebody else gave their place by hand after this line of the log, on the very spot where they stood too; one he took back or freed himself is none, nor one that git put back */
export const placedByHand = (
  canvas: Canvas,
  { edits, past }: Pick<EditLog, 'edits' | 'past'>,
  seq: number,
  who: string | undefined,
): ReadonlySet<string> => {
  const undone = new Set<string>();
  const done = [ ...edits.values() ]
    .filter(({ is }) => is === 'done')
    .toSorted((one, other) => other.seq - one.seq);
  /** it has the place again that the last edit before that line of the log gave it */
  const isBack = (id: string, at: number) => {
    const was = done
      .filter((edit) => edit.seq < at)
      .flatMap(({ changes }) => changes)
      .find((change) => change.id === id)?.after;
    const now = canvas.get(id);

    return (
      was !== undefined &&
      now !== undefined &&
      [ ...PLACED ].every((field) => isSameIn(field, was, now))
    );
  };
  const placed = past.flatMap(({ parts, seq: at }) =>
    at > seq
      ? parts.flatMap(({ fields, id, isNew }) =>
          (isNew || fields.some((field) => PLACED.has(field))) &&
          !isBack(id, at)
            ? [ id ]
            : [],
        )
      : [],
  );
  /** what it did: a redo does again what was taken back */
  const workOf = (edit: Edit): Edit | undefined => {
    if (edit.undoes === undefined) return edit;
    const taken = edits.get(edit.undoes);
    const again =
      taken?.undoes === undefined ? undefined : edits.get(taken.undoes);

    return again && workOf(again);
  };

  for (const edit of done.filter((one) => one.seq > seq)) {
    if (undone.has(edit.asked.id)) continue;
    if (edit.undoes !== undefined) undone.add(edit.undoes);
    const { asked, part } = workOf(edit) ?? {};
    const isByHand =
      asked?.does === 'resize' ||
      (asked?.does === 'move' && asked.at !== undefined) ||
      (asked?.does === 'add' && 'at' in asked.part);
    const now = part === undefined ? undefined : canvas.get(part);
    if (
      isByHand &&
      edit.asked.by !== who &&
      part !== undefined &&
      isPlaced(now) &&
      now.pin
    )
      placed.push(part);
  }

  return new Set(placed);
};

/**
 * How far the corner of each section went from what stands still in it, by all its resizes together. Git may bring any drawing
 * back, so it is told by how the section stands: what went before that state counts, and nothing after it.
 */
export const cornersIn = (
  canvas: Canvas,
  { edits }: Pick<EditLog, 'edits'>,
): Corners => {
  const far = new Map<string, Pair>();
  const last = new Map<string, Pair>();
  const stateOf = (id: string, part: CanvasPart) =>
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
      const part = canvas.get(id);

      return part ? [ [ id, far.get(stateOf(id, part)) ?? by ] as const ] : [];
    }),
  );
};
export type Pair = readonly [number, number];
export type Corners = ReadonlyMap<string, Pair>;

/** a layout did it, and no writer said it */
const isPushed = ({ asked }: Edit, { before, id }: Change, field: string) =>
  before !== undefined &&
  PLACED.has(field) &&
  (asked.does === 'tidy' ||
    asked.does === 'dig' ||
    ((asked.does === 'change' || asked.does === 'resize') &&
      asked.part !== id));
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
  state?:    CanvasPart;
}

export interface Known {
  fields: Map<string, readonly Touch[]>;
  /** where in the log it was made, -1 when a parts file drew it */
  made:   number;
  /** how it stood, one after another, and who made it stand so; no state once it was gone */
  steps:  Step[];
}

interface Step {
  by:     string | undefined;
  isHand: boolean;
  state:  CanvasPart | undefined;
}
export type Touched = ReadonlyMap<string, Known>;
