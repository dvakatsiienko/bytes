import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';

import type { BoardOnCanvas } from '../../wire/index.ts';
import { isInside, realOf } from '../inside.ts';
import {
  askAgain,
  boardsDirOf,
  readAsks,
  readBoardList,
} from '../store/index.ts';

/**
 * Which board of a design a part of a canvas means, `<job>/<file>`, or why there is
 * none. The words come with a branch, so they name a job and a board of its
 * list and are never a path. Looking writes nothing: not in the job either.
 */
export const findBoard = async (
  dirOf: JobDir,
  says: string,
): Promise<FoundBoard | { why: string }> => {
  const [ job = '', file = '', ...rest ] = says.split('/');
  if (job === '' || file === '' || rest.length > 0)
    return { why: `${ says } names no board: it is <job>/<file>` };
  try {
    const jobDir = await dirOf(job);
    if (jobDir === undefined) return { why: `there is no job ${ job } here` };
    const dir = boardsDirOf(jobDir, await readAsks(jobDir));
    // the job's own folder holds what he said in it, and a board can read all of the folder it lies in
    if (dirname(realOf(dir)) === realOf(dirname(jobDir)))
      return { why: `${ job } has no folder of its own for its boards` };
    const { boards: screens } = await readBoardList(jobDir, dir);
    const box = Object.hasOwn(screens, file) ? screens[ file ] : undefined;
    const path = join(dir, file);
    const isThere =
      box && (await askAgain(async () => existsSync(path) || undefined));
    if (!isThere) return { why: `${ job } has no board ${ file }` };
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

export type FoundBoard = Omit<
  Extract<BoardOnCanvas, { file: string }>,
  'pictures'
> & {
  /** the folder it lies in: all its files, and nothing beside them, are its own */
  dir: string;
};
