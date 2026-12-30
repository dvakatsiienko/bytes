import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { z } from 'zod';

import { InputError } from '../errors.ts';
import { inDesigns, isInside } from '../inside.ts';
import { readJson } from './json-file.ts';

/** the screens folder `decisions.json` names, and what is read out of a screen's text */

/** it may lie in another design, and never outside their folder: all in it is served, and its screens get numbers written in */
export const screensDirOf = (
  designDir: string,
  decisions: { screens: string },
) => {
  const dir = resolve(designDir, decisions.screens);
  if (!isInside(dirname(resolve(designDir)), dir))
    throw new InputError(
      `screens «${ decisions.screens }» leads out of the designs folder`,
    );

  return dir;
};

/** a screen's name, wherever one is written down: with no path in it, it can lead to no other folder */
export const screenFile = z
  .string()
  .refine(
    (file) => !file.includes('/'),
    'a screen lies in the screens folder itself',
  );

const canvasSchema = z.object({
  boards: z.record(
    screenFile,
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

/** which screens there are and where each stands on the canvas */
export const readCanvas = async (designDir: string, screensDir: string) =>
  canvasSchema.parse(
    await readJson(
      inDesigns(designDir, join(screensDir, 'canvas.json')),
      undefined,
    ),
  );

/** a screen's text */
export const readScreen = async (designDir: string, path: string) =>
  (await askAgain(() =>
    readFile(inDesigns(designDir, path), 'utf8').catch(
      (error: NodeJS.ErrnoException) => {
        if (error.code === 'ENOENT') return undefined;
        throw error;
      },
    ),
  )) ?? readFile(inDesigns(designDir, path), 'utf8');

/** while its numbers go in a screen has no file for an instant: that is no screen that is gone, so it is looked for again */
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

/** the decisions a screen holds a pin for */
export const pinsOf = (html: string) =>
  [ ...html.matchAll(pinId) ].map((match) => match.groups?.id ?? '');

/** a short content hash: the same screen text is the same revision on every machine */
export const revisionOf = (html: string) =>
  createHash('sha1').update(html).digest('hex').slice(0, 8);

const pinId = /\bid="(?<id>(?:ask|decision)-\d+)"/gu;
