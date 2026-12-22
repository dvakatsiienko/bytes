import { once } from 'node:events';
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, expect, it } from 'vitest';

import { jobApi } from '../../wire/index.ts';
import { createVellum } from './index.ts';

const root = mkdtempSync(join(tmpdir(), 'vellum-jobs-'));
const vellum = createVellum({
  dist:    join(root, 'dist'),
  health:  { app: 'vellum', code: '', jobs: root, pid: 0, started: '' },
  runtime: '',
});
const server = createServer(vellum.handle);
let origin = '';

beforeAll(async () => {
  for (const job of [ 'cv', 'speak' ]) {
    mkdirSync(join(root, job, 'boards'), { recursive: true });
    writeFileSync(
      join(root, job, 'boards/canvas.json'),
      JSON.stringify({ boards: { 'a.dc.html': { h: 1, w: 1, x: 0, y: 0 } } }),
    );
    writeFileSync(join(root, job, 'boards/a.dc.html'), '<p id="ask-1"></p>');
    writeFileSync(
      join(root, job, 'asks.json'),
      JSON.stringify({
        asks: [
          { board: 'a.dc.html', id: 'ask-1', kind: 'open', question: 'q?' },
        ],
        boards: 'boards',
        round:  1,
      }),
    );
  }
  server.listen(0, 'localhost');
  await once(server, 'listening');
  origin = `http://localhost:${ (server.address() as AddressInfo).port }`;
});

afterAll(() => {
  vellum.stop();
  server.close();
});

it('saves an answer in the job it names, and tells the pages of that job', async () => {
  const events = await fetch(`${ origin }${ jobApi('cv', 'events') }`);
  const lines = events.body?.pipeThrough(new TextDecoderStream()).getReader();
  // said on every connect
  expect((await lines?.read())?.value).toContain('changed');

  const saved = await fetch(`${ origin }${ jobApi('cv', 'answer') }`, {
    body:    JSON.stringify({ id: 'ask-1', note: 'mine', pick: null }),
    headers: { 'content-type': 'application/json' },
    method:  'POST',
  });
  expect(saved.status).toBe(200);
  expect((await lines?.read())?.value).toContain('changed');
  expect(
    readFileSync(join(root, 'cv/replies/round-1.jsonl'), 'utf8'),
  ).toContain('mine');
  const other = await (await fetch(`${ origin }${ jobApi('speak') }`)).json();
  expect(other).toMatchObject({ asks: [{ state: 'open' }] });
});

it('knows no job outside its folder', async () => {
  const climbed = await fetch(
    `${ origin }/api/jobs/..%2F${ root.split('/').pop() }%2Fcv`,
  );
  expect(climbed.status).toBe(404);
});

it('serves and reads no board outside the jobs folder, by a link or by its path', async () => {
  const outside = mkdtempSync(join(tmpdir(), 'vellum-outside-'));
  writeFileSync(join(outside, 'canvas.json'), '{"boards":{}}');
  writeFileSync(join(outside, 'secret.txt'), 'secret');
  const asks = (boards: string) =>
    JSON.stringify({ asks: [], boards, round: 1 });
  mkdirSync(join(root, 'linked'));
  symlinkSync(outside, join(root, 'linked/boards'));
  writeFileSync(join(root, 'linked/asks.json'), asks('boards'));
  mkdirSync(join(root, 'climbs'));
  writeFileSync(join(root, 'climbs/asks.json'), asks(outside));
  // the folder is its own, and a board in it is not: it is neither read nor numbered
  mkdirSync(join(root, 'strays/boards'), { recursive: true });
  writeFileSync(join(root, 'strays/asks.json'), asks('boards'));
  writeFileSync(
    join(root, 'strays/boards/canvas.json'),
    '{"boards":{"b.dc.html":{"h":1,"w":1,"x":0,"y":0}}}',
  );
  writeFileSync(join(outside, 'b.dc.html'), '<main><p>hers</p></main>');
  symlinkSync(
    join(outside, 'b.dc.html'),
    join(root, 'strays/boards/b.dc.html'),
  );
  // another job's boards are no secret
  mkdirSync(join(root, 'shares'));
  writeFileSync(join(root, 'shares/asks.json'), asks('../cv/boards'));
  symlinkSync(
    join(outside, 'secret.txt'),
    join(root, 'speak/boards/secret.txt'),
  );
  const get = async (path: string) => (await fetch(`${ origin }${ path }`)).status;

  expect(await get('/boards/linked/secret.txt')).toBe(400);
  expect(await get('/boards/climbs/secret.txt')).toBe(400);
  expect(await get(jobApi('linked'))).toBe(400);
  expect(await get(jobApi('strays'))).toBe(400);
  const round = await fetch(`${ origin }${ jobApi('strays', 'round') }`, {
    body:    '{}',
    headers: { 'content-type': 'application/json' },
    method:  'POST',
  });
  expect(round.status).toBe(400);
  expect(readFileSync(join(outside, 'b.dc.html'), 'utf8')).toBe(
    '<main><p>hers</p></main>',
  );
  expect(await get('/boards/speak/secret.txt')).toBe(404);
  expect(await get('/boards/shares/a.dc.html')).toBe(200);
});
