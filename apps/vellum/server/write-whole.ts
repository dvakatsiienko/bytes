import { renameSync } from 'node:fs';
import { chmod, open, rename, rm, stat, utimes } from 'node:fs/promises';
import { basename, dirname, join } from 'node:path';

/** it is on the disk under a second name before it takes the file's place, so a death leaves the one or the other, whole */
export const writeWhole = async (
  path: string,
  text: string | Uint8Array,
  /** the times it had, for a write that is no change of his: there before the swap, so a death can't lose them */
  times?: { atimeMs: number; mtimeMs: number },
) => {
  const made = await makeBeside(path, text);
  if (times) await utimes(made, times.atimeMs / 1000, times.mtimeMs / 1000);
  await rename(made, path);
};

/** the same, but only while `isStill` says so, before anything is written and again at the end: the last look and the swap have nothing between them; false when `isStill` says no */
export const swapIf = async (
  path: string,
  text: string,
  isStill: () => boolean,
  beforeLook: () => Promise<void> | void,
  /** a name of its own where another server may write the same file */
  beside = besideOf(path),
  /** right before the swap, once it is sure */
  onSwap: () => void = () => {},
) => {
  if (!isStill()) return false;
  const made = await makeBeside(path, text, beside);
  await beforeLook();
  if (!isStill()) {
    await rm(made);

    return false;
  }
  onSwap();
  renameSync(made, path);

  return true;
};

/** one name for a file, so what a death left there is written over by the next */
export const besideOf = (path: string) =>
  join(dirname(path), `.${ basename(path) }.new`);

const makeBeside = async (
  path: string,
  text: string | Uint8Array,
  made = besideOf(path),
) => {
  const mode = await stat(path).then(
    (found) => found.mode,
    () => undefined,
  );
  // what stands there may be a link git brought: it goes, and what it leads to stays
  await rm(made, { force: true });
  const handle = await open(made, 'wx');
  try {
    await handle.writeFile(text);
    await handle.sync();
  } finally {
    await handle.close();
  }
  if (mode !== undefined) await chmod(made, mode);

  return made;
};
