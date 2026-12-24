import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { basename } from 'node:path';
import { z } from 'zod';

import {
  canvasEdit,
  canvasPart,
  dug,
  KINDS,
  partId,
} from '../../wire/index.ts';
import type { CanvasEdit, Dug } from '../../wire/index.ts';
import { appendLines, parseLines } from '../lines/index.ts';
import type { Canvas } from './canvas-file.ts';
import { highestOf } from './edit.ts';
import type { Change, Highest } from './edit.ts';

/**
 * The edits of one canvas, in the order they were asked for: a line before an
 * edit goes into the file, and one after. Without the second nobody knows
 * whether the first got there, so the file is asked. Lines are only added.
 */

const line = { at: z.string(), id: z.string() };
const lineSchema = z.discriminatedUnion('kind', [
  /** a second one for the same edit: the file had changed, and this is what it makes of the new one */
  z.object({
    ...line,
    asked:   canvasEdit,
    changes: z.array(
      z.object({
        after:  canvasPart.optional(),
        before: canvasPart.optional(),
        id:     partId,
        lost:   z.array(partId).optional(),
      }),
    ),
    /** what a dig made of the names of its file; none in a line from before that was said */
    dug:     dug.optional(),
    /** which drawing of this name it was made on; none in a line from before that was said */
    drawing: z.number().optional(),
    kind:    z.literal('edit'),
    /** the parts that stayed, when it took the last one that told which drawing it is */
    left:    z.array(partId).optional(),
    /** the part it was asked for; none is the whole canvas */
    part:    partId.optional(),
    /** the edit id of what an undo takes back */
    undoes:  z.string().optional(),
  }),
  /** it is in the file; whatever the file becomes later, it is never put there again */
  z.object({ ...line, edit: z.string(), kind: z.literal('done') }),
  z.object({
    ...line,
    edit: z.string(),
    kind: z.literal('dropped'),
    why:  z.string(),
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
  const { broken, messages } = parseLines(
    [{ name: basename(path), text }],
    lineSchema,
  );

  for (const said of messages) {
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
                why:     'the canvas was drawn anew',
              }
            : { ...edit, isOfOld: true },
        );
      continue;
    }
    if (said.kind === 'edit') {
      const {
        asked,
        at,
        changes,
        drawing,
        dug: made,
        left,
        part,
        undoes,
      } = said;
      edits.set(asked.id, {
        asked,
        at,
        changes,
        drawing,
        dug: made,
        left,
        is:  'open',
        part,
        undoes,
      });
      continue;
    }
    const edit = edits.get(said.edit);
    if (!edit) continue;
    edits.set(
      said.edit,
      said.kind === 'done'
        ? { ...edit, is: 'done' }
        : { ...edit, is: 'dropped', why: said.why },
    );
  }

  return { broken, drawnAbove, edits };
};

export const logEdit = (path: string, edit: NewEdit) =>
  append(path, { ...edit, kind: 'edit' });
export const logDrawnAnew = (path: string, above: Highest) =>
  append(path, { above, kind: 'drawn anew' });
export const logDone = (path: string, edit: string) =>
  append(path, { edit, kind: 'done' });
export const logDropped = (path: string, edit: string, why: string) =>
  append(path, { edit, kind: 'dropped', why });

/** the highest numbers ever given or `seen` in the file, but for one edit's own: done again, it may have its first number back */
export const givenBut = (edits: Edits, seen: Highest, id?: string) =>
  highestOf(
    [ ...edits ].flatMap(([ other, { changes }]) =>
      other === id ? [] : changes.map((change) => change.id),
    ),
    seen,
  );

/** the edit an undo means: the one it names, else the last one nobody gave back, or the last before `before` */
export const undoableFor = (
  edits: Edits,
  { edit: named, id }: { edit?: string | undefined; id: string },
  /** which drawing is in the file: git can bring another one of the name back at any time */
  { canvas, drawing }: { canvas: Canvas; drawing: number },
  before?: string,
): { found: Edit } | { refused: string } => {
  const isOfOther = (edit: Edit) => {
    if (edit.isOfOld) return true;
    if ((edit.drawing ?? drawing) === drawing) return false;
    if (!edit.left) return true;
    // what stayed then, and what was put there since, is all there is: it is that drawing still
    const all = [ ...edits.values() ];
    const own = new Set([
      ...edit.left,
      ...all.slice(all.indexOf(edit) + 1).flatMap(({ changes, undoes }) =>
        // one that was only changed, or came back by an undo, may be of any drawing
        changes.flatMap(({ before: was, id: part }) =>
          was || undoes ? [] : [ part ],
        ),
      ),
    ]);

    return ![ ...canvas.keys() ].every((one) => own.has(one));
  };
  const isBack = (edit: string) =>
    [ ...edits.values() ].some(
      ({ asked, is, undoes }) =>
        undoes === edit && is === 'done' && asked.id !== id,
    );
  if (named === undefined) {
    const all = [ ...edits.values() ];
    const end = all.findIndex(({ asked }) => asked.id === before);
    const found = (end < 0 ? all : all.slice(0, end)).findLast(
      (edit) =>
        !isOfOther(edit) &&
        UNDOABLE.has(edit.asked.does) &&
        edit.is === 'done' &&
        // a tidy of a tidy drawing did nothing
        edit.changes.length > 0 &&
        !isBack(edit.asked.id),
    );

    return found
      ? { found }
      : { refused: 'there is no delete, dig, tidy or free to undo' };
  }
  const found = edits.get(named);
  if (!found || found.is !== 'done' || isOfOther(found))
    return { refused: `there is no edit ${ named }` };
  if (!UNDOABLE.has(found.asked.does))
    return {
      refused: `${ named } is no delete, dig, tidy or free: only these can be undone`,
    };

  return isBack(named) ? { refused: `${ named } was undone already` } : { found };
};

const UNDOABLE: ReadonlySet<CanvasEdit[ 'does' ]> = new Set([
  'delete',
  'dig',
  'free',
  'tidy',
]);

const append = (path: string, said: object) =>
  appendLines(path, [
    { at: new Date().toISOString(), id: randomUUID(), ...said },
  ]);

export type Edits = ReadonlyMap<string, Edit>;

export interface EditLog {
  broken:     readonly string[];
  /** for each drawing after the first of this name, the highest numbers there were before it */
  drawnAbove: readonly Highest[];
  edits:      Edits;
}

export interface NewEdit {
  asked:    CanvasEdit;
  changes:  readonly Change[];
  drawing?: number | undefined;
  dug?:     Dug | undefined;
  left?:    readonly string[] | undefined;
  part?:    string | undefined;
  undoes?:  string | undefined;
}

/** `isOfOld`: of the drawing that had this name before */
export type Edit = NewEdit & { at: string; isOfOld?: boolean } & (
    | { is: 'done' }
    | { is: 'dropped'; why: string }
    /** nobody wrote down whether it got into the file */
    | { is: 'open' }
  );
