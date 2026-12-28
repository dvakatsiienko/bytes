import { randomUUID } from 'node:crypto';
import { readFileSync, realpathSync } from 'node:fs';
import { mkdir, readdir, readFile, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import type { NumberedScreens } from '../../wire/index.ts';
import { inDesigns } from '../inside.ts';
import { besideOf, swapIf } from '../write-whole.ts';
import { copiesOf, inCopies, isScreen } from './copies.ts';
import { numberScreen } from './number-screen.ts';

/**
 * Every screen of a design gets its numbers, and is copied as it stands then: the
 * next round looks there for a number its file has lost. One copy a screen, the
 * last round's. A screen that can't be numbered is named, and stops nothing.
 */
export const numberDesign = async (
  designDir: string,
  screensDir: string,
): Promise<NumberedScreens> => {
  const copies = copiesOf(designDir);
  await mkdir(copies, { recursive: true });
  const names = (await readdir(screensDir)).filter(isScreen);
  const written: string[] = [];
  const failed: NumberedScreens[ 'failed' ] = [];

  await Promise.all(
    names.map(async (name) => {
      try {
        const copy = inCopies(join(copies, name));
        const before = await readFile(copy, 'utf8').catch(() => undefined);
        const { isChanged, text } = await writeNumbers(
          inDesigns(designDir, join(screensDir, name)),
          (now) => numberScreen(now, before),
        );
        if (isChanged) written.push(name);
        if (text !== before) await writeFile(copy, text);
      } catch (error) {
        failed.push({
          screen: name,
          why:    error instanceof Error ? error.message : String(error),
        });
      }
    }),
  );

  // a screen that is gone from the design needs no copy
  for (const name of (await readdir(copies)).filter(isScreen))
    if (!names.includes(name)) await unlink(join(copies, name));

  return { failed, written: written.toSorted() };
};

/** the designer may be saving the screen this very moment: a file that changed since it was read is read anew, never written over */
export const writeNumbers = async (
  path: string,
  change: (text: string) => string,
) => {
  const file = realpathSync(path);
  // two screens may be one file, by a link
  const beside = `${ besideOf(file) }.${ randomUUID() }`;

  for (let tries = 0; tries < TRIES; tries += 1) {
    const bytes = await readFile(file);
    const text = bytes.toString('utf8');
    // written back it would not be the same file
    if (!Buffer.from(text).equals(bytes))
      throw new Error('it is not utf-8 text');
    const isStill = () => {
      try {
        return bytes.equals(readFileSync(file));
      } catch {
        return false;
      }
    };
    const next = change(text);
    if (next === text || text.trim() === '') {
      // a program that opened it to write empties it first, and fills it in parts
      await later(LATE_MS);
      if (text !== '' && isStill()) return { isChanged: false, text };
    } else if (await swapIf(file, next, isStill, () => later(LATE_MS), beside))
      return { isChanged: true, text: next };
  }

  throw new Error('it was being saved just then');
};

const later = (ms: number) =>
  new Promise<void>((resolve) => {
    setTimeout(resolve, ms);
  });

const TRIES = 3;
/** a program that had the file open still writes into it for a moment */
const LATE_MS = 150;
