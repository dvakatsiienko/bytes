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
const read = ({ config = STYLED as object, rest = [ 'oxfmt@1' ] } = {}) =>
  readCleanFiles({ config, home, rest });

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
  [
    'an .editorconfig',
    () => {
      write('.editorconfig', 'root = true\n');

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

test('a stylesheet that cannot be read whole: nothing is remembered', () => {
  write('theme.css', "@import './gone.css';\n");
  expect(read()).toBe(null);
});
