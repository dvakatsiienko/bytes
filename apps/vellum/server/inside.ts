import { readlinkSync, realpathSync } from 'node:fs';
import {
  basename,
  dirname,
  isAbsolute,
  join,
  relative,
  resolve,
  sep,
} from 'node:path';

import { InputError } from './errors.ts';

/**
 * The one rule for links: whatever is opened, read or written, must lie in its
 * folder once every link on the way is followed. A path goes through here right
 * before each open, so no list of names has to say which files matter.
 */

/** the path of a job's file or of a board it names, once it is sure to lie in the jobs folder: another job's is fine */
export const inJobs = (jobDir: string, path: string) =>
  within(dirname(resolve(jobDir)), path, 'the jobs folder');

/** the path as it was given, or a refusal that names it */
export const within = (outer: string, path: string, name: string) => {
  if (!isInside(outer, path))
    throw new InputError(`${ relative(outer, path) } leads out of ${ name }`);

  return path;
};

export const isInside = (outer: string, path: string) =>
  realOf(path).startsWith(`${ realOf(outer) }${ sep }`);

/** where a path leads, also one with nothing there yet: a write through a dead link makes the file at its end */
const realOf = (path: string): string => {
  try {
    return realpathSync(path);
  } catch (error) {
    // links that lead round in a circle
    if ((error as NodeJS.ErrnoException).code === 'ELOOP') throw error;
    const target = linkAt(path);
    const parent = dirname(path);
    if (target !== undefined)
      // as the system reads it, a `..` counts from where the link before it led
      return realOf(isAbsolute(target) ? target : `${ parent }${ sep }${ target }`);

    return parent === path ? path : join(realOf(parent), basename(path));
  }
};

const linkAt = (path: string) => {
  try {
    return readlinkSync(path);
  } catch {
    return undefined;
  }
};
