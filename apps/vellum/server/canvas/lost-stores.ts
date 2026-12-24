import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
} from 'node:fs';
import { readFile } from 'node:fs/promises';
import { basename, dirname, join } from 'node:path';

import { isArrow, jsonOf } from '../../wire/index.ts';
import type { Canvas, CanvasPart } from '../../wire/index.ts';
import { readLog } from '../comments/index.ts';
import { readCanvas } from './canvas-file.ts';

/**
 * A drawing's edits and comments lie by its repo and its name, so a file that git moves or renames leaves them behind. Here:
 * whose they may be, and how they come along.
 */

/** the drawing its file held when it was last read or written here */
export const lastIn = async (dir: string): Promise<Canvas | undefined> => {
  const text = await textAt(join(dir, LAST));
  const read = text === undefined ? undefined : readCanvas(text);

  return read?.is === 'good' && read.canvas.size > 0 ? read.canvas : undefined;
};

/** the drawing a file holds, if it holds one */
export const drawnIn = async (file: string) => {
  const text = await textAt(file);
  const read = text === undefined ? undefined : readCanvas(text);

  return read?.is === 'good' ? read.canvas : undefined;
};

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
const meantBy = (id: string, part: CanvasPart) => {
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
  [ LAST, 'edits.jsonl', COMMENTS ].some((name) => existsSync(join(dir, name)));

export const commentsIn = async (dir: string) =>
  (await readLog(join(dir, COMMENTS))).messages.filter(
    ({ kind }) => kind === 'open',
  ).length;

/** asked right before a move, with nothing run in between: one may have been written while the rest was looked at */
export const hasComments = (dir: string) => {
  const file = join(dir, COMMENTS);

  return (
    existsSync(file) && readFileSync(file, 'utf8').includes('"kind":"open"')
  );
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
const COMMENTS = 'comments.jsonl';
const textAt = (path: string) => readFile(path, 'utf8').catch(() => undefined);
