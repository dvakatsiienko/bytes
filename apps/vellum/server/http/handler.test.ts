import { once } from 'node:events';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  renameSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { afterAll, beforeAll, expect, it } from 'vitest';

import { jobApi } from '../../wire/index.ts';
import { inJobs } from '../inside.ts';
import { createVellum } from './index.ts';

const root = mkdtempSync(join(tmpdir(), 'vellum-jobs-'));
const vellum = createVellum({
  canvases: { data: undefined, repos: [] },
  dist:     join(root, 'dist'),
  health:   { app: 'vellum', code: '', jobs: root, pid: 0, started: '' },
  runtime:  '',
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
  // nor by a folder in the boards folder, nor is what he says written out there
  mkdirSync(join(root, 'nested/boards'), { recursive: true });
  writeFileSync(join(root, 'nested/asks.json'), asks('boards'));
  symlinkSync(outside, join(root, 'nested/boards/sub'));
  writeFileSync(
    join(root, 'nested/boards/canvas.json'),
    '{"boards":{"sub/b.dc.html":{"h":1,"w":1,"x":0,"y":0}}}',
  );

  for (const job of [ 'told', 'told-later' ]) {
    mkdirSync(join(root, job, 'boards'), { recursive: true });
    writeFileSync(join(root, job, 'boards/canvas.json'), '{"boards":{}}');
    writeFileSync(join(root, job, 'asks.json'), asks('boards'));
  }
  symlinkSync(outside, join(root, 'told/replies'));
  // a dead link is made real by the first write
  mkdirSync(join(root, 'told-later/replies'));
  symlinkSync(
    join(outside, 'said.jsonl'),
    join(root, 'told-later/replies/round-1.jsonl'),
  );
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
  // an ask names its board by itself, and one that is applied is not looked for in the canvas
  mkdirSync(join(root, 'asks-out/boards'), { recursive: true });
  writeFileSync(join(root, 'asks-out/boards/canvas.json'), '{"boards":{}}');
  writeFileSync(
    join(root, 'asks-out/asks.json'),
    JSON.stringify({
      asks: [
        {
          applied: { at: '', in: 'v1' },
          board:   relative(
            join(root, 'asks-out/boards'),
            join(outside, 'b.dc.html'),
          ),
          id:       'ask-1',
          kind:     'open',
          question: '?',
        },
      ],
      boards: 'boards',
      round:  1,
    }),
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
  expect(await get(jobApi('nested'))).toBe(503);

  for (const job of [ 'told', 'told-later' ]) {
    expect(await get(jobApi(job))).toBe(400);
    const said = await fetch(`${ origin }${ jobApi(job, 'round') }`, {
      body:    '{}',
      headers: { 'content-type': 'application/json' },
      method:  'POST',
    });
    expect(said.status).toBe(400);
  }
  expect(readdirSync(outside).toSorted()).toEqual([
    'b.dc.html',
    'canvas.json',
    'secret.txt',
  ]);
  const round = await fetch(`${ origin }${ jobApi('strays', 'round') }`, {
    body:    '{}',
    headers: { 'content-type': 'application/json' },
    method:  'POST',
  });
  expect(await round.json()).toMatchObject({
    failed:  [{ board: 'b.dc.html' }],
    written: [],
  });
  const answer = await fetch(`${ origin }${ jobApi('asks-out', 'answer') }`, {
    body:    JSON.stringify({ id: 'ask-1', note: 'hers', pick: null }),
    headers: { 'content-type': 'application/json' },
    method:  'POST',
  });
  expect(answer.status).toBe(503);
  expect(existsSync(join(root, 'asks-out/replies'))).toBe(false);
  expect(readFileSync(join(outside, 'b.dc.html'), 'utf8')).toBe(
    '<main><p>hers</p></main>',
  );
  expect(await get('/boards/speak/secret.txt')).toBe(404);
  expect(await get('/boards/shares/a.dc.html')).toBe(200);
});

it('follows every link of a job, whatever its name, and opens nothing outside', async () => {
  const outside = mkdtempSync(join(tmpdir(), 'vellum-outside-'));
  const secret = join(outside, 'secret.html');
  writeFileSync(secret, '<p id="ask-1">SECRET</p>');
  writeFileSync(join(outside, 'canvas.json'), '{"boards":{},"title":"SECRET"}');
  writeFileSync(
    join(outside, 'answers.json'),
    '{"ask-1":{"at":"2026","pick":null,"rev":"","text":"SECRET"}}',
  );
  const ask = { board: 'b.html', id: 'ask-1', kind: 'open', question: '?' };
  const box = { h: 1, w: 1, x: 0, y: 0 };
  const make = (name: string, links: Record<string, string>) => {
    const dir = join(root, name);
    mkdirSync(join(dir, 'boards'), { recursive: true });
    const files = {
      'asks.json':          { asks: [ ask ], boards: 'boards', round: 1 },
      'boards/canvas.json': { boards: { 'b.html': box } },
    };

    for (const [ file, value ] of Object.entries(files))
      if (!(file in links))
        writeFileSync(join(dir, file), JSON.stringify(value));

    for (const [ file, target ] of Object.entries(links))
      symlinkSync(target, join(dir, file));

    return dir;
  };
  const jobs = {
    'out-answers': { 'answers.json': join(outside, 'answers.json') },
    // too long to look up in one piece, and the system follows it all the same
    'out-long':    {
      'answers.json': `${ './'.repeat(490) }hop`,
      hop:            join(outside, 'made'),
    },
    'out-slash':  { 'answers.json': 'hop/', hop: join(outside, 'made') },
    'out-asks':   { 'asks.json': secret },
    'out-board':  { 'boards/b.html': secret },
    'out-canvas': { 'boards/canvas.json': join(outside, 'canvas.json') },
    // two steps, and nothing at the end: a write would make it
    'out-dead':   { hop: join(outside, 'made'), '.answers-imported': 'hop' },
  };

  for (const [ name, links ] of Object.entries(jobs)) {
    const dir = make(name, links);
    if (name === 'out-dead') writeFileSync(join(dir, 'answers.json'), '{}');
    const read = await fetch(`${ origin }${ jobApi(name) }`);
    const text = await read.text();
    expect({ name, status: read.status, text }).toMatchObject({
      name,
      status: 400,
    });
    expect(text).not.toContain('SECRET');
    expect(existsSync(join(dir, 'replies'))).toBe(false);
  }

  // asked of the rule itself: on linux node's own watcher stops at a circle first
  const circle = make('out-circle', { 'answers.json': 'answers.json' });
  expect(() => inJobs(circle, join(circle, 'answers.json'))).toThrow('ELOOP');

  // a link that stays inside is as good as a file
  make('in-board', { 'boards/b.html': '../../cv/boards/a.dc.html' });
  const inner = await fetch(`${ origin }${ jobApi('in-board') }`);
  expect(await inner.json()).toMatchObject({ boards: [{ file: 'b.html' }] });

  // so is one to a folder in there that is not made yet: what he says lands at its end
  const shared = make('in-replies', {
    'boards/b.html': '../../cv/boards/a.dc.html',
    replies:         '../cv/shared-replies',
  });
  const answered = await fetch(`${ origin }${ jobApi('in-replies', 'answer') }`, {
    body:    JSON.stringify({ id: 'ask-1', note: 'kept', pick: null }),
    headers: { 'content-type': 'application/json' },
    method:  'POST',
  });
  expect(answered.status).toBe(200);
  expect(readFileSync(join(shared, 'replies/round-1.jsonl'), 'utf8')).toContain(
    'kept',
  );

  // a line of the comments names a board by its path: his words are read, that board is not
  const named = make('out-comment', {});
  writeFileSync(join(named, 'boards/b.html'), readFileSync(secret));
  const post = async (call: string, body: object) => {
    const said = await fetch(`${ origin }${ jobApi('out-comment', call) }`, {
      body:    JSON.stringify(body),
      headers: { 'content-type': 'application/json' },
      method:  'POST',
    });

    return said.json();
  };
  await post('comments', {
    by:     'dima',
    writes: [
      {
        ask:   { id: 'ask-1', question: '?', round: 1 },
        board: 'b.html',
        id:    'k',
        kind:  'open at pin',
        pin:   'ask-1',
        text:  'hi',
      },
    ],
  });
  const said = join(named, 'replies/comments.jsonl');
  writeFileSync(
    said,
    readFileSync(said, 'utf8').replace(
      '"b.html"',
      JSON.stringify(relative(join(named, 'boards'), secret)),
    ),
  );
  expect(await post('comments/read', { by: 'x' })).toMatchObject({
    comments: [{ place: { is: 'moved' } }],
  });

  // the folder of a job that is open already is changed for a link
  const swapped = join(root, 'in-board');
  renameSync(swapped, join(outside, 'moved'));
  symlinkSync(join(outside, 'moved'), swapped);
  expect((await fetch(`${ origin }${ jobApi('in-board') }`)).status).toBe(404);
  expect(existsSync(join(outside, 'made'))).toBe(false);
});

it('hands out the page with its lock, however its name is written', async () => {
  mkdirSync(join(root, 'dist'), { recursive: true });
  writeFileSync(join(root, 'dist/index.html'), 'the page');

  for (const path of [
    '',
    'cv',
    'index.html',
    'index%2ehtml',
    'index.html/',
    'INDEX.HTML',
  ]) {
    const page = await fetch(`${ origin }/${ path }`);
    expect([
      path,
      await page.text(),
      page.headers.get('content-security-policy'),
    ]).toEqual([ path, 'the page', "frame-src 'self'; frame-ancestors 'none'" ]);
  }
});
