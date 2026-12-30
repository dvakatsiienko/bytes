import { watch } from 'node:fs';
import { dirname, resolve, sep } from 'node:path';

import {
  isDecisionsFile,
  readDecisions,
  repliesDir,
  screensDirOf,
} from '../store/index.ts';
import { followFolder } from './follow-folder.ts';

/**
 * Says when a design changed on disk: its folder and its screens folder, a burst of
 * writes (a rename, a regenerated take) once.
 */
export const watchDesign = (designDir: string, onChange: () => void) => {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let isOver = false;
  const announce = () => {
    clearTimeout(timer);
    timer = setTimeout(onChange, 80);
  };
  // the decisions' file names the screens folder, so a new round can move it: re-read on every change of it
  let screens: { dir: string; stop: () => void } | undefined;
  const followScreens = async () => {
    const dir = await readDecisions(designDir)
      .then((decisions) => screensDirOf(designDir, decisions))
      .catch(() => undefined);
    if (isOver || dir === screens?.dir) return;
    screens?.stop();
    // it may lie beside the design, never outside the designs
    screens =
      dir === undefined || dir === resolve(designDir)
        ? undefined
        : { dir, stop: followFolder(dirname(designDir), dir, announce) };
  };
  const design = watch(designDir, { recursive: true }, (_event, file) => {
    // the takes live deeper in the same folder; only the design's own files and the log speak here
    if (file?.includes(sep) && !file.startsWith(`${ repliesDir }${ sep }`)) return;
    announce();
    if (isDecisionsFile(file)) followScreens();
  });
  followScreens();

  return () => {
    isOver = true;
    clearTimeout(timer);
    design.close();
    screens?.stop();
  };
};
