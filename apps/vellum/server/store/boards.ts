import { createHash } from 'node:crypto';
import { realpathSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { basename, dirname, join, resolve, sep } from 'node:path';
import { z } from 'zod';

import { InputError, readJson } from './json-file.ts';

/** the boards folder `asks.json` names, and what is read out of a board's text */

/** it may lie in another job, and never outside their folder: all in it is served, and its boards get numbers written in */
export const boardsDirOf = (jobDir: string, asks: { boards: string }) => {
  const dir = resolve(jobDir, asks.boards);
  if (!isInside(dirname(resolve(jobDir)), dir))
    throw new InputError(
      `asks.json: boards «${ asks.boards }» leads out of the jobs folder`,
    );

  return dir;
};

/** where the links in both lead; a path that is not there yet goes by its nearest folder that is */
export const isInside = (outer: string, path: string) =>
  realOf(path).startsWith(`${ realOf(outer) }${ sep }`);

const realOf = (path: string): string => {
  try {
    return realpathSync(path);
  } catch {
    const parent = dirname(path);

    return parent === path ? path : join(realOf(parent), basename(path));
  }
};

const canvasSchema = z.object({
  boards: z.record(
    z.string(),
    z.object({
      h:     z.number(),
      title: z.string().optional(),
      w:     z.number(),
      x:     z.number(),
      y:     z.number(),
    }),
  ),
  title: z.string().optional(),
});

/** which boards there are and where each stands on the canvas */
export const readCanvas = async (boardsDir: string) =>
  canvasSchema.parse(await readJson(join(boardsDir, 'canvas.json'), undefined));

/** a board's text */
export const readBoard = async (path: string) =>
  (await askAgain(() =>
    readFile(path, 'utf8').catch((error: NodeJS.ErrnoException) => {
      if (error.code === 'ENOENT') return undefined;
      throw error;
    }),
  )) ?? readFile(path, 'utf8');

/** while its numbers go in a board has no file for an instant: that is no board that is gone, so it is looked for again */
export const askAgain = async <T>(look: () => Promise<T | undefined>) => {
  for (let tries = 0; tries < 3; tries += 1) {
    const found = await look();
    if (found !== undefined) return found;
    await new Promise((resolveIt) => {
      setTimeout(resolveIt, 20);
    });
  }

  return undefined;
};

/** the asks a board holds a pin for */
export const pinsOf = (html: string) =>
  [ ...html.matchAll(pinId) ].map((match) => match.groups?.id ?? '');

/** a short content hash: the same board text is the same revision on every machine */
export const revisionOf = (html: string) =>
  createHash('sha1').update(html).digest('hex').slice(0, 8);

const pinId = /\bid="(?<id>ask-\d+)"/gu;
