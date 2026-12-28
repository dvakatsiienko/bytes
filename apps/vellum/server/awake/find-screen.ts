import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';

import type { ScreenOnCanvas } from '../../wire/index.ts';
import { isInside, realOf } from '../inside.ts';
import {
  askAgain,
  readAsks,
  readScreenList,
  screensDirOf,
} from '../store/index.ts';

/**
 * Which screen of a design a part of a canvas means, `<job>/<file>`, or why there is
 * none. The words come with a branch, so they name a job and a screen of its
 * list and are never a path. Looking writes nothing: not in the job either.
 */
export const findScreen = async (
  dirOf: JobDir,
  says: string,
): Promise<FoundScreen | { why: string }> => {
  const [ job = '', file = '', ...rest ] = says.split('/');
  if (job === '' || file === '' || rest.length > 0)
    return { why: `${ says } names no screen: it is <job>/<file>` };
  try {
    const jobDir = await dirOf(job);
    if (jobDir === undefined) return { why: `there is no job ${ job } here` };
    const dir = screensDirOf(jobDir, await readAsks(jobDir));
    // the job's own folder holds what he said in it, and a screen can read all of the folder it lies in
    if (dirname(realOf(dir)) === realOf(dirname(jobDir)))
      return { why: `${ job } has no folder of its own for its screens` };
    const { boards: screens } = await readScreenList(jobDir, dir);
    const box = Object.hasOwn(screens, file) ? screens[ file ] : undefined;
    const path = join(dir, file);
    const isThere =
      box && (await askAgain(async () => existsSync(path) || undefined));
    if (!isThere) return { why: `${ job } has no screen ${ file }` };
    if (!isInside(dir, path))
      return { why: `${ file } of ${ job } is a link out of its folder` };

    return { dir, file, h: box.h, job, title: box.title ?? file, w: box.w };
  } catch (error) {
    // what is wrong with a job is that job's to say, and the drawing goes on
    return {
      why: `${ job } can't be read now: ${ error instanceof Error ? error.message : String(error) }`,
    };
  }
};

/** where a job lies, if the server has it */
type JobDir = (job: string) => Promise<string | undefined>;

export type FoundScreen = Omit<
  Extract<ScreenOnCanvas, { file: string }>,
  'pictures'
> & {
  /** the folder it lies in: all its files, and nothing beside them, are its own */
  dir: string;
};
