import { randomUUID } from 'node:crypto';
import {
  existsSync,
  linkSync,
  realpathSync,
  renameSync,
  statSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { readFile } from 'node:fs/promises';
import { basename, dirname, join } from 'node:path';

/**
 * Changes a file somebody else may be saving this very moment, and loses none of
 * their saves: `change` gets the text and says the new one. The file is moved
 * aside and the new one put in its place only if that place is still empty, so a
 * save that lands in between stays; the one moved aside is read again a moment
 * later, and a save that went into it is put back. Then it starts over, three
 * times at most; undefined when it gave up, with their file in place.
 */
export const swapFile = async (
  path: string,
  change: (text: string) => string,
): Promise<string | undefined> => {
  const file = realpathSync(path);

  for (let tries = 0; tries < TRIES; tries += 1) {
    const bytes = await readFile(file);
    const text = bytes.toString('utf8');
    // written back it would not be the same file
    if (!Buffer.from(text).equals(bytes))
      throw new Error('it is not utf-8 text');
    const next = change(text);
    if (next === text) return text;
    if (await swapOnce(file, bytes, next)) return next;
  }

  return undefined;
};

const swapOnce = async (file: string, seen: Buffer, next: string) => {
  const beside = (what: string) =>
    join(dirname(file), `.${ basename(file) }.${ randomUUID() }.${ what }`);
  const made = beside('new');
  const aside = beside('before');
  writeFileSync(made, next, { mode: statSync(file).mode });
  // two calls with nothing between them: for that long the file is not there
  renameSync(file, aside);
  try {
    linkSync(made, file);
  } catch (error) {
    // a save landed in between: it stays, and the change starts over from it
    if (!existsSync(file)) {
      renameSync(aside, file);
      throw error;
    }
  } finally {
    unlinkSync(made);
  }
  await new Promise((resolve) => {
    setTimeout(resolve, LATE_MS);
  });
  const isUntouched = seen.equals(await readFile(aside));
  const isOurs = Buffer.from(next).equals(await readFile(file));
  // a save went into the old file: it goes back, unless a newer one stands there already
  if (isOurs && !isUntouched) renameSync(aside, file);
  else unlinkSync(aside);

  return isOurs && isUntouched;
};

const TRIES = 3;
/** a program that had the file open still writes into it for a moment */
const LATE_MS = 150;
