import { randomUUID } from 'node:crypto';
import {
  existsSync,
  lstatSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import { z } from 'zod';

/**
 * Which drawing it is, of all that have, had or get its name. What he typed or pressed carries this id and lands on no other
 * drawing. It is given, moved and dropped here alone:
 *
 * - its first look: it gets one, kept in its store
 * - a new one is made where a branch took one: a new id
 * - it is renamed, and that is undone: the id goes along
 * - it is deleted: the id goes into the note of the delete, with its text; one never looked at gets its id then
 * - that is undone, or `give-back last`: it has its id again, whatever stood there meanwhile
 * - git takes its file: the store keeps the id for it
 * - git brings a file where none was deleted: the store's id, whatever its text
 * - git brings a deleted one's own text: the id it had
 * - git brings another text over the note of a delete: an id of its own, which a delete of that one keeps in turn
 */
export const openDrawingId = (
  dirNow: () => string,
  /** what its file holds; none with no file */
  textNow: () => string | undefined,
) => {
  const read = (note: string) => {
    const path = join(dirNow(), note);

    return lstatSync(path, { throwIfNoEntry: false })?.isFile()
      ? readFileSync(path, 'utf8')
      : undefined;
  };
  const drop = (note: string) => rmSync(join(dirNow(), note), { force: true });
  const deleted = () => noteIn(deletedNote, read(DELETED));
  const renamed = () => noteIn(renamedNote, read(RENAMED));
  /** a damaged one is none, or it would refuse his presses for ever */
  const kept = () => storeId.safeParse(read(STORE_ID_FILE)?.trim()).data;
  const give = (id: string = randomUUID()) => {
    // a folder in its place: the drawing opens all the same, with no id
    if (
      existsSync(join(dirNow(), STORE_ID_FILE)) &&
      read(STORE_ID_FILE) === undefined
    )
      return undefined;
    writeNote(dirNow(), STORE_ID_FILE, id);

    return id;
  };
  /** another drawing begins here: no undo of the one before means it */
  const anew = () => {
    if (!existsSync(dirNow())) return undefined;
    drop(RENAMED);
    drop(RETURNED);

    return give();
  };
  /** none while nothing is kept of it */
  const now = () => {
    if (!existsSync(dirNow())) return undefined;
    const own = kept();
    const his = deleted();
    if (!his) return own ?? give();
    const text = textNow();
    if (text === undefined) return his.storeId;
    if (text === his.text) return own === his.storeId ? own : give(his.storeId);

    return own === undefined || own === his.storeId ? anew() : own;
  };

  return {
    anew,
    deleted,
    /** when he deleted it, by the note's own time */
    deletedAt: () =>
      lstatSync(join(dirNow(), DELETED), { throwIfNoEntry: false })?.mtimeMs,
    /** right before its file goes; the note says nothing while a file is there. What an undo names it by */
    goes: (text: string) => {
      const undoes = randomUUID();
      const id = now() ?? randomUUID();
      drop(RETURNED);
      writeNote(
        dirNow(),
        DELETED,
        JSON.stringify({ storeId: id, text, undoes } satisfies Deleted),
      );

      return undoes;
    },
    /** somebody works on it, and its file still has the text from before: it is no more the one he deleted, or as it was renamed */
    goesOn: () => {
      // git took it this moment: nobody works on it there
      if (textNow() === undefined) return;
      now();
      drop(DELETED);
      const was = renamed();
      if (was?.text === undefined) return;
      if (was.text === textNow())
        writeNote(dirNow(), RENAMED, JSON.stringify({ undoes: was.undoes }));
      else drop(RENAMED);
    },
    now,
    renamed,
    /** the delete that was undone last: an undo of it that comes late is no fault */
    returned: () => read(RETURNED),
    /** the one he deleted stands there again */
    takeBack: (his = deleted()) => {
      if (his) {
        give(his.storeId);
        writeNote(dirNow(), RETURNED, his.undoes);
      }
      drop(DELETED);
    },
  };
};

/** in the store under its new name */
export const noteRename = (dir: string, note: Renamed) =>
  writeNote(dir, RENAMED, JSON.stringify(note));

/** whole or not at all */
const writeNote = (dir: string, note: string, text: string) => {
  const path = join(dir, note);
  writeFileSync(`${ path }.new`, text);
  renameSync(`${ path }.new`, path);
};

const STORE_ID_FILE = 'store-id';
const DELETED = 'deleted';
const RETURNED = 'returned';
const RENAMED = 'renamed';

const storeId = z.uuid();
const deletedNote = z.object({
  storeId,
  /** its file, as it was */
  text:   z.string(),
  /** what an undo names the delete by */
  undoes: z.string(),
});
type Deleted = z.infer<typeof deletedNote>;
const renamedNote = z.object({
  /** its file then, until somebody works on it here */
  text:   z.string().optional(),
  undoes: z.string(),
});
type Renamed = z.infer<typeof renamedNote>;

/** none for a damaged one: `last` of the store still has the drawing */
const noteIn = <T>(shape: z.ZodType<T>, text = ''): T | undefined => {
  try {
    return shape.safeParse(JSON.parse(text)).data;
  } catch {
    return undefined;
  }
};
