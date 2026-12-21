import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';

const script = new URL('./fake-daemon.ts', import.meta.url).pathname;

it('refuses a path that is no socket and leaves the file', () => {
  const file = join(mkdtempSync(join(tmpdir(), 'fake-daemon-')), 'notes.txt');
  writeFileSync(file, 'keep me');

  const run = spawnSync('node', [ script, 'all live', file ], {
    encoding: 'utf8',
    timeout:  10_000,
  });

  expect([ run.status, existsSync(file) ]).toEqual([ 2, true ]);
});
