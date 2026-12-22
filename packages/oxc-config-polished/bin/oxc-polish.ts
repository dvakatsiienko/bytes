#!/usr/bin/env bun
// usage: oxc-polish [--check] <file or dir…>
// the formatter, then the look, twice; css and json get the formatter alone. each file runs from its own package, whose
// `oxfmt.config.ts` wins. --check changes nothing: it polishes a copy and exits 1 naming each file that moved.
// a file it gave back as it came is remembered and skipped while nothing it depends on changes (clean-files.ts)

import {
  constants,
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

import { readCleanFiles, versionOf } from '../src/clean-files.ts';
import { format } from '../src/format.ts';
import { look } from '../src/look.ts';

const CODE = /\.[cm]?[jt]sx?$/;
const PLAIN = /\.(css|jsonc?)$/;
// the nearest folder holding one of these is the file's home
const HOME = [ 'oxfmt.config.ts', 'package.json' ];
const SKIPPED = /(^|\/)(node_modules|dist|\.next|\.turbo|_generated)(\/|$)/;

// 📌 oxfmt sorts the classes, bun fixes the look. `bun fmt` 1.5.0 cannot read a stylesheet that imports a font package
// (oven-sh/bun#46214) and may change a string inside `cn(…)` (oven-sh/bun#49043)
const OXFMT = join(
  dirname(Bun.resolveSync('oxfmt/package.json', import.meta.dir)),
  'bin/oxfmt',
);

// all that decides a polish apart from a home's own config
const TOOLS = [
  JSON.stringify(look),
  readFileSync(import.meta.path, 'utf8'),
  `bun@${ Bun.version }`,
  versionOf('oxfmt', import.meta.dir),
  versionOf('@stylistic/eslint-plugin', import.meta.dir),
  versionOf('eslint-plugin-perfectionist', import.meta.dir),
];

const { positionals, values } = parseArgs({
  allowPositionals: true,
  options:          { check: { default: false, type: 'boolean' } },
});

if (positionals.length === 0) {
  console.error('usage: oxc-polish [--check] <file or dir…>');
  process.exit(2);
}

const configs = new Map<string, Promise<Config>>();
const files = (await Promise.all(positionals.map(filesOf))).flat();
const homes = Map.groupBy(files, homeOf);

if (files.length > 0) {
  const scratch = mkdtempSync(join(tmpdir(), 'oxc-polish-'));

  try {
    for (const [ home, inside ] of homes) {
      const clean = readCleanFiles({
        config: await configOf(home),
        home,
        mode:   values.check ? 'check' : 'write',
        rest:   TOOLS,
      });
      const names = inside
        .map((file) => relative(home, file))
        .filter((name) => !clean?.has(name));

      if (names.length === 0) continue;
      const found = values.check
        ? check(home, names, scratch)
        : polish({ cwd: home, home, names, scratch });

      clean?.keep(found);
    }
  } finally {
    rmSync(scratch, { force: true, recursive: true });
  }
}

async function filesOf(path: string) {
  const from = resolve(path);
  const found = statSync(from).isDirectory() ? inside(from) : [ from ];
  const taken: string[] = [];

  for (const file of found) {
    if (!CODE.test(file) && !PLAIN.test(file)) continue;

    const home = homeOf(file);
    const name = relative(home, file);

    if (SKIPPED.test(name) || !existsSync(file)) continue;

    const ignored = await ignoredBy(home);

    if (!ignored.some((glob) => glob.match(name))) taken.push(file);
  }

  if (taken.length === 0) {
    console.error(`nothing to polish in ${ path }`);
    // a hook hands over whatever is staged; a check that read nothing proves nothing
    if (values.check) process.exitCode = 2;
  }

  return taken;
}

// git knows what is ours: a folder's build output and downloads stay out
function inside(folder: string) {
  const listed = Bun.spawnSync(
    [ 'git', 'ls-files', '-z', '--cached', '--others', '--exclude-standard' ],
    { cwd: folder },
  );
  const names = listed.success
    ? listed.stdout.toString().split('\0').filter(Boolean)
    : globSync('**/*', { cwd: folder });

  return names.map((name) => join(folder, name));
}

async function ignoredBy(home: string) {
  const { ignorePatterns = [] } = await configOf(home);

  return ignorePatterns.map((pattern) => new Bun.Glob(pattern));
}

function configOf(home: string) {
  const known = configs.get(home);

  if (known) return known;

  const own = join(home, 'oxfmt.config.ts');
  const config: Promise<Config> = existsSync(own)
    ? import(own).then((module) => module.default)
    : Promise.resolve(format);

  configs.set(home, config);

  return config;
}

function homeOf(file: string) {
  let dir = dirname(file);

  while (!HOME.some((name) => existsSync(join(dir, name)))) {
    if (dirname(dir) === dir) return process.cwd();
    dir = dirname(dir);
  }

  return dir;
}

/** @returns the files it gave back as they came, with their text: a next polish would change nothing in them */
function polish({ cwd, home, names, scratch }: Polish) {
  // an app's own config wins: it names the stylesheet its Tailwind classes are sorted by
  const own = join(home, 'oxfmt.config.ts');
  const formatPath = existsSync(own)
    ? own
    : written(scratch, '.oxfmtrc.json', format);
  // 📌 json on purpose: bun reads a `.js` config as ESLint's, skips every file and exits 0
  const lookPath = written(scratch, '.oxlintrc.json', {
    ...look,
    categories: { correctness: 'off' },
  });
  const textOf = (name: string) => readFileSync(join(cwd, name), 'utf8');
  const before = new Map(names.map((name) => [ name, textOf(name) ]));
  const formatted = (some: string[]) =>
    // the files left may all be ones `.prettierignore` hides
    run(cwd, [
      OXFMT,
      '--no-error-on-unmatched-pattern',
      '--config',
      formatPath,
      ...some,
    ]);
  const looked = (some: string[], { canFail = false } = {}) => {
    const code = some.filter((name) => CODE.test(name));

    // --no-script: a package script named `lint` would run in its place
    return (
      code.length === 0 ||
      run(
        cwd,
        [ 'bun', 'lint', '--no-script', '--config', lookPath, '--fix', ...code ],
        { canFail },
      )
    );
  };

  formatted(names);
  const isLookKept = looked(names, { canFail: true });
  const moved = names.filter((name) => textOf(name) !== before.get(name));

  // the first round leaves lines for the second to space, and a long file can need one more pass: a moved prop is spaced
  // by the next one
  if (moved.length > 0) {
    formatted(moved);
    looked(moved, { canFail: true });
  }
  // a find no fix can settle may stand in a file that never moved, so then the last pass reads them all, and stops here
  if (!isLookKept) looked(names);
  else if (moved.length > 0) looked(moved);

  return new Map([ ...before ].filter(([ name, text ]) => textOf(name) === text));
}

function written(dir: string, name: string, config: object) {
  const path = join(dir, name);

  writeFileSync(path, JSON.stringify(config));

  return path;
}

/** @returns the files that stand polished, with their text */
function check(home: string, names: string[], scratch: string) {
  const cwd = mkdtempSync(join(scratch, 'copy-'));

  // a clone where the disk can make one: it copies nothing until a file is written
  for (const name of names)
    cpSync(join(home, name), join(cwd, name), {
      mode: constants.COPYFILE_FICLONE,
    });
  const clean = polish({ cwd, home, names, scratch });

  for (const name of names) {
    if (clean.has(name)) continue;
    console.error(`not polished: ${ relative(process.cwd(), join(home, name)) }`);
    process.exitCode = 1;
  }

  return clean;
}

/** @returns whether the command found nothing wrong */
function run(cwd: string, command: string[], { canFail = false } = {}) {
  const done = Bun.spawnSync(command, { cwd });
  const said = `${ done.stdout }${ done.stderr }`.trim();
  const isIdle = said.includes('Linted 0 files');

  if (!isIdle && (done.success || canFail)) return done.success;

  throw new Error(said);
}

interface Config {
  ignorePatterns?:  readonly string[];
  sortTailwindcss?: boolean | { config?: string; stylesheet?: string };
}

interface Polish {
  cwd:     string;
  home:    string;
  names:   string[];
  scratch: string;
}
