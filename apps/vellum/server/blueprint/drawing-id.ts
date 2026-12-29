import { randomBytes, randomUUID } from 'node:crypto';
import {
  existsSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import { z } from 'zod';

import { blueprintName } from '../../wire/index.ts';

/**
 * Which drawing it is, of all that have, had or get its name. What he typed or pressed carries this id and lands on no other
 * drawing. It is given, moved and dropped here alone:
 *
 * - its first look: it gets one, kept in its store
 * - a new one is made where a branch took one: a new id
 * - it is renamed, and that is undone: the id goes along
 * - it is deleted: its store leaves the name with the id in the note of the delete; one never looked at gets its id then
 * - it is recovered, under its own name or another: it has its id again
 * - git takes its file: the store keeps the id for it
 * - git brings a file where a branch took one: the store's id, whatever its text
 * - git brings a file under a deleted one's name: another drawing, with a store and an id of its own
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
  /** no delete is noted of it any more */
  const stays = () => {
    drop(DELETED);
    drop(DELETED_NAME);
    drop(ON_ITS_WAY);
  };
  /** none while nothing is kept of it */
  const now = () => (existsSync(dirNow()) ? (kept() ?? give()) : undefined);

  return {
    anew,
    deleted,
    /** when he deleted it, by the note's own time */
    deletedAt: () =>
      lstatSync(join(dirNow(), DELETED), { throwIfNoEntry: false })?.mtimeMs,
    /** right before its file goes. What an undo names it by */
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
    /** somebody works on it, and its file still has the text from before: it is no more as it was renamed */
    goesOn: () => {
      // git took it this moment: nobody works on it there
      if (textNow() === undefined) return;
      // of the build before, over a file nobody could read at the start: the next one would take what he does now for the deleted one's
      if (read(ON_ITS_WAY) === undefined) stays();
      now();
      const was = renamed();
      if (was?.text === undefined) return;
      if (was.text === textNow())
        writeNote(dirNow(), RENAMED, JSON.stringify({ undoes: was.undoes }));
      else drop(RENAMED);
    },
    /** another store of this name begins with this id */
    begin: (id: string) => {
      mkdirSync(dirNow(), { recursive: true });
      give(id);
    },
    kept,
    now,
    renamed,
    /** the delete that was undone last: an undo of it that comes late is no fault */
    returned: () => read(RETURNED),
    /** it stands in its repo again, or never went */
    takeBack: () => {
      const his = deleted();
      if (his) {
        give(his.storeId);
        writeNote(dirNow(), RETURNED, his.undoes);
      }
      stays();
    },
    /** its delete stopped before its file went */
    stays,
    /** a delete or a recover is under way. Cut off there, the drawing is live where its file is, whatever a hand made of it since */
    setOut:      () => writeNote(dirNow(), ON_ITS_WAY, ''),
    arrived:     () => drop(ON_ITS_WAY),
    isOnItsWay:  () => read(ON_ITS_WAY) !== undefined,
    /** the name it had, in the folder it has now; none where that folder got a name in another way, from a build that knows no archive */
    deletedName: () => {
      const said = noteIn(deletedNameNote, read(DELETED_NAME));

      return said && dirNow().endsWith(`-${ said.key }`) ? said.name : undefined;
    },
    /** what it is called in the archive, and the end of the folder it goes to; one that comes from there keeps both */
    callDeleted: (name: string) => {
      const before = noteIn(deletedNameNote, read(DELETED_NAME));
      const key = before?.key ?? randomBytes(8).toString('hex');
      writeNote(dirNow(), DELETED_NAME, JSON.stringify({ key, name }));

      return key;
    },
    /** the name it had when a recover under another one was cut off */
    calledBefore: () => noteIn(deletedNameNote, read(DELETED_NAME))?.name,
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
const DELETED_NAME = 'deleted-name';
const ON_ITS_WAY = 'on-its-way';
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
/** beside the note of a delete, whose own time says when that was */
const deletedNameNote = z.object({
  /** the end of its folder's name */
  key:  z.string().regex(/^[0-9a-f]{16}$/u),
  name: blueprintName,
});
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
