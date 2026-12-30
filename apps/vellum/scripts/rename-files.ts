import { existsSync } from 'node:fs';

import {
  dataDirOf,
  designFoldersOf,
  designsRootOf,
  reposOf,
  stateDir,
} from '../server/place.ts';
import { renameFiles } from '../server/rename-files.ts';

const usage = `files:rename [--back] — the drawings, their edits and their pictures under the names they have since the rename

  <name>.canvas.json is <name>.blueprint.json then, with its comments and its kept drawings, and a design's asks.json is
  decisions.json, its key «asks» too and nothing else in it. all is copied into the
  data folder first, and it says what it moved and how many files hold the same. stop vellum's server before it.
  run again it goes on where it was, or says that nothing is left to move.
  --back puts the drawings under the old names, with what was written since, for the build before them; a
  decisions.json stays as it is.`;

const args = process.argv.slice(2);
if (args.some((arg) => arg !== '--back')) {
  console.log(usage);
  process.exit(args.includes('--help') ? 0 : 2);
}
const data = dataDirOf();
const designs = designsRootOf();
if (data === undefined || designs === undefined) {
  console.error(
    'files:rename: a worktree never moves the real files: set VELLUM_DATA, VELLUM_REPOS and VELLUM_DESIGNS to copies',
  );
  process.exit(2);
}
try {
  const { copy, files, kept, left, moved, turned } = await renameFiles(
    {
      data,
      designs: designFoldersOf(designs),
      repos:   reposOf().filter(existsSync),
      state:   stateDir(),
    },
    args.includes('--back'),
  );
  console.log(
    copy === undefined
      ? 'files:rename: nothing is left to move'
      : [
          `files:rename: ${ moved } moved${ turned > 0 ? `, ${ turned } with their fields under the old names` : '' }; ${ files } files hold the same before and after`,
          `as they were: ${ copy }`,
        ].join('\n'),
  );
  if (kept.length > 0) console.log(`left as they are:\n${ kept.join('\n') }`);
  if (left.length > 0) {
    console.error(`left where they were:\n${ left.join('\n') }`);
    process.exitCode = 1;
  }
} catch (error) {
  console.error(`files:rename: ${ (error as Error).message }`);
  process.exitCode = 2;
}
