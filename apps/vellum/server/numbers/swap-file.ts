import { createHash, randomUUID } from 'node:crypto';
import {
  chmodSync,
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
 * No file is deleted that a program may still have open: `keep` gets it.
 */
export const swapFile = async (
  path: string,
  change: (text: string) => string,
  keep: Keep,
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
    } else if (await swapOnce(file, bytes, next, keep, onSlowSave)) return next;
  }

  return undefined;
};

/**
 * A swap cut off by a kill or a power cut left the old file under another name.
 * `before`: nothing had taken its place yet, so it goes back. `after`: the new
 * one was in, so the old one goes back only if a slow save went into it later
 * than anything that happened to the file; a file deleted since stays deleted.
 * The ones that went back are named.
 */
export const putBackLeft = (dir: string, keep: Keep): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const { name: left } = entry;
    // a swap leaves files; what a link of that name leads to is not ours
    if (!entry.isFile()) return [];
    const { hash, name, what } = LEFT.exec(left)?.groups ?? {};
    if (!(name && hash)) return [];
    const path = join(dir, left);
    const file = join(dir, name);
    // a younger one is still watched for a slow save, below
    const isWatched = Date.now() - statSync(path).ctimeMs <= SLOW_MS * 2;
    const isBack = existsSync(file)
      ? what !== 'new' &&
        !isWatched &&
        statSync(path).mtimeMs > statSync(file).ctimeMs
      : what === 'before';
    if (isBack) renameSync(path, file);
    // the new one may be the board itself by its second name: taking that away makes the board look younger than the save
    else if (what === 'new') {
      if (!isWatched || statSync(path).nlink === 1) unlinkSync(path);
    } else if (!isWatched) keep(path, name, hash);

    return isBack ? [ name ] : [];
  });
const LEFT =
  /^\.(?<name>.+)\.[\da-f-]{36}\.(?<hash>[\da-f]{8})\.(?<what>after|before|new)$/u;

const swapOnce = async (
  file: string,
  seen: Buffer,
  next: string,
  keep: Keep,
  onSlowSave: () => void,
) => {
  const name = basename(file);
  const left = join(dirname(file), `.${ name }.${ randomUUID() }.${ hashOf(seen) }`);
  const made = `${ left }.new`;
  const before = `${ left }.before`;
  const aside = `${ left }.after`;
  writeFileSync(made, next);
  chmodSync(made, statSync(file).mode);
  if (!seen.equals(readFileSync(file))) {
    unlinkSync(made);

    return false;
  }
  // two calls with nothing between them: for that long the file is not there
  renameSync(file, before);
  try {
    linkSync(made, file);
  } catch (error) {
    // a save landed in between: it stays, and the change starts over from it
    if (!existsSync(file)) {
      renameSync(before, file);
      throw error;
    }
  } finally {
    unlinkSync(made);
  }
  renameSync(before, aside);
  await later(LATE_MS);
  if (!seen.equals(readFileSync(aside))) {
    giveBack({ aside, before, file, ours: Buffer.from(next) }, keep);

    return false;
  }
  if (!Buffer.from(next).equals(readFileSync(file))) {
    keep(aside, name, hashOf(seen));

    return false;
  }
  // nobody waits for this: a save that takes seconds still goes into the old file, and is not lost
  setTimeout(() => {
    try {
      if (!existsSync(aside)) return;
      if (seen.equals(readFileSync(aside))) keep(aside, name, hashOf(seen));
      else {
        giveBack({ aside, before, file, ours: Buffer.from(next) }, keep);
        onSlowSave();
      }
    } catch (error) {
      // nobody catches it here, and the server would end; the file stays where it is and the next start looks at it
      console.warn(
        `vellum: ${ name }'s old file could not be put away: ${ String(error) }`,
      );
    }
  }, SLOW_MS).unref();

  return true;
};

/** a save went into the old file: it goes back, unless a newer one stands there already */
const giveBack = (
  swap: { aside: string; before: string; file: string; ours: Buffer },
  keep: Keep,
) => {
  const { aside, before, file, ours } = swap;
  const name = basename(file);
  if (existsSync(file) && !ours.equals(readFileSync(file)))
    return keep(aside, name, hashOf(readFileSync(aside)));
  // under this name a kill here puts it back
  renameSync(aside, before);
  if (existsSync(file)) keep(file, name, hashOf(ours));
  try {
    linkSync(before, file);
    unlinkSync(before);
  } catch {
    // one more save landed in between, and it is the newest
    keep(before, name, hashOf(readFileSync(before)));
  }
};

/** a short mark of what a file held when it was put away: another one later on means somebody wrote into it */
export const hashOf = (bytes: Buffer) =>
  createHash('sha1').update(bytes).digest('hex').slice(0, 8);

/** takes the file at `path` out of the folder; `hash` is of what it holds as far as anybody knows */
type Keep = (path: string, name: string, hash: string) => void;

const later = (ms: number) =>
  new Promise((resolve) => {
    setTimeout(resolve, ms);
  });

const TRIES = 3;
/** a program that had the file open still writes into it for a moment */
const LATE_MS = 150;
/** and a slow one for longer */
const SLOW_MS = 5000;
