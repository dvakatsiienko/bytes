import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { basename } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { z } from 'zod';

import { highestOf } from '../../layout/index.ts';
import type { Change, Highest } from '../../layout/index.ts';
import {
  blueprintEdit,
  blueprintPart,
  dug,
  KINDS,
  partId,
} from '../../wire/index.ts';
import type {
  Blueprint,
  BlueprintEdit,
  BlueprintPart,
  Dug,
} from '../../wire/index.ts';
import { appendLines, parseLines } from '../lines/index.ts';

/**
 * The edits of one blueprint, in the order they were asked for: a line before an
 * edit goes into the file, and one after. Without the second nobody knows
 * whether the first got there, so the file is asked. Lines are only added.
 */

const line = { at: z.string(), id: z.string() };
const lineSchema = z.discriminatedUnion('kind', [
  /** a second one for the same edit: the file had changed, and this is what it makes of the new one */
  z.object({
    ...line,
    /** what the parts it took away stood in, as that was then; none in a line from before that was said */
    around:  z.record(partId, blueprintPart).optional(),
    asked:   blueprintEdit,
    changes: z.array(
      z.object({
        after:    blueprintPart.optional(),
        before:   blueprintPart.optional(),
        id:       partId,
        isResize: z.literal(true).optional(),
        lost:     z.array(partId).optional(),
      }),
    ),
    /** what a dig made of the names of its file; none in a line from before that was said */
    dug:     dug.optional(),
    /** which drawing of this name it was made on; none in a line from before that was said */
    drawing: z.number().optional(),
    /** a hand's part is in the way of this undo: it is told once more before the next one goes past */
    isInWay: z.literal(true).optional(),
    kind:    z.literal('edit'),
    /** the parts that stayed, when it took the last one that told which drawing it is */
    left:    z.array(partId).optional(),
    /** the part it was asked for; none is the whole blueprint */
    part:    partId.optional(),
    /** an undo that found its edit and could not take it back: nothing of it is in the file */
    refused: z.string().optional(),
    /** the edit id of what an undo takes back */
    undoes:  z.string().optional(),
  }),
  /** it is in the file; whatever the file becomes later, it is never put there again */
  z.object({ ...line, edit: z.string(), kind: z.literal('done') }),
  z.object({
    ...line,
    /** nobody could write the file that moment: sent again it is done */
    again: z.literal(true).optional(),
    edit:  z.string(),
    kind:  z.literal('dropped'),
    why:   z.string(),
  }),
  /** git or a hand changed these, past vellum: seen when the file was read next, after every line before this one */
  z.object({
    ...line,
    kind:  z.literal('past vellum'),
    parts: z.array(
      z.object({
        fields: z.array(z.string()),
        id:     partId,
        isNew:  z.literal(true).optional(),
        /** as it stood before; none in a line from before that was said */
        was:    blueprintPart.optional(),
      }),
    ),
  }),
  /** a new drawing under a name that had one: no edit before is about it, only their numbers, `above` which all of its own are, stay taken */
  z.object({
    ...line,
    above: z.partialRecord(z.enum(Object.values(KINDS)), z.number()),
    kind:  z.literal('drawn anew'),
  }),
]);

/** what is known of every edit, and the lines nobody can read: such an edit, sent again, is a new one */
export const readEdits = async (path: string): Promise<EditLog> => {
  const text = await readFile(path, 'utf8').catch(
    (error: NodeJS.ErrnoException) => {
      if (error.code === 'ENOENT') return '';
      throw error;
    },
  );
  const edits = new Map<string, Edit>();
  const drawnAbove: Highest[] = [];
  const past: Past[] = [];
  const { broken, messages } = parseLines(
    [{ name: basename(path), text }],
    lineSchema,
  );

  for (const [ seq, said ] of messages.entries()) {
    if (said.kind === 'past vellum') {
      past.push({ parts: said.parts, seq });
      continue;
    }
    if (said.kind === 'drawn anew') {
      drawnAbove.push(said.above);

      for (const [ id, edit ] of edits)
        edits.set(
          id,
          edit.is === 'open'
            ? {
                ...edit,
                is:      'dropped',
                isOfOld: true,
                why:     'the blueprint was drawn anew',
              }
            : { ...edit, isOfOld: true },
        );
      continue;
    }
    if (said.kind === 'edit') {
      const {
        around,
        asked,
        at,
        changes,
        drawing,
        dug: made,
        isInWay,
        left,
        part,
        refused,
        undoes,
      } = said;
      // sent again after it could not land, it comes after all that did meanwhile
      if (edits.get(asked.id)?.is === 'dropped') edits.delete(asked.id);
      edits.set(asked.id, {
        around,
        asked,
        at,
        changes,
        drawing,
        dug: made,
        isInWay,
        left,
        part,
        seq,
        undoes,
        ...(refused === undefined
          ? { is: 'open' }
          : { is: 'dropped', why: refused }),
      });
      continue;
    }
    const edit = edits.get(said.edit);
    if (!edit) continue;
    edits.set(
      said.edit,
      said.kind === 'done'
        ? { ...edit, is: 'done' }
        : {
            ...edit,
            canAgain: said.again === true,
            is:       'dropped',
            why:      said.why,
          },
    );
  }

  return { broken, drawnAbove, edits, past };
};

export const logEdit = (path: string, edit: NewEdit) =>
  append(path, { ...edit, kind: 'edit' });
export const logPast = (path: string, parts: Past[ 'parts' ]) =>
  append(path, { kind: 'past vellum', parts });
export const logDrawnAnew = (path: string, above: Highest) =>
  append(path, { above, kind: 'drawn anew' });
export const logDone = (path: string, edit: string) =>
  append(path, { edit, kind: 'done' });
export const logDropped = (path: string, edit: string, why: string) =>
  append(path, { edit, kind: 'dropped', why });
/** nothing of it is in the file, and sent again it is a new one */
export const logNotNow = (path: string, edit: string, why: string) =>
  append(path, { again: true, edit, kind: 'dropped', why });
/** an undo that can't be done, so the next one goes past what it meant: its line says so itself, for a death may cut the second off, which an older build reads */
export const logRefused = (path: string, edit: NewEdit, why: string) =>
  append(
    path,
    { ...edit, kind: 'edit', refused: why },
    { edit: edit.asked.id, kind: 'dropped', why },
  );

/** the highest numbers ever given or `seen` in the file, but for one edit's own: done again, it may have its first number back */
export const givenBut = (edits: Edits, seen: Highest, id?: string) =>
  highestOf(
    [ ...edits ].flatMap(([ other, { changes }]) =>
      other === id ? [] : changes.map((change) => change.id),
    ),
    seen,
  );

/**
 * The edit an undo or a redo means. An undo with no name takes the last one of whoever asks that still stands; one that could not be
 * taken back was told of once and is stepped over, and one with a hand's part in its way was told of twice. A redo takes the last undo back, until its writer makes something new.
 */
export const undoableFor = (
  edits: Edits,
  asked: Extract<BlueprintEdit, { does: 'redo' | 'undo' }>,
  /** which drawing is in the file: git can bring another one of the name back at any time */
  { blueprint, drawing }: { blueprint: Blueprint; drawing: number },
):
  | { found: Edit; wasRefused: boolean }
  | { isEmpty?: true; refused: string } => {
  const all = [ ...edits.values() ].filter((edit) => edit.asked.id !== asked.id);
  const isOfOther = (edit: Edit) => {
    if (edit.isOfOld) return true;
    if ((edit.drawing ?? drawing) === drawing) return false;
    if (!edit.left) return true;
    // what stayed then, and what was put there since, is all there is: it is that drawing still
    const own = new Set([
      ...edit.left,
      ...all.slice(all.indexOf(edit) + 1).flatMap(({ changes, undoes }) =>
        // one that was only changed, or came back by an undo, may be of any drawing
        changes.flatMap(({ before: was, id: part }) =>
          was || undoes ? [] : [ part ],
        ),
      ),
    ]);

    return ![ ...blueprint.keys() ].every((one) => own.has(one));
  };
  const takers = takersIn(all);
  const isBack = takenBackIn(all);
  /** it takes something back; one that takes back an undo is work again */
  const isUndo = ({ undoes }: Edit): boolean => {
    const taken = undoes === undefined ? undefined : edits.get(undoes);

    return taken !== undefined && !isUndo(taken);
  };
  // a tidy of a tidy drawing did nothing
  const hasDone = ({ changes, is }: Edit) =>
    is === 'done' &&
    changes.some(
      ({ after, before }) => !(after && before && isSame(before, after)),
    );
  /** where in the log it came to stand as it does: done, or done again by a redo */
  const standsSince = (edit: Edit): number =>
    Math.max(
      all.indexOf(edit),
      ...(takers.get(edit.asked.id) ?? []).map(standsSince),
    );
  const mine = all.filter(({ asked: { by } }) => by === asked.by);
  /** the steps back that meant it and were refused since it stands */
  const refusals = (edit: Edit) =>
    mine.filter(
      (one) =>
        one.is === 'dropped' &&
        !one.canAgain &&
        one.undoes === edit.asked.id &&
        all.indexOf(one) > standsSince(edit) &&
        !('edit' in one.asked && one.asked.edit !== undefined),
    );
  // the first one with a hand's part in its way is not the last word on it
  const isSteppedOver = (edit: Edit) =>
    refusals(edit).some(({ isInWay }) => !isInWay);
  const foundAs = (found: Edit) => ({
    found,
    wasRefused: refusals(found).length > 0,
  });
  const isNext = (edit: Edit) =>
    hasDone(edit) && !isOfOther(edit) && !isBack(edit) && !isSteppedOver(edit);

  if (asked.does === 'redo') {
    const last = mine.findLastIndex(
      (edit) => edit.undoes === undefined && hasDone(edit),
    );
    const found = mine
      .slice(last + 1)
      .findLast((edit) => isUndo(edit) && isNext(edit));

    return found
      ? foundAs(found)
      : {
          isEmpty: true,
          refused: `there is no undo of ${ yours(asked.by) } to take back`,
        };
  }
  if (asked.edit === undefined) {
    const found = mine.findLast(
      (edit) => edit.undoes === undefined && isNext(edit),
    );

    return found
      ? foundAs(found)
      : {
          isEmpty: true,
          refused: `there is no edit of ${ yours(asked.by) } left to undo`,
        };
  }
  const found = edits.get(asked.edit);
  if (!found || found.is !== 'done' || isOfOther(found))
    return { refused: `there is no edit ${ asked.edit }` };
  if (!hasDone(found)) return { refused: `${ asked.edit } changed nothing` };

  return isBack(found)
    ? { refused: `${ asked.edit } was undone already` }
    : foundAs(found);
};

/** the undos and redos of each edit, by its id */
const takersIn = (all: readonly Edit[]) =>
  Map.groupBy(
    all.filter(
      ({ changes, is, undoes }) =>
        undoes !== undefined && is === 'done' && changes.length > 0,
    ),
    ({ undoes }) => undoes,
  );
/** whether an edit is taken back: an undo that was taken back itself takes nothing back */
export const takenBackIn = (all: readonly Edit[]) => {
  const takers = takersIn(all);
  const isBack = (edit: Edit): boolean =>
    takers.get(edit.asked.id)?.some((taker) => !isBack(taker)) ?? false;

  return isBack;
};

/** an agent that gave no name to its edits says one now, and finds none */
const yours = (by: string | undefined) => by ?? 'an agent with no name';
const isSame = (one: BlueprintPart, other: BlueprintPart) =>
  isDeepStrictEqual(one, other);

const append = (path: string, ...said: object[]) =>
  appendLines(
    path,
    said.map((one) => ({
      at: new Date().toISOString(),
      id: randomUUID(),
      ...one,
    })),
  );

export type Edits = ReadonlyMap<string, Edit>;

export interface EditLog {
  broken:     readonly string[];
  /** for each drawing after the first of this name, the highest numbers there were before it */
  drawnAbove: readonly Highest[];
  edits:      Edits;
  past:       readonly Past[];
}

/** what git or a hand did to some parts, at this place among the lines */
export interface Past {
  parts: readonly {
    fields: readonly string[];
    id:     string;
    isNew?: true | undefined;
    was?:   BlueprintPart | undefined;
  }[];
  seq: number;
}

export interface NewEdit {
  around?:  Readonly<Record<string, BlueprintPart>> | undefined;
  asked:    BlueprintEdit;
  changes:  readonly Change[];
  drawing?: number | undefined;
  dug?:     Dug | undefined;
  isInWay?: true | undefined;
  left?:    readonly string[] | undefined;
  part?:    string | undefined;
  undoes?:  string | undefined;
}

/** `isOfOld`: of the drawing that had this name before */
export type Edit = NewEdit & {
  at:       string;
  isOfOld?: boolean;
  /** its place among the lines */
  seq:      number;
} & (
    | { is: 'done' }
    /** `canAgain`: only that moment was wrong */
    | { canAgain?: boolean; is: 'dropped'; why: string }
    /** nobody wrote down whether it got into the file */
    | { is: 'open' }
  );
