import { afterEach, beforeEach, expect, test } from 'bun:test';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { readCleanFiles } from './clean-files.ts';

const FILE = 'a.ts';
const CLEAN = 'const a = 1;\n';
const STYLED = {
  printWidth:      80,
  sortTailwindcss: { stylesheet: './theme.css' },
};

let home = '';

const write = (name: string, text: string) =>
  writeFileSync(join(home, name), text);
const read = ({
  config = STYLED as object,
  mode = 'check' as 'check' | 'write',
  rest = [ 'oxfmt@1' ],
} = {}) => readCleanFiles({ config, home, mode, rest });

beforeEach(() => {
  home = mkdtempSync(join(tmpdir(), 'clean-files-'));
  mkdirSync(join(home, 'node_modules'));
  write('theme.css', "@import './tokens.css';\n");
  write('tokens.css', '@theme { --color-ink: #111; }\n');
  write(FILE, CLEAN);
  read()?.keep(new Map([[ FILE, CLEAN ]]));
});

afterEach(() => rmSync(home, { force: true, recursive: true }));

test('a kept file is skipped, and one never kept is not', () => {
  write('b.ts', CLEAN);
  expect(read()?.has(FILE)).toBe(true);
  expect(read()?.has('b.ts')).toBe(false);
});

test('an edited file is polished again, and skipped once edited back', () => {
  write(FILE, 'const a=1');
  expect(read()?.has(FILE)).toBe(false);
  write(FILE, CLEAN);
  expect(read()?.has(FILE)).toBe(true);
});

test('a file saved while it was polished is not remembered as it reads now', () => {
  write(FILE, 'const a=1');
  read()?.keep(new Map([[ FILE, CLEAN ]]));
  expect(read()?.has(FILE)).toBe(false);
});

test.each([
  [ 'the config', () => read({ config: { ...STYLED, printWidth: 100 } }) ],
  [ 'a version', () => read({ rest: [ 'oxfmt@2' ] }) ],
  [ 'the mode', () => read({ mode: 'write' }) ],
  [
    'an ignore file',
    () => {
      write('.prettierignore', 'b.ts\n');

      return read();
    },
  ],
  [
    'the installed Tailwind',
    () => {
      const folder = 'node_modules/tailwindcss';

      mkdirSync(join(home, folder));
      write(`${ folder }/package.json`, '{ "version": "4.0.0" }');

      return read();
    },
  ],
  [
    'a css file the stylesheet imports',
    () => {
      write('tokens.css', '@theme { --color-ink: #222; }\n');

      return read();
    },
  ],
])('%s moves, so nothing is skipped', (_, readMoved) => {
  expect(readMoved()?.has(FILE)).toBe(false);
});

test.each([
  [
    'a stylesheet whose import is gone',
    'theme.css',
    "@import './gone.css';\n",
    STYLED,
  ],
  [ 'a plugin of our own', 'theme.css', "@plugin './plugin.js';\n", STYLED ],
  [
    'a js config, no stylesheet named',
    'tailwind.config.js',
    '',
    { sortTailwindcss: true },
  ],
])('%s: nothing is remembered', (_, name, text, config) => {
  write('plugin.js', "import './more.js';\n");
  write(name, text);
  expect(read({ config })).toBe(null);
});
