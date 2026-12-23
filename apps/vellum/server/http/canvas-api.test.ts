import { once } from 'node:events';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  renameSync,
  symlinkSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, expect, it } from 'vitest';

import { canvasApi } from '../../wire/index.ts';
import { createVellum } from './index.ts';

const root = mkdtempSync(join(tmpdir(), 'vellum-canvases-'));
const repos = [ 'frame', 'bytes' ].map((repo) => join(root, repo));
const vellumOn = (data: string | undefined) =>
  createVellum({
    canvases: { data, repos },
    dist:     '',
    health:   { app: 'vellum', code: '', jobs: root, pid: 0, started: '' },
    runtime:  '',
  });
const server = createServer(vellumOn(join(root, 'data')).handle);
let origin = '';

beforeAll(async () => {
  for (const repo of repos) mkdirSync(repo);
  server.listen(0, 'localhost');
  await once(server, 'listening');
  origin = `http://localhost:${ (server.address() as AddressInfo).port }`;
});
afterAll(() => {
  server.close();
});

const call = async (path: string, body?: object, headers = {}) => {
  const response = await fetch(`${ origin }${ path }`, {
    ...(body ? { body: JSON.stringify(body), method: 'POST' } : {}),
    headers: { 'content-type': 'application/json', ...headers },
  });

  return { said: await response.json(), status: response.status };
};
const make = (name: string, repo: string) =>
  call('/api/canvases', { name, repo });
const fileOf = (name: string, repo = 'frame') =>
  join(root, repo, 'vellum', `${ name }.canvas.json`);

it('takes an edit of its own page by the same call and the same rules as the command’s', async () => {
  await make('map', 'frame');
  const add = (id: string, part: object) =>
    call(
      canvasApi('map', 'edit'),
      { does: 'add', id, kind: 'box', part },
      { origin },
    );
  const good = { at: [ 0, 0 ], size: [ 240, 72 ], text: 'x' };
  expect((await add('e1', good)).said).toMatchObject({
    is:   'saved',
    part: 'b1',
  });
  const before = readFileSync(fileOf('map'));
  expect(await add('e2', { ...good, colour: 'red' })).toMatchObject({
    said:   { error: expect.stringContaining('colour') as string },
    status: 400,
  });
  expect(await add('e3', { ...good, in: 's9' })).toMatchObject({
    said: { is: 'refused', why: 'there is no s9' },
  });
  expect(readFileSync(fileOf('map'))).toEqual(before);
});

it('has a name once in all its repos, and opens none that a checkout doubled', async () => {
  await make('twin', 'frame');
  expect(await make('twin', 'bytes')).toEqual({
    said:   { error: 'twin is in frame already' },
    status: 400,
  });
  expect(existsSync(fileOf('twin', 'bytes'))).toBe(false);
  // both at once look before either has written
  const both = await Promise.all([
    make('race', 'frame'),
    make('race', 'bytes'),
  ]);
  expect(both.map(({ status }) => status)).toEqual([ 200, 400 ]);
  mkdirSync(join(root, 'bytes/vellum'), { recursive: true });
  writeFileSync(fileOf('twin', 'bytes'), readFileSync(fileOf('twin')));
  expect(await call(canvasApi('twin'))).toMatchObject({
    said:   { error: expect.stringContaining('frame and in bytes') as string },
    status: 404,
  });
});

it('writes through no link, and to no path', async () => {
  const outside = join(root, 'frame/outside.canvas.json');
  writeFileSync(outside, readFileSync(fileOf('map')));
  symlinkSync(outside, fileOf('link'));
  const cut = {
    does: 'delete',
    id:   'cut',
    part: 'b1',
  };
  expect((await call(canvasApi('link', 'edit'), cut)).said.is).toBe('refused');
  expect((await call(canvasApi('../outside', 'edit'), cut)).status).toBe(404);
  expect((await make('../up', 'frame')).status).toBe(400);
  // the name an edit is written under before it takes the file's place
  symlinkSync(outside, join(root, 'frame/vellum/.map.canvas.json.new'));
  const before = readFileSync(outside, 'utf8');
  const word = { does: 'change', id: 'word', part: 'b1', set: { text: 'in' } };
  expect((await call(canvasApi('map', 'edit'), word)).said.is).toBe('saved');
  expect(readFileSync(outside, 'utf8')).toBe(before);
  expect(readFileSync(fileOf('map'), 'utf8')).toContain('"in"');

  // a checkout puts a link where the folder was, while an edit waits for the file to come back
  const folder = join(root, 'frame/vellum');
  const other = join(root, 'other');
  renameSync(folder, other);
  const elsewhere = readFileSync(join(other, 'map.canvas.json'), 'utf8');
  const late = call(canvasApi('map', 'edit'), {
    ...word,
    id:  'late',
    set: { text: 'late' },
  });
  await new Promise((resolve) => {
    setTimeout(resolve, 100);
  });
  symlinkSync(other, folder);
  expect((await late).said.is).toBe('refused');
  expect(readFileSync(join(other, 'map.canvas.json'), 'utf8')).toBe(elsewhere);
  unlinkSync(folder);
  renameSync(other, folder);
});

it('draws nothing where no place of its own was given', async () => {
  const bare = createServer(vellumOn(undefined).handle);
  bare.listen(0, 'localhost');
  await once(bare, 'listening');
  const response = await fetch(
    `http://localhost:${ (bare.address() as AddressInfo).port }${ canvasApi('map') }`,
  );
  expect(await response.json()).toEqual({
    error: expect.stringContaining('VELLUM_DATA') as string,
  });
  bare.close();
});
