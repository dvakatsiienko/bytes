import { statSync, watch } from 'node:fs';
import type { FSWatcher } from 'node:fs';
import { dirname, resolve } from 'node:path';

/**
 * Tells of each change in a folder that may not be there yet, or be taken away
 * and made anew: every folder between it and `root` is watched too, each held
 * to the one that has its name now.
 */
export const followFolder = (
  root: string,
  dir: string,
  /** the file that changed; none when the folder itself came, went or is another one */
  onChange: (file: string | undefined) => void,
) => {
  const folder = resolve(dir);
  const paths = downTo(resolve(root), folder);
  const held = new Map<string, { handle: FSWatcher; ino: number }>();
  const look = () => {
    let isNew = false;

    for (const path of paths) {
      const ino = statSync(path, { throwIfNoEntry: false })?.ino;
      if (ino === held.get(path)?.ino) continue;
      held.get(path)?.handle.close();
      held.delete(path);
      if (path === folder) onChange(undefined);
      const handle = ino === undefined ? undefined : watched(path);
      if (handle === undefined || ino === undefined) continue;
      held.set(path, { handle, ino });
      isNew = true;
    }
    // what came into a folder before its watch began told nobody
    if (isNew) look();
  };
  const watched = (path: string) => {
    try {
      return watch(path, (_event, file) =>
        path === folder ? onChange(file ?? undefined) : look(),
      );
    } catch (error) {
      // taken away since the look; the folder above tells when it is back
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;

      return undefined;
    }
  };
  look();

  return () => {
    for (const { handle } of held.values()) handle.close();
    held.clear();
  };
};

/** the folders from `root` to `dir`, both with them */
const downTo = (root: string, dir: string): string[] =>
  dir === root || dirname(dir) === dir
    ? [ dir ]
    : [ ...downTo(root, dirname(dir)), dir ];
