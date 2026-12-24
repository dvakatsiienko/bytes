import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, renameSync } from 'node:fs';
import { cp, readFile, stat } from 'node:fs/promises';
import { basename, dirname, join } from 'node:path';

import { isArrow, jsonOf } from '../../wire/index.ts';
import type { Canvas, CanvasPart } from '../../wire/index.ts';
import { readLog } from '../comments/index.ts';
import { readCanvas } from './canvas-file.ts';
import { givenBut, readEdits } from './edit-log.ts';
import { createVersions } from './versions.ts';

/**
 * A drawing's edits and comments lie by its repo and its name, so a file that git moves or renames leaves them behind. Here:
 * whose they may be, and how they come along.
 */

/** the drawing its file held when it was last read or written here, one with nothing in it too */
export const lastIn = async (dir: string): Promise<Canvas | undefined> => {
  const text = await textAt(join(dir, LAST));
  const read = text === undefined ? undefined : readCanvas(text);

  return read?.is === 'good' ? read.canvas : undefined;
};

/** the drawing a file holds, if it holds one */
export const drawnIn = async (file: string) => {
  const text = await textAt(file);
  const read = text === undefined ? undefined : readCanvas(text);

  return read?.is === 'good' ? read.canvas : undefined;
};

/** a drawing's text in a few letters */
export const signOfText = (text: string) =>
  createHash('sha1').update(text).digest('hex').slice(0, 12);

/** half of its parts are in the other one, wherever a tidy or a hand has put them since. An arrow with no words tells nothing: each drawing has an a1 from b1 to b2 */
export const isAkin = (one: Canvas, other: Canvas) => {
  const telling = [ ...one ].filter(([ , part ]) => !isArrow(part) || part.text);
  const shared = telling.filter(([ id, part ]) => {
    const there = other.get(id);

    return there !== undefined && meantBy(id, there) === meantBy(id, part);
  });

  return shared.length > 0 && shared.length * 2 >= telling.length;
};

/** which part it is, and what it says; one that says nothing is told by its place */
export const meantBy = (id: string, part: CanvasPart) => {
  if (isArrow(part)) return JSON.stringify([ part.from, part.to, part.text ]);
  if ('board' in part) return part.board;

  return part.text === '' ? jsonOf(id, part) : part.text;
};

export const isSameDrawing = (one: Canvas, other: Canvas) =>
  one.size === other.size &&
  [ ...one ].every(([ id, part ]) => {
    const there = other.get(id);

    return there !== undefined && jsonOf(id, there) === jsonOf(id, part);
  });

/** a drawing was read or edited there; a picture taken late can leave the folder alone */
export const isStore = (dir: string) =>
  [ LAST, EDITS, COMMENTS ].some((name) => existsSync(join(dir, name)));

/** the ones that stand: one he took away again is none */
export const commentsIn = async (dir: string) =>
  [ ...(await readLog(join(dir, COMMENTS))).comments.values() ].filter(
    ({ state }) => state !== 'taken back',
  ).length;

/** the drawing as it was last there, and when that was */
export const lastSeen = async (dir: string) => {
  const path = join(dir, LAST);
  const text = await textAt(path);

  return {
    seenAt: await stat(path).then(
      ({ mtimeMs }) => mtimeMs,
      () => 0,
    ),
    sign: signOfText(text ?? ''),
  };
};

/** all that was said there, a line each, as it lies there */
export const linesIn = async (dir: string) =>
  // one that can't be read now is not one with nothing in it
  await readFile(join(dir, COMMENTS), 'utf8').catch(
    (error: NodeJS.ErrnoException) => {
      if (error.code === 'ENOENT') return '';
      throw error;
    },
  );

/** the highest numbers ever given there */
export const highestIn = async (dir: string) =>
  givenBut(
    (await readEdits(join(dir, EDITS))).edits,
    await createVersions(dir).highest(),
  );

/** the pictures of what was said come along first: words that name one that is not there would be refused */
export const copyPictures = async (from: string, to: string) => {
  const pictures = join(from, 'pictures');
  if (existsSync(pictures))
    await cp(pictures, join(to, 'pictures'), { recursive: true });
};

/** all that was there is kept in the other one; its old name is free again */
export const putAside = (from: string, to: string) => {
  const kept = join(to, 'before-join');
  mkdirSync(kept, { recursive: true });
  renameSync(from, join(kept, `${ Date.now() }`));
};

/** the names there are stores of */
export const storesIn = (dir: string) => {
  try {
    return readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
      entry.isDirectory() ? [ entry.name ] : [],
    );
  } catch {
    return [];
  }
};

/** what lay at `to` is kept inside; nothing else runs between the renames */
export const moveStore = (from: string, to: string, isThere: boolean) => {
  // no name of a drawing begins with a dot
  const aside = join(dirname(to), `.${ basename(to) }.${ Date.now() }`);
  if (isThere) renameSync(to, aside);
  mkdirSync(dirname(to), { recursive: true });
  renameSync(from, to);
  if (!isThere) return;
  mkdirSync(join(to, 'before-join'), { recursive: true });
  renameSync(aside, join(to, 'before-join', `${ Date.now() }`));
};

const LAST = 'last.canvas.json';
const EDITS = 'edits.jsonl';
const COMMENTS = 'comments.jsonl';
const textAt = (path: string) => readFile(path, 'utf8').catch(() => undefined);
