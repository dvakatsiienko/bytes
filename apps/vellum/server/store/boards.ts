import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';

/** the boards folder `asks.json` names, and what is read out of a board's text */

export const boardsDirOf = (jobDir: string, asks: { boards: string }) =>
  resolve(jobDir, asks.boards);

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
