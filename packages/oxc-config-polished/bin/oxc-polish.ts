#!/usr/bin/env bun
// usage: oxc-polish [--check] <file or dir…>
// the formatter, then the look, twice. --check changes nothing: it polishes a copy and exits 1 naming each file that moved

import {
  cpSync,
  existsSync,
  globSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative, resolve } from 'node:path';
import { parseArgs } from 'node:util';

import { format } from '../src/format.ts';
import { look } from '../src/look.ts';

const CODE = /\.[cm]?[jt]sx?$/;
const SKIPPED = /(^|\/)(node_modules|dist|\.next|\.turbo|_generated)(\/|$)/;

// 📌 oxfmt sorts the classes, bun fixes the look. `bun fmt` 1.5.0 cannot read a stylesheet that imports a font package
// (oven-sh/bun#46214) and may change a string inside `cn(…)` (oven-sh/bun#49043)
const OXFMT = join(
  dirname(Bun.resolveSync('oxfmt/package.json', import.meta.dir)),
  'bin/oxfmt',
);

const { positionals, values } = parseArgs({
  allowPositionals: true,
  options:          { check: { default: false, type: 'boolean' } },
});

if (positionals.length === 0) {
  console.error('usage: oxc-polish [--check] <file or dir…>');
  process.exit(2);
}

const files = positionals
  .flatMap(codeFiles)
  .map((file) => relative(process.cwd(), file));

if (files.length > 0) {
  const scratch = mkdtempSync(join(tmpdir(), 'oxc-polish-'));

  try {
    if (values.check) check(scratch);
    else polish(process.cwd(), scratch);
  } finally {
    rmSync(scratch, { force: true, recursive: true });
  }
}

function codeFiles(path: string) {
  const found = statSync(path).isDirectory()
    ? globSync('**/*', { cwd: path }).map((file) => join(path, file))
    : [ path ];

  return found.filter((file) => CODE.test(file) && !SKIPPED.test(file));
}

function polish(cwd: string, scratch: string) {
  // an app's own config wins: it names the stylesheet its Tailwind classes are sorted by
  const own = resolve('oxfmt.config.ts');
  const formatPath = existsSync(own)
    ? own
    : written(scratch, '.oxfmtrc.json', format);
  // 📌 json on purpose: bun reads a `.js` config as ESLint's, skips every file and exits 0
  const lookPath = written(scratch, '.oxlintrc.json', {
    ...look,
    categories: { correctness: 'off' },
  });

  const formatter = [ OXFMT, '--config', formatPath, ...files ];
  // --no-script: a package script named `lint` would run in its place
  const fixer = [
    'bun',
    'lint',
    '--no-script',
    '--config',
    lookPath,
    '--fix',
    ...files,
  ];

  run(cwd, formatter);
  // the first round leaves lines for the second to space
  run(cwd, fixer, { canFail: true });
  run(cwd, formatter);
  run(cwd, fixer);
}

function written(dir: string, name: string, config: object) {
  const path = join(dir, name);

  writeFileSync(path, JSON.stringify(config));

  return path;
}

function check(scratch: string) {
  const copy = join(scratch, 'copy');

  for (const file of files) cpSync(file, join(copy, file));
  polish(copy, scratch);

  const moved = files.filter(
    (file) =>
      readFileSync(file, 'utf8') !== readFileSync(join(copy, file), 'utf8'),
  );

  for (const file of moved) console.error(`not polished: ${ file }`);
  process.exitCode = moved.length > 0 ? 1 : 0;
}

function run(cwd: string, command: string[], { canFail = false } = {}) {
  const done = Bun.spawnSync(command, { cwd });
  const said = `${ done.stdout }${ done.stderr }`.trim();
  const isIdle = said.includes('Linted 0 files');

  if (!isIdle && (done.success || canFail)) return;

  throw new Error(said);
}
