import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtempSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { expect, it } from 'vitest';

import { holdFolder } from './one-server.ts';

const folder = () => mkdtempSync(join(tmpdir(), 'vellum-held-'));
const me = (port: number) => ({
  pid: process.pid,
  url: `http://localhost:${ port }`,
});

it('gives a folder to one server, by a lock that a killed one leaves to the next', async () => {
  const dir = folder();
  // the first in a process of its own, for only its death is the case
  const first = spawn(
    process.execPath,
    [
      '--input-type=module',
      '-e',
      `const { holdFolder } = await import(${ JSON.stringify(join(import.meta.dirname, 'one-server.ts')) });
       holdFolder(${ JSON.stringify(dir) }, { pid: process.pid, url: 'http://localhost:1' });
       console.log('held');
       setInterval(() => {}, 1000);`,
    ],
    { stdio: [ 'ignore', 'pipe', 'inherit' ] },
  );
  try {
    await once(first.stdout, 'data');
    const files = readdirSync(dir);
    expect(holdFolder(dir, me(2))).toEqual({
      heldBy: `the server at http://localhost:1, pid ${ first.pid }`,
    });
    expect(readdirSync(dir)).toEqual(files);
    // one with a folder of its own starts beside it
    expect(holdFolder(folder(), me(3))).toHaveProperty('letGo');
  } finally {
    first.kill('SIGKILL');
  }
  await once(first, 'exit');
  // one that starts in the same moment looks at the lock too, and stops nobody
  const other = new DatabaseSync(join(dir, 'server.lock'));
  other.exec('BEGIN; SELECT * FROM sqlite_schema');
  const next = holdFolder(dir, me(4));
  expect(next).toHaveProperty('letGo');
  if ('letGo' in next) next.letGo();
  other.exec('COMMIT; BEGIN IMMEDIATE');
  writeFileSync(
    join(dir, 'server.json'),
    JSON.stringify({ pid: first.pid, url: 'http://localhost:1' }),
  );
  // the file still names a dead one
  expect(holdFolder(dir, me(5))).toEqual({ heldBy: 'another server' });
  other.close();
});
