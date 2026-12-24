import { watch } from 'node:fs';
import { dirname, resolve, sep } from 'node:path';

import { boardsDirOf, readAsks, repliesDir } from '../store/index.ts';
import { followFolder } from './follow-folder.ts';

/**
 * Says when a job changed on disk: its folder and its boards folder, a burst of
 * writes (a rename, a regenerated take) once.
 */
export const watchJob = (jobDir: string, onChange: () => void) => {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let isOver = false;
  const announce = () => {
    clearTimeout(timer);
    timer = setTimeout(onChange, 80);
  };
  // the boards folder comes from asks.json, so a new round can move it: re-read on every asks.json change
  let boards: { dir: string; stop: () => void } | undefined;
  const followBoards = async () => {
    const dir = await readAsks(jobDir)
      .then((asks) => boardsDirOf(jobDir, asks))
      .catch(() => undefined);
    if (isOver || dir === boards?.dir) return;
    boards?.stop();
    // it may lie beside the job, never outside the jobs
    boards =
      dir === undefined || dir === resolve(jobDir)
        ? undefined
        : { dir, stop: followFolder(dirname(jobDir), dir, announce) };
  };
  const job = watch(jobDir, { recursive: true }, (_event, file) => {
    // the takes live deeper in the same folder; only the job's own files and the log speak here
    if (file?.includes(sep) && !file.startsWith(`${ repliesDir }${ sep }`)) return;
    announce();
    if (file === 'asks.json') followBoards();
  });
  followBoards();

  return () => {
    isOver = true;
    clearTimeout(timer);
    job.close();
    boards?.stop();
  };
};
