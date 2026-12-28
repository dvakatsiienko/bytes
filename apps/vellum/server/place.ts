import { createHash } from 'node:crypto';
import {
  existsSync,
  globSync,
  readFileSync,
  realpathSync,
  statSync,
} from 'node:fs';
import { homedir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';

import { DESIGN_FOLDERS, OLD_ENV, PICTURE_FOLDERS } from '../wire/index.ts';
import { firstThere } from './first-there.ts';
import { isInside } from './inside.ts';

/** where this checkout's vellum lives: its port, its designs, and what its code is */

export const appDir = resolve(import.meta.dirname, '..');

/** the main checkout's `.git` is a folder, a worktree's a file */
export const isWorktree = () => {
  const git = join(appDir, '../../.git');

  return existsSync(git) && statSync(git).isFile();
};

const offset = () => {
  const file = join(appDir, '../../.worktree-offset');

  return existsSync(file) ? Number(readFileSync(file, 'utf8')) || 0 : 0;
};

/** an explicit PORT wins, as in every bytes app */
export const portOf = () => Number(process.env.PORT ?? 5181 + offset());

/** a server told of copies by the name of before must not write the real ones */
export const givenDesigns = () =>
  process.env.VELLUM_DESIGNS ?? process.env[ OLD_ENV ];

/** the last round's screens lie in it; a server on copied designs keeps them beside those, never in the real place */
export const stateDir = () => {
  const given = givenDesigns();

  return given
    ? join(resolve(given), '.vellum')
    : join(homedir(), '.local/state/vellum');
};
export const screenCopiesDir = () => {
  const [ now, other ] = PICTURE_FOLDERS;

  return firstThere([ join(stateDir(), now), join(stateDir(), other) ]);
};

/** undefined in a worktree that was given none: code that is not merged never writes a real round */
export const designsRootOf = () => {
  const given = givenDesigns();
  if (given) return resolve(given);

  if (isWorktree()) return undefined;
  const [ now, other ] = DESIGN_FOLDERS;
  const studio = join(homedir(), 'projects/studio');

  return firstThere([ join(studio, now), join(studio, other) ]);
};

/** the folder of designs, and the one it had or gets beside it: neither the app nor the designer waits for the other to move */
export const designFoldersOf = (root: string) =>
  (DESIGN_FOLDERS as readonly string[]).includes(basename(root))
    ? [
        ...new Set(
          DESIGN_FOLDERS.map((name) => join(dirname(root), name))
            // one may be a link to the other; in a copy of the studio it may lead to the real one, which nobody named
            .filter(
              (folder) =>
                existsSync(folder) &&
                (folder === resolve(root) || isInside(dirname(root), folder)),
            )
            .map((folder) => realpathSync(folder)),
        ),
      ]
    : [ root ];

/** the repos whose drawings it serves and writes; none in a worktree that was given none, for the same reason */
export const reposOf = () => {
  if (process.env.VELLUM_REPOS)
    return process.env.VELLUM_REPOS.split(':').map((repo) => resolve(repo));

  return isWorktree()
    ? []
    : [ join(homedir(), 'frame'), resolve(appDir, '../..') ];
};

/** the edits and the kept drawings; a public repo holds neither */
export const dataDirOf = () => {
  if (process.env.VELLUM_DATA) return resolve(process.env.VELLUM_DATA);

  return isWorktree() ? undefined : join(homedir(), '.local/share/vellum');
};

/** what the server runs, so a cli can tell that it is older than the files on disk */
export const serverCode = () =>
  hashOf([ 'layout/**/*.ts', 'server/**/*.ts', 'wire/**/*.ts' ]);

/** what the page is built from, the kit's source with it */
export const pageCode = () =>
  hashOf([
    'src/**/*.{css,ts,tsx}',
    'layout/**/*.ts',
    'wire/**/*.ts',
    'public/*',
    'index.html',
    'package.json',
    'vite.config.ts',
    '../../packages/kit/src/**/*.{css,ts,tsx}',
  ]);

const hashOf = (globs: readonly string[]) => {
  const hash = createHash('sha1');

  for (const file of globs
    .flatMap((glob) => globSync(glob, { cwd: appDir }))
    .filter((name) => !/\.test\.tsx?$/u.test(name))
    .toSorted())
    hash.update(file).update(readFileSync(join(appDir, file)));

  return hash.digest('hex').slice(0, 8);
};
