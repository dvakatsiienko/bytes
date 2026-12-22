import { existsSync, watch } from 'node:fs';
import type { FSWatcher } from 'node:fs';
import { relative, sep } from 'node:path';

import { boardsDirOf, readAsks, repliesDir } from '../store/index.ts';

/**
 * Says when a job changed on disk: its folder and its boards folder, a burst of
 * writes (a rename, a regenerated take) once.
 */
export const watchJob = (jobDir: string, onChange: () => void) => {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const announce = () => {
    clearTimeout(timer);
    timer = setTimeout(onChange, 80);
  };
  // the boards folder comes from asks.json, so a new round can move it: re-read on every asks.json change
  let boards: { dir: string; handle: FSWatcher } | undefined;
  const followBoards = async () => {
    const dir = await readAsks(jobDir)
      .then((asks) => boardsDirOf(jobDir, asks))
      .catch(() => undefined);
    if (dir === boards?.dir) return;
    boards?.handle.close();
    boards =
      dir && relative(jobDir, dir) !== '' && existsSync(dir)
        ? { dir, handle: watch(dir, announce) }
        : undefined;
  };
  const job = watch(jobDir, { recursive: true }, (_event, file) => {
    // the takes live deeper in the same folder; only the job's own files and the log speak here
    if (file?.includes(sep) && !file.startsWith(`${ repliesDir }${ sep }`)) return;
    announce();
    if (file === 'asks.json') followBoards();
  });
  followBoards();

  return () => {
    clearTimeout(timer);
    job.close();
    boards?.handle.close();
  };
};
