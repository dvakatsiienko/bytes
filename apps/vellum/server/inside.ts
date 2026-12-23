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
export const realOf = (given: string, steps = 0): string => {
  if (steps > MOST_STEPS)
    throw new InputError(`the links at ${ given } lead round in a circle`);
  // `hop/` asks for what lies behind hop, and hop itself may be the dead link
  const path = given.replace(/(?<=.)\/+$/u, '');
  try {
    // the system's own: a link typed in other casing leads to the same name
    return realpathSync.native(path);
  } catch (error) {
    checkGone(error, path);
    const target = linkAt(path);
    const parent = dirname(path);
    if (target !== undefined)
      // as the system reads it, a `..` counts from where the link before it led
      return realOf(
        isAbsolute(target) ? target : `${ parent }${ sep }${ target }`,
        steps + 1,
      );

    return parent === path ? path : join(realOf(parent, steps), basename(path));
  }
};
/** the system itself gives up after 32 links here, 40 on linux */
const MOST_STEPS = 40;

const linkAt = (path: string) => {
  try {
    return readlinkSync(path);
  } catch (error) {
    // it is there, and no link
    if ((error as NodeJS.ErrnoException).code !== 'EINVAL')
      checkGone(error, path);

    return undefined;
  }
};

/** nothing there is an answer; a circle of links, a path too long to look up or a closed folder is none, so it is refused */
const checkGone = (error: unknown, path: string) => {
  const { code = '' } = error as NodeJS.ErrnoException;
  if (![ 'ENOENT', 'ENOTDIR' ].includes(code))
    throw new InputError(`nobody can tell where ${ path } leads: ${ code }`, {
      cause: error,
    });
};
