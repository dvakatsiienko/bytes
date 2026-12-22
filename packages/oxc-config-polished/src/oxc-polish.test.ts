import { afterEach, beforeEach, expect, test } from 'bun:test';
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const COMMAND = join(import.meta.dir, '../bin/oxc-polish.ts');

let home = '';

const write = (name: string, text: string) =>
  writeFileSync(join(home, name), text);
const polish = (...args: string[]) => {
  const { exitCode, stderr } = Bun.spawnSync([ 'bun', COMMAND, ...args ], {
    cwd: home,
  });

  return { exitCode, said: stderr.toString() };
};

beforeEach(() => {
  home = mkdtempSync(join(tmpdir(), 'oxc-polish-test-'));
  mkdirSync(join(home, 'node_modules'));
  write('package.json', '{}\n');
});

afterEach(() => rmSync(home, { force: true, recursive: true }));

test('a check stays red while a file stands unpolished, and a write mends it', () => {
  write('a.ts', 'export const a=[1]\n');
  expect(polish('--check', 'a.ts').said).toContain('not polished: a.ts');
  expect(polish('--check', 'a.ts').exitCode).toBe(1);
  expect(polish('a.ts').exitCode).toBe(0);
  expect(readFileSync(join(home, 'a.ts'), 'utf8')).toBe(
    'export const a = [ 1 ];\n',
  );
  expect(polish('--check', 'a.ts').exitCode).toBe(0);
});

test('a file the ignore file hides from a write still reds the check', () => {
  write('.prettierignore', 'a.css\n');
  write('a.css', 'a{color:red}\n');
  expect(polish('a.css').exitCode).toBe(0);
  expect(polish('--check', 'a.css').exitCode).toBe(1);
});
