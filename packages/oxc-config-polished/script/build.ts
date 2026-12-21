// writes `dist/`, the folder npm gets: plain js with types, and a manifest that points at it.
// the repo runs the TypeScript itself; node refuses to strip types inside `node_modules`, so npm needs js

import { rm } from 'node:fs/promises';
import { join } from 'node:path';
import { $ } from 'bun';

import manifest from '../package.json' with { type: 'json' };

const root = join(import.meta.dir, '..');
const dist = join(root, 'dist');

await rm(dist, { force: true, recursive: true });
await $`tsc --project tsconfig.build.json`.cwd(root);

const {
  devDependencies: _dev,
  files: _files,
  private: _private,
  scripts: _scripts,
  ...shared
} = manifest;

const entry = (name: string) => ({
  types:   `./src/${ name }.d.ts`,
  default: `./src/${ name }.js`,
});

const published = {
  ...shared,
  // no `./`: npm calls that path invalid and drops the command
  bin:     { 'oxc-polish': 'bin/oxc-polish.js' },
  exports: {
    './format':       entry('format'),
    './lint':         entry('lint'),
    './look':         entry('look'),
    './package.json': './package.json',
  },
};

await Bun.write(
  join(dist, 'package.json'),
  `${ JSON.stringify(published, null, 2) }\n`,
);
await $`cp README.md ${ dist }`.cwd(root);
await $`publint --strict ${ dist }`.cwd(root);
