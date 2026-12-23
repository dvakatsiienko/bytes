import { existsSync, statSync, watch } from 'node:fs';
import type { FSWatcher } from 'node:fs';
import { join } from 'node:path';

import { canvasNameOf, FOLDER } from '../canvas/index.ts';

/**
 * Says which canvas changed on disk, by its name, or all of them. git takes the
 * folder away with its last drawing and makes it anew with the next, so the
 * repo above it is watched as well.
 */
export const watchCanvases = (
  repos: readonly string[],
  onChange: (name: string | undefined) => void,
) => {
  const timers = new Map<string | undefined, ReturnType<typeof setTimeout>>();
  // a burst is told once, and one that never ends is still told
  const announce = (name?: string) => {
    if (timers.has(name)) return;
    timers.set(
      name,
      setTimeout(() => {
        timers.delete(name);
        onChange(name);
      }, 80),
    );
  };
  const stops = repos.filter(existsSync).map((repo) => {
    const dir = join(repo, FOLDER);
    let folder: { handle: FSWatcher; ino: number } | undefined;
    const follow = () => {
      const ino = statSync(dir, { throwIfNoEntry: false })?.ino;
      if (ino === folder?.ino) return;
      folder?.handle.close();
      const handle = ino === undefined ? undefined : watchFolder();
      folder = handle && ino !== undefined ? { handle, ino } : undefined;
      announce();
    };
    const watchFolder = () => {
      try {
        return watch(dir, (_event, file) => {
          const name = file === null ? undefined : canvasNameOf(file);
          if (file === null || name) announce(name);
        });
      } catch (error) {
        // git took it away since the look; the repo above tells when it is back
        if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;

        return undefined;
      }
    };
    const above = watch(repo, (_event, file) => {
      if (file === null || file === FOLDER) follow();
    });
    follow();

    return () => {
      above.close();
      folder?.handle.close();
    };
  });

  return () => {
    for (const timer of timers.values()) clearTimeout(timer);

    for (const stop of stops) stop();
  };
};
