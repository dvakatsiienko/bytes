import { mkdirSync, readdirSync, renameSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { basename, dirname, join } from 'node:path';

import { jsonOf } from '../../wire/index.ts';
import type { Canvas } from '../../wire/index.ts';
import { readLog } from '../comments/index.ts';
import { readCanvas } from './canvas-file.ts';

/**
 * A drawing's edits and comments lie by its repo and its name, so a file that git moves or renames leaves them behind. Here:
 * whose they may be, and how they come along.
 */

/** the drawing its file held when it was last read or written here */
export const lastIn = async (dir: string): Promise<Canvas | undefined> => {
  const text = await textAt(join(dir, 'last.canvas.json'));
  const read = text === undefined ? undefined : readCanvas(text);

  return read?.is === 'good' && read.canvas.size > 0 ? read.canvas : undefined;
};

/** the drawing a file holds, if it holds one */
export const drawnIn = async (file: string) => {
  const text = await textAt(file);
  const read = text === undefined ? undefined : readCanvas(text);

  return read?.is === 'good' ? read.canvas : undefined;
};

/** how many parts of the one stand in the other as they were */
export const sharedBy = (one: Canvas, other: Canvas) =>
  [ ...one ].filter(([ id, part ]) => {
    const there = other.get(id);

    return there !== undefined && jsonOf(id, there) === jsonOf(id, part);
  }).length;

export const isSameDrawing = (one: Canvas, other: Canvas) =>
  one.size === other.size && sharedBy(one, other) === one.size;

export const commentsIn = async (dir: string) =>
  (await readLog(join(dir, 'comments.jsonl'))).messages.filter(
    ({ kind }) => kind === 'open',
  ).length;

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

const textAt = (path: string) => readFile(path, 'utf8').catch(() => undefined);
