import { randomUUID } from 'node:crypto';
import {
  existsSync,
  linkSync,
  readdirSync,
  readFileSync,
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
 * times at most; undefined when it gave up, with their file in place. A save that
 * takes seconds is put back too, after the return, and `onSlowSave` hears of it.
 */
export const swapFile = async (
  path: string,
  change: (text: string) => string,
  onSlowSave: () => void = () => {},
): Promise<string | undefined> => {
  const file = realpathSync(path);

  for (let tries = 0; tries < TRIES; tries += 1) {
    const bytes = await readFile(file);
    const text = bytes.toString('utf8');
    // written back it would not be the same file
    if (!Buffer.from(text).equals(bytes))
      throw new Error('it is not utf-8 text');
    const next = change(text);
    if (next === text || text.trim() === '') {
      // a program that opened it to write empties it first, and fills it in parts
      await later(LATE_MS);
      if (text !== '' && bytes.equals(await readFile(file))) return text;
    } else if (await swapOnce(file, bytes, next, onSlowSave)) return next;
  }

  return undefined;
};

/**
 * A swap cut off half way, by a kill or a power cut, left the file under its
 * other name: it goes back, and is named. With a file in its place the left one
 * goes too, unless it holds something else than that file did.
 */
export const putBackLeft = (
  dir: string,
  isSame: (left: string, there: string) => boolean,
): string[] =>
  readdirSync(dir).flatMap((left) => {
    const { name, what } = LEFT.exec(left)?.groups ?? {};
    if (!name) return [];
    const path = join(dir, left);
    const file = join(dir, name);
    if (what === 'new') unlinkSync(path);
    else if (!existsSync(file)) {
      renameSync(path, file);

      return [ name ];
    } else if (
      // a younger one is still watched for a slow save, below
      Date.now() - statSync(path).ctimeMs > SLOW_MS * 2 &&
      isSame(readFileSync(path, 'utf8'), readFileSync(file, 'utf8'))
    )
      unlinkSync(path);

    return [];
  });
const LEFT = /^\.(?<name>.+)\.[\da-f-]{36}\.(?<what>before|new)$/u;

const swapOnce = async (
  file: string,
  seen: Buffer,
  next: string,
  onSlowSave: () => void,
) => {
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
  await later(LATE_MS);
  if (!seen.equals(readFileSync(aside))) {
    giveBack(aside, file, next);

    return false;
  }
  if (!Buffer.from(next).equals(readFileSync(file))) {
    unlinkSync(aside);

    return false;
  }
  // nobody waits for this: a save that takes seconds still goes into the old file, and is not lost
  setTimeout(() => {
    if (!existsSync(aside)) return;
    if (seen.equals(readFileSync(aside))) unlinkSync(aside);
    else {
      giveBack(aside, file, next);
      onSlowSave();
    }
  }, SLOW_MS).unref();

  return true;
};

/** a save went into the old file: it goes back, unless a newer one stands there already */
const giveBack = (aside: string, file: string, ours: string) => {
  if (existsSync(file) && !Buffer.from(ours).equals(readFileSync(file)))
    unlinkSync(aside);
  else renameSync(aside, file);
};

const later = (ms: number) =>
  new Promise((resolve) => {
    setTimeout(resolve, ms);
  });

const TRIES = 3;
/** a program that had the file open still writes into it for a moment */
const LATE_MS = 150;
/** and a slow one for longer */
const SLOW_MS = 5000;
