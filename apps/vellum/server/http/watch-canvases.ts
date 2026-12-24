import { existsSync } from 'node:fs';
import { join } from 'node:path';

import { canvasNameOf, FOLDER } from '../canvas/index.ts';
import { followFolder } from './follow-folder.ts';

/**
 * Says which canvas changed on disk, by its name, or all of them. git takes the
 * folder away with its last drawing and makes it anew with the next.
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
  const stops = repos.filter(existsSync).map((repo) =>
    followFolder(repo, join(repo, FOLDER), (file) => {
      const name = file === undefined ? undefined : canvasNameOf(file);
      if (file === undefined || name) announce(name);
    }),
  );

  return () => {
    for (const timer of timers.values()) clearTimeout(timer);

    for (const stop of stops) stop();
  };
};
