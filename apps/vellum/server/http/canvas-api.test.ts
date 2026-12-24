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
  // git brings the same name into the other repo while it is made: that one stands, and opens
  const late = make('late', 'frame');

  await new Promise((resolve) => {
    setTimeout(resolve, 60);
  });
  writeFileSync(fileOf('late', 'bytes'), readFileSync(fileOf('twin')));
  expect(await late).toEqual({
    said:   { error: 'late is in bytes already' },
    status: 400,
  });
  expect(existsSync(fileOf('late'))).toBe(false);
  // nor is anything of ours left that could take the name later
  expect(existsSync(join(root, 'data/canvases/frame/late'))).toBe(false);
  expect((await call(canvasApi('late'))).status).toBe(200);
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

it('says in a line what each drawing is, and nothing of one it can’t read', async () => {
  const drawn = {
    bad:  '{',
    bare: '{"version": 1}',
    named:
      '{"b1": {"at":[0,0],"size":[240,72],"text":"two"},"b2": {"at":[-300,0],"size":[240,72],"text":"one\\nmore"},"version": 1}',
    row: '{"t1": {"at":[0,0],"size":[120,40],"text":"legend"},"b1": {"at":[200,0],"size":[240,72],"text":"two"},"version": 1}',
    titled:
      '{"b1": {"at":[0,0],"size":[240,72],"text":"two"},"t1": {"at":[0,-60],"size":[240,40],"text":"how it\\ngoes"},"version": 1}',
  };

  for (const [ name, text ] of Object.entries(drawn))
    writeFileSync(fileOf(name), text);
  const { said } = await call('/api/canvases');
  const says = new Map(
    (said as { name: string; says?: string }[]).map((one) => [
      one.name,
      one.says,
    ]),
  );
  expect([ ...Object.keys(drawn), 'link' ].map((name) => says.get(name))).toEqual(
    [
      undefined,
      'nothing drawn yet',
      'one, two',
      'legend, two',
      'how it goes',
      undefined,
    ],
  );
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

it('keeps what is said on a part, an arrow and two empty spots, gone and back, and gives it to an agent with no send', async () => {
  await make('said', 'frame');
  let made = 0;
  const edit = async (asked: object) => {
    made += 1;

    return (
      await call(canvasApi('said', 'edit'), { ...asked, id: `s-${ made }` })
    ).said as { is: string };
  };
  const add = (kind: string, part: object) => edit({ does: 'add', kind, part });
  await add('section', { text: 'home' });
  await add('box', { in: 's1', text: 'the log' });
  await add('box', { text: 'you' });
  await add('arrow', { from: 'b1', to: 'b2' });
  const says = async (by: string, ...writes: object[]) =>
    (await call(canvasApi('said', 'comments'), { by, writes }))
      .said as object[];
  const spots = [
    { part: 'b1' },
    { part: 'a1' },
    { at: [ 40, 80 ], in: 's1' },
    { at: [ -300, 5 ] },
  ];
  expect(
    await says(
      'dima',
      ...spots.map((spot, index) => ({
        id:   `c-${ index }`,
        kind: 'open',
        spot,
        text: `word ${ index }`,
      })),
    ),
  ).toHaveLength(4);
  const list = async () =>
    (
      (await call(canvasApi('said', 'comments/read'), { by: 'clio' })).said as {
        comments: { address: { name: string }; place: { why?: string } }[];
      }
    ).comments.map(({ address, place }) => [ address.name, place.why ]);
  const spokenLast = async () =>
    (
      (await call(canvasApi('said'))).said as {
        comments: { address: { spoken: string } }[];
      }
    ).comments.at(-1)?.address.spoken;
  const before = [
    [ 'box: the log', undefined ],
    [ 'arrow from b1 to b2', undefined ],
    [ 'an empty spot of section: home, nearest to b1: the log', undefined ],
    [ 'an empty spot of the canvas, nearest to s1: home', undefined ],
  ];
  expect(await list()).toEqual(before);
  await edit({ does: 'delete', part: 's1' });
  expect(await list()).toEqual(
    before.map(([ name ], index) => [
      // what it stood nearest to went too
      index === 3 ? 'an empty spot of the canvas' : name,
      [ 'its part is gone', 'its part is gone', 'its section is gone' ][ index ],
    ]),
  );
  await edit({ does: 'undo' });
  expect(await list()).toEqual(before);
  // others stand there now than he spoke of: that is told till they are back, on a part with none then too, and not on an empty spot
  const saidThen = async () =>
    (
      (await call(canvasApi('said', 'comments/read'), { by: 'clio' })).said as {
        comments: { saidThen?: string }[];
      }
    ).comments.map((comment) => comment.saidThen);
  const reword = (part: string, text: string) =>
    edit({ does: 'change', part, set: { text } });
  await reword('b1', 'the diary');
  await reword('a1', 'asks');
  await reword('s1', 'the house');
  expect(await saidThen()).toEqual([ 'the log', '', undefined, undefined ]);
  await reword('b1', 'the log');
  await reword('a1', '');
  await reword('s1', 'home');
  expect(await saidThen()).toEqual(spots.map(() => undefined));

  await says('clio', { comment: 1, id: 'r-1', kind: 'resolve', text: 'done' });
  const handovers = async (known?: string[]) =>
    (await call(canvasApi('said', 'handovers'), { by: 'clio', known }))
      .said as {
      all:   string[];
      fresh: { comments: { number: number }[] }[];
    };
  expect(await handovers()).toEqual({ all: [], fresh: [] });

  for (let press = 0; press < 2; press += 1)
    await call(canvasApi('said', 'send'), { key: 'one-press' });
  const { all, fresh } = await handovers([]);
  expect(all).toEqual([ 'one-press' ]);
  expect(fresh[ 0 ]?.comments.map(({ number }) => number)).toEqual([ 2, 3, 4 ]);
  await call(canvasApi('said', 'printed'), {
    by:       'clio',
    handover: 'one-press',
  });
  expect((await handovers()).fresh).toEqual([]);

  // two sends nobody waited for tell a comment once, with the newer; one that is gone, and known to be, is no news
  await says('dima', { comment: 2, id: 'r-2', kind: 'reply', text: 'and' });
  await call(canvasApi('said', 'send'), { key: 'second' });
  await says('dima', { comment: 2, id: 'r-3', kind: 'reply', text: 'also' });
  await says('dima', { comment: 3, id: 'r-4', kind: 'reply', text: 'this' });
  await call(canvasApi('said', 'send'), { key: 'third' });
  expect(
    (await handovers()).fresh.map(({ comments }) =>
      comments.map(({ number }) => number),
    ),
  ).toEqual([[], [ 2, 3 ]]);
  const view = async () =>
    (await call(canvasApi('said'))).said as { arrival: object; unsent: number };
  const unsent = async () => (await view()).unsent;
  await says('dima', { comment: 2, id: 'r-5', kind: 'remove' });
  expect(await unsent()).toBe(1);
  await list();
  expect(await unsent()).toBe(0);

  // what he said arrived once an agent read it, by its list as well as by a `wait`
  await says('dima', { comment: 3, id: 'r-6', kind: 'reply', text: 'so?' });
  expect((await view()).arrival).toEqual({ comments: 1, is: 'new' });
  await call(canvasApi('said', 'send'), { key: 'fourth' });
  expect((await view()).arrival).toMatchObject({ is: 'called' });
  await list();
  expect((await view()).arrival).toMatchObject({ is: 'read' });
  await says('dima', { comment: 3, id: 'r-7', kind: 'reply', text: 'and' });
  await list();
  expect(await view()).toMatchObject({ arrival: { is: 'read' }, unsent: 1 });

  // what he drew goes with a call too, to each agent that waits, and a call with nothing new is none
  await call(canvasApi('said', 'edit'), {
    at:   [ 80, 400 ],
    by:   'dima',
    does: 'move',
    id:   'his-1',
    part: 'b1',
  });
  expect(await view()).toMatchObject({
    arrival:     { drawn: 1, is: 'new' },
    unsentDrawn: 1,
  });
  await call(canvasApi('said', 'send'), { key: 'drawn' });
  // a merge stopped in the middle of the file: what he drew is not gone by that
  const whole = readFileSync(fileOf('said'));
  writeFileSync(fileOf('said'), `<<<<<<< HEAD\n${ whole }`);
  expect(
    (
      await call(canvasApi('said', 'handovers'), {
        by:    'reader',
        known: (await handovers()).all.filter((one) => one !== 'drawn'),
      })
    ).said,
  ).toMatchObject({
    fresh: [{ drawn: [ expect.stringMatching(/^moved: b1~/u) ] }],
  });
  writeFileSync(fileOf('said'), whole);
  await call(canvasApi('said', 'send'), { key: 'nothing new' });
  const known = (await handovers()).all.filter((one) => one !== 'drawn');
  expect(known).not.toContain('nothing new');

  for (const agent of [ 'clio', 'codie' ])
    expect(
      (await call(canvasApi('said', 'handovers'), { by: agent, known })).said,
    ).toMatchObject({
      fresh: [{ drawn: [ expect.stringMatching(/^moved: b1~/u) ] }],
    });
  expect(await view()).toMatchObject({
    arrival:     { is: 'called' },
    unsentDrawn: 0,
  });
  await call(canvasApi('said', 'printed'), { by: 'clio', handover: 'drawn' });
  expect((await view()).arrival).toMatchObject({ is: 'read' });

  // he typed on a part an agent took away meanwhile: that is kept, and a number that never was stops nothing else
  await edit({ does: 'delete', part: 'b2' });
  expect(
    await says(
      'dima',
      ...[ 'b9', 'b2', 'b1' ].map((part) => ({
        id:   `c-${ part }`,
        kind: 'open',
        spot: { part },
        text: 'late',
      })),
    ),
  ).toEqual([
    { id: 'c-b9', why: 'what you meant is gone from the drawing' },
    { comment: 5, id: 'c-b2' },
    { comment: 6, id: 'c-b1' },
  ]);
  expect((await list()).slice(-2)).toEqual([
    [ 'box: you', 'its part is gone' ],
    [ 'box: the log', undefined ],
  ]);
  // an agent's call run again after that is told so, and leaves no comment
  const again = { kind: 'open', spot: { part: 'b2' }, text: 'same' };
  expect(await says('clio', { ...again, id: 'k-1' })).toEqual([
    { id: 'k-1', why: 'there is no b2 here' },
  ]);
  // its arrow went along, and is still called by both its ends
  await says('dima', {
    id:   'c-a1',
    kind: 'open',
    spot: { part: 'a1' },
    text: 'late too',
  });
  expect((await list()).at(-1)).toEqual([
    'arrow from b1 to b2',
    'its part is gone',
  ]);
  expect(await spokenLast()).toBe('arrow from the log to you');
  await edit({ does: 'undo' });
  expect(await spokenLast()).toBe('arrow from the log to you');
  expect((await list()).at(-3)).toEqual([ 'box: you', undefined ]);

  // called with nobody there, solved by another, called again: the one who comes then is shown both, whole
  const asks = (id: string) =>
    says('dima', { id, kind: 'open', spot: { part: 'b1' }, text: id });
  const [ one ] = (await asks('c-5')) as { comment: number }[];
  await call(canvasApi('said', 'send'), { key: 'fifth' });
  await call(canvasApi('said', 'comments/read'), { by: 'kit' });
  await says('kit', {
    comment: one?.comment,
    id:      'r-8',
    kind:    'resolve',
    text:    'done',
  });
  const [ two ] = (await asks('c-6')) as { comment: number }[];
  await call(canvasApi('said', 'send'), { key: 'sixth' });
  const shown = (
    await handovers([ 'one-press', 'second', 'third', 'fourth' ])
  ).fresh.flatMap(({ comments }) => comments.map(({ number }) => number));
  expect(shown).toContain(one?.comment);
  expect(shown).toContain(two?.comment);
  await says('clio', {
    comment: two?.comment,
    id:      'r-9',
    kind:    'resolve',
    text:    'done',
  });

  // another drawing under the old name: nothing said on the first one sits on it, nor the other way round once git brings that one back
  const first = readFileSync(fileOf('said'), 'utf8');
  const whys = async () => (await list()).map(([ , why ]) => why);
  unlinkSync(fileOf('said'));
  await make('said', 'frame');
  expect(await whys()).toContain('its drawing is gone');
  expect(await whys()).not.toContain(undefined);
  await add('box', { text: 'new' });
  await says('dima', {
    id:   'c-new',
    kind: 'open',
    spot: { at: [ 9, 9 ] },
    text: 'on the new one',
  });
  // his words that land late: written on the first one, held back while it was gone
  const late = { kind: 'open', spot: { at: [ 7, 7 ] }, text: 'on the first' };
  await says('dima', { ...late, drawing: 0, id: 'c-late' });
  expect((await whys()).at(-1)).toBe('its drawing is gone');
  const madeUp = await call(canvasApi('said', 'comments'), {
    by:     'dima',
    writes: [{ ...late, drawing: 2, id: 'c-made-up' }],
  });
  expect(madeUp.said).toEqual([
    { id: 'c-made-up', why: 'there never was such a drawing' },
  ]);
  writeFileSync(fileOf('said'), first);
  expect(await whys()).toEqual([
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    'its drawing is gone',
    undefined,
  ]);
});

/** a drawing with one box, reworded, and one comment of his; the box b2 is gone again, so its number is given */
const drawnAndSaid = async (name: string, says = 'reworded') => {
  await make(name, 'frame');
  const box = (text: string) => ({
    does: 'add',
    kind: 'box',
    part: { at: [ 0, 0 ], size: [ 240, 72 ], text },
  });

  for (const [ index, asked ] of [
    box('first'),
    { ...box('second'), part: { ...box('second').part, at: [ 400, 0 ] } },
    { does: 'delete', part: 'b2' },
    { does: 'change', part: 'b1', set: { text: says } },
  ].entries())
    expect(
      (
        await call(canvasApi(name, 'edit'), {
          by: 'dima',
          id: `${ name }-${ index }`,
          ...asked,
        })
      ).said.is,
    ).toBe('saved');
  await call(canvasApi(name, 'comments'), {
    by:     'dima',
    writes: [
      { id: `${ name }-c`, kind: 'open', spot: { part: 'b1' }, text: 'why' },
    ],
  });
};
const commentsOn = async (name: string) =>
  ((await call(canvasApi(name))).said as { comments: unknown[] }).comments
    .length;
const git = (from: string, to: string) => {
  mkdirSync(join(to, '..'), { recursive: true });
  renameSync(from, to);
};
const lostFor = async (name: string) =>
  (await call(canvasApi(name, 'lost'))).said;

it('takes what was said and done along when git moves a drawing to the other repo, and back', async () => {
  await drawnAndSaid('goes');
  const [ here, there ] = [ fileOf('goes'), fileOf('goes', 'bytes') ];
  git(here, there);
  expect(await commentsOn('goes')).toBe(1);
  const undone = await call(canvasApi('goes', 'edit'), {
    by:   'dima',
    does: 'undo',
    id:   'back',
  });
  expect(undone.said.is).toBe('saved');
  expect(readFileSync(there, 'utf8')).toContain('first');
  const added = await call(canvasApi('goes', 'edit'), {
    by:   'clio',
    does: 'add',
    id:   'third',
    kind: 'box',
    part: { text: 'third' },
  });
  expect(added.said.part).toBe('b3');
  git(there, here);
  expect(await commentsOn('goes')).toBe(1);

  // another drawing takes the name there while this one is away with its branch: neither is the other
  git(here, join(root, 'away'));
  writeFileSync(
    there,
    readFileSync(join(root, 'away'), 'utf8').replace('third', 'mine'),
  );
  expect(await commentsOn('goes')).toBe(0);
  expect(await lostFor('goes')).toEqual([
    { comments: 1, name: 'goes', repo: 'frame' },
  ]);
  git(there, join(root, 'mine'));
  git(join(root, 'away'), here);
  expect(await commentsOn('goes')).toBe(1);
});

it('asks about a drawing that changed on its way to the other repo, and joins it there under the same name', async () => {
  await drawnAndSaid('moves', 'on its way');
  const [ here, there ] = [ fileOf('moves'), fileOf('moves', 'bytes') ];
  git(here, there);
  writeFileSync(there, readFileSync(there, 'utf8').replace('240', '260'));
  expect(await commentsOn('moves')).toBe(0);
  const lost = { comments: 1, name: 'moves', repo: 'frame' };
  expect(await lostFor('moves')).toEqual([ lost ]);
  const join_ = async () =>
    (await call(canvasApi('moves', 'join'), { was: 'moves' })).said;
  expect(await join_()).toEqual(lost);
  expect(await commentsOn('moves')).toBe(1);
  // a picture taken late makes the old folder again: that is no store, and the way back is open
  mkdirSync(join(root, 'data/canvases/frame/moves/boards'), {
    recursive: true,
  });
  // and with its file in neither, what is opened is the one with his words
  git(there, join(root, 'moves'));
  expect(await commentsOn('moves')).toBe(1);
  expect(await join_()).toEqual({
    error: 'moves has comments of its own, so nothing is joined to it',
  });
  git(join(root, 'moves'), here);
  expect(await commentsOn('moves')).toBe(1);
});

it('takes no comments along through a link to the drawing they are on', async () => {
  await drawnAndSaid('held');
  const kept = join(root, 'data/canvases/frame/held');
  git(fileOf('held'), join(root, 'held'));
  symlinkSync(join(kept, 'last.canvas.json'), fileOf('held', 'bytes'));
  await call(canvasApi('held'));
  expect(existsSync(join(kept, 'comments.jsonl'))).toBe(true);
  git(fileOf('held', 'bytes'), join(root, 'link'));
  git(join(root, 'held'), fileOf('held'));
  expect(await commentsOn('held')).toBe(1);
});

it('says which drawing a renamed one may have been, and joins the two when it is told so', async () => {
  await drawnAndSaid('was');
  const join_ = async (name: string, was: string) =>
    (await call(canvasApi(name, 'join'), { was })).said as { error?: string };
  await make('other', 'frame');
  expect(await lostFor('other')).toEqual([]);
  expect((await join_('other', 'was')).error).toContain('has its file still');

  git(fileOf('was'), fileOf('renamed', 'bytes'));
  expect(await commentsOn('renamed')).toBe(0);
  // a guess joins nothing, and a drawing that shares no part with it is not asked about
  expect(await lostFor('other')).toEqual([]);
  const lost = [{ comments: 1, name: 'was', repo: 'frame' }];
  expect(await lostFor('renamed')).toEqual(lost);
  // the one who renamed it went on with it, and put its parts elsewhere
  await call(canvasApi('renamed', 'edit'), {
    at:   [ 40, 400 ],
    by:   'clio',
    does: 'move',
    id:   'elsewhere',
    part: 'b1',
  });
  expect(await lostFor('renamed')).toEqual(lost);
  await call(canvasApi('renamed', 'edit'), {
    by:   'clio',
    does: 'add',
    id:   'on',
    kind: 'box',
    part: { text: 'on' },
  });
  expect(await join_('renamed', 'was')).toEqual(lost[ 0 ]);
  const { comments, parts } = (await call(canvasApi('renamed'))).said as {
    comments: { place: object }[];
    parts:    Record<string, { text: string }>;
  };
  expect(comments).toMatchObject([{ place: { is: 'here' } }]);
  expect(Object.values(parts).map(({ text }) => text)).toEqual([
    'reworded',
    'on',
  ]);
  expect(await lostFor('renamed')).toEqual([]);
  expect((await call(canvasApi('was'))).status).toBe(404);
  expect((await join_('renamed', 'nobody')).error).toContain(
    'comments of its own',
  );
});

/** what a name that moved on meets: each of these once hid his comments for good */
const boxOf = (name: string, id: string, text: string, by = 'clio') =>
  call(canvasApi(name, 'edit'), {
    by,
    does: 'add',
    id,
    kind: 'box',
    part: { text },
  });
const joined = async (name: string, was: string) =>
  (await call(canvasApi(name, 'join'), { was })).said;

it('finds the lost drawing by its comments, whatever has its name now', async () => {
  // changed on its way to the other repo, opened there, then renamed
  await drawnAndSaid('trip', 'on trip');
  const there = fileOf('trip', 'bytes');
  git(fileOf('trip'), there);
  writeFileSync(there, readFileSync(there, 'utf8').replace('240', '260'));
  expect(await commentsOn('trip')).toBe(0);
  git(there, fileOf('tour', 'bytes'));
  expect(await joined('tour', 'trip')).toMatchObject({ comments: 1 });

  // the old name is another drawing's in the other repo
  await drawnAndSaid('plan', 'on plan');
  git(fileOf('plan'), fileOf('map'));
  await make('plan', 'bytes');
  const lost = { comments: 1, name: 'plan', repo: 'frame' };
  expect(await lostFor('map')).toEqual([ lost ]);
  expect(await joined('map', 'plan')).toEqual(lost);

  // a comment he took away again is none; one that stands is said, and so is what waits for it
  await drawnAndSaid('list', 'on list');
  git(fileOf('list'), fileOf('rows'));
  const say = (write: object) =>
    call(canvasApi('rows', 'comments'), { by: 'dima', writes: [ write ] });
  await say({ id: 'new', kind: 'open', spot: { part: 'b1' }, text: 'mine' });
  expect(await lostFor('rows')).toHaveLength(1);
  expect(await joined('rows', 'list')).toMatchObject({
    error: expect.stringContaining('comments of its own') as string,
  });
  await say({ comment: 1, id: 'off', kind: 'remove', saw: 0 });
  expect(await joined('rows', 'list')).toMatchObject({ comments: 1 });
});

it('gives no number and no edit twice across a join, and each can be taken back', async () => {
  await drawnAndSaid('first', 'on first');
  git(fileOf('first'), fileOf('second'));
  expect((await boxOf('second', 's-3', 'three')).said.part).toBe('b2');
  await call(canvasApi('second', 'edit'), {
    by:   'clio',
    does: 'delete',
    id:   's-gone',
    part: 'b2',
  });
  expect((await boxOf('second', 's-4', 'four')).said.part).toBe('b3');
  expect(await joined('second', 'first')).toMatchObject({ comments: 1 });
  expect((await boxOf('second', 's-4', 'four')).said.part).toBe('b3');
  expect((await boxOf('second', 's-5', 'five', 'codie')).said.part).toBe('b4');
  const undone = await call(canvasApi('second', 'edit'), {
    by:   'clio',
    does: 'undo',
    id:   's-back',
  });
  expect(undone.said).toMatchObject({ is: 'saved', part: 'b3' });
});

it('takes nothing along of an older drawing that had the new name', async () => {
  await make('taken', 'frame');
  const his = await call(canvasApi('taken', 'edit'), {
    by:   'dima',
    does: 'add',
    id:   'dead',
    kind: 'box',
    part: { text: 'of another drawing' },
  });
  expect(his.said.is).toBe('saved');
  git(fileOf('taken'), join(root, 'dead'));
  await drawnAndSaid('comes', 'of this one');
  git(fileOf('comes'), fileOf('taken'));
  await commentsOn('taken');
  expect(await joined('taken', 'comes')).toMatchObject({ comments: 1 });
  // his last edit is the one on this drawing
  const undone = await call(canvasApi('taken', 'edit'), {
    by:   'dima',
    does: 'undo',
    id:   'taken-back',
  });
  expect(undone.said).toMatchObject({ is: 'saved', part: 'b1' });
  expect(readFileSync(fileOf('taken'), 'utf8')).toContain('first');
});

it('makes no new drawing under a name whose drawing goes by another now, and joins none that has no file', async () => {
  await drawnAndSaid('old', 'on old');
  git(fileOf('old'), fileOf('young'));
  const again = await call('/api/canvases', { name: 'old', repo: 'frame' });
  expect(again.said).toMatchObject({
    error: expect.stringContaining('old seems to be young now') as string,
  });
  expect(existsSync(fileOf('old'))).toBe(false);
  // nor once he said something on it there
  await call(canvasApi('young', 'comments'), {
    by:     'dima',
    writes: [{ id: 'y', kind: 'open', spot: { part: 'b1' }, text: 'mine' }],
  });
  expect(
    (await call('/api/canvases', { name: 'old', repo: 'frame' })).status,
  ).toBe(400);
  await call(canvasApi('young', 'comments'), {
    by:     'dima',
    writes: [{ comment: 1, id: 'y-off', kind: 'remove', saw: 0 }],
  });
  await commentsOn('young');
  git(fileOf('young'), join(root, 'young'));
  expect(await joined('young', 'old')).toMatchObject({
    error: expect.stringContaining('has no file now') as string,
  });
});

it('keeps a comment on an empty spot beside the part it stood nearest to, and where it was last once that one is gone', async () => {
  let made = 0;
  const edit = async (asked: object) => {
    made += 1;
    const { said } = await call(canvasApi('beside', 'edit'), {
      by: 'dima',
      id: `n-${ made }`,
      ...asked,
    });
    expect(said.is).toBe('saved');
  };
  const say = async (id: string, write: object) =>
    call(canvasApi('beside', 'comments'), {
      by:     'dima',
      writes: [{ id, kind: 'open', text: id, ...write }],
    });
  const seen = async () =>
    (
      (await call(canvasApi('beside', 'comments/read'), { by: 'clio' }))
        .said as {
        comments: {
          address: { name: string };
          adrift?: { part: string; spoken: string };
          place:   { is: string };
          spot:    { at: number[]; in?: string };
        }[];
      }
    ).comments;
  const spots = async () => (await seen()).map(({ spot }) => spot);
  await make('beside', 'frame');
  await edit({
    does: 'add',
    kind: 'section',
    part: { at: [ 0, 0 ], size: [ 900, 600 ], text: 'shop' },
  });

  for (const [ text, x ] of [
    [ 'left', 100 ],
    [ 'right', 600 ],
  ] as const)
    await edit({
      does: 'add',
      kind: 'box',
      part: { at: [ x, 100 ], in: 's1', size: [ 200, 80 ], text },
    });
  await say('one', { spot: { at: [ 560, 200 ], in: 's1' } });
  expect((await seen())[ 0 ]?.address.name).toContain('nearest to b2: right');

  // 40 left of it and 20 under it, wherever it goes and however large it gets
  await edit({ at: [ 300, 300 ], does: 'move', in: 's1', part: 'b2' });
  expect(await spots()).toEqual([{ at: [ 260, 400 ], in: 's1' }]);
  await edit({ does: 'resize', part: 'b2', side: 'se', size: [ 300, 120 ] });
  expect(await spots()).toEqual([{ at: [ 260, 440 ], in: 's1' }]);
  await edit({ at: [ 1200, 40 ], does: 'move', in: null, part: 'b2' });
  expect(await spots()).toEqual([{ at: [ 1160, 180 ] }]);
  await edit({ at: [ 300, 300 ], does: 'move', in: 's1', part: 'b2' });

  // he pressed it before an agent moved the part: his page says what it stood beside
  await say('two', {
    near: { from: [ 1, 0 ], off: [ 10, 5 ], part: 'b1' },
    spot: { at: [ 5, 5 ], in: 's1' },
  });
  const both = [
    { at: [ 260, 440 ], in: 's1' },
    { at: [ 310, 105 ], in: 's1' },
  ];
  expect(await spots()).toEqual(both);

  await edit({ does: 'delete', part: 'b2' });
  const [ gone, other ] = await seen();
  expect(gone).toMatchObject({
    adrift: { part: 'b2', spoken: 'right' },
    place:  { is: 'here' },
    spot:   both[ 0 ],
  });
  expect(other?.adrift).toBeUndefined();
  // the section's own corner goes 100 out, and neither moves for that
  await edit({ does: 'resize', part: 's1', side: 'w', size: [ 1000, 600 ] });
  expect(await spots()).toEqual(
    both.map(({ at: [ x = 0, y ] }) => ({ at: [ x + 100, y ], in: 's1' })),
  );
  await edit({ does: 'undo' });
  await edit({ does: 'undo' });
  expect(await spots()).toEqual(both);
  expect((await seen())[ 0 ]?.adrift).toBeUndefined();

  for (const part of [ 'b1', 'b2' ])
    await edit({ does: 'change', part, set: { pin: null } });
  // a tidy moves both parts, and each spot keeps to its own
  /** from the edges each holds to: left and bottom of the one, right and top of the other */
  const beside = async () => {
    const { comments, parts } = (await call(canvasApi('beside'))).said as {
      comments: { spot: { at: number[] } }[];
      parts:    Record<string, { at: number[]; size: number[] }>;
    };

    return comments.map(({ spot }, index) =>
      spot.at.map((at, axis) => {
        const part = parts[ index ? 'b1' : 'b2' ];
        const isFar = axis !== index;

        return (
          at - (part?.at[ axis ] ?? 0) - (isFar ? (part?.size[ axis ] ?? 0) : 0)
        );
      }),
    );
  };
  const kept = await beside();
  const untidy = await spots();
  await call(canvasApi('beside', 'edit'), {
    by:   'clio',
    does: 'tidy',
    id:   'tidied',
  });
  const tidy = await spots();
  expect(
    untidy.map((spot, index) => spot.at.join() === tidy[ index ]?.at.join()),
  ).toEqual([ false, false ]);
  expect(await beside()).toEqual(kept);
});

it('keeps a comment on an empty spot where it is while its section gets another corner', async () => {
  await make('spots', 'frame');
  const edit = async (id: string, asked: object) => {
    const { said } = await call(canvasApi('spots', 'edit'), {
      by: 'dima',
      id,
      ...asked,
    });
    expect(said.is).toBe('saved');
  };
  const size = (id: string, side: string, to: readonly number[]) =>
    edit(id, { does: 'resize', part: 's1', side, size: to });
  const say = (id: string) =>
    call(canvasApi('spots', 'comments'), {
      by:     'dima',
      writes: [
        { id, kind: 'open', spot: { at: [ 300, 200 ], in: 's1' }, text: id },
      ],
    });
  /** where each of them is on the canvas */
  const places = async () => {
    const { comments, parts } = (await call(canvasApi('spots'))).said as {
      comments: { spot: { at: number[] } }[];
      parts:    Record<string, { at: number[] }>;
    };

    return comments.map(({ spot }) =>
      spot.at.map((at, axis) => at + (parts.s1?.at[ axis ] ?? 0)),
    );
  };
  await edit('make', {
    does: 'add',
    kind: 'section',
    part: { at: [ 400, 400 ], size: [ 600, 400 ], text: 'shop' },
  });
  const first = readFileSync(fileOf('spots'));
  await say('one');
  await size('wide', 'w', [ 752, 400 ]);
  await size('high', 'nw', [ 700, 500 ]);
  await size('long', 'se', [ 900, 700 ]);
  expect(await places()).toEqual([[ 700, 600 ]]);
  await say('two');
  const both = await places();
  await size('less', 'n', [ 900, 600 ]);
  expect(await places()).toEqual(both);

  for (const [ index, does ] of [ 'undo', 'undo', 'undo', 'redo' ].entries()) {
    await edit(`step-${ index }`, { does });
    expect(await places()).toEqual(both);
  }
  // git brings the drawing of before all that back, and takes it away again
  const now = readFileSync(fileOf('spots'));
  writeFileSync(fileOf('spots'), first);
  expect(await places()).toEqual(both);
  await say('three');
  writeFileSync(fileOf('spots'), now);
  expect(await places()).toEqual([ ...both, [ 700, 600 ]]);
  // a move takes them along
  await edit('move', { at: [ 0, 0 ], does: 'move', part: 's1' });
  expect(await places()).not.toEqual(both);
});

it('runs a design board under a key of its own, with the files of its folder alone', async () => {
  const asks = { asks: [], round: 1 };
  const list = { boards: { 'a.dc.html': { h: 9, w: 9, x: 0, y: 0 } } };
  const put = (path: string, said: unknown) =>
    writeFileSync(
      join(root, path),
      typeof said === 'string' ? said : JSON.stringify(said),
    );

  for (const [ job, boards ] of [
    [ 'one', 'takes' ],
    [ 'bare', '.' ],
  ] as const) {
    mkdirSync(join(root, job, boards), { recursive: true });
    put(`${ job }/asks.json`, { ...asks, boards });
    put(`${ job }/${ boards }/canvas.json`, list);
    put(`${ job }/${ boards }/a.dc.html`, '<head></head>a');
  }
  symlinkSync(join(root, 'one/asks.json'), join(root, 'one/takes/linked.json'));
  await call('/api/canvases', {
    draw: [
      'board a one/a.dc.html: a',
      'board b one/gone.dc.html: b',
      'board c bare/a.dc.html: c',
      'board d nowhere/a.dc.html: d',
      'box e: e',
    ].join('\n'),
    name: 'boards',
    repo: 'frame',
  });
  const { said } = await call(canvasApi('boards', 'boards'));
  expect(said).toEqual({
    d1: {
      file:     'a.dc.html',
      h:        9,
      job:      'one',
      title:    'a.dc.html',
      w:        9,
      pictures: {},
    },
    d2: { why: 'one has no board gone.dc.html', pictures: {} },
    // his answers lie there too
    d3: { why: 'bare has no folder of its own for its boards', pictures: {} },
    d4: { why: 'there is no job nowhere here', pictures: {} },
  });

  for (const id of [ 'd2', 'd3', 'd4', 'b1' ])
    expect(
      (await call(canvasApi('boards', 'boards/wake'), { id })).status,
    ).toBe(400);
  const { key } = (await call(canvasApi('boards', 'boards/wake'), { id: 'd1' }))
    .said;
  const get = (file: string, dest = 'empty') =>
    fetch(`${ origin }/awake/${ key }/${ file }`, {
      headers: { 'sec-fetch-dest': dest },
    });
  const framed = await get('a.dc.html', 'iframe');
  expect(await framed.text()).toMatch(
    /^<script>.*<\/script><head><\/head>a$/su,
  );
  expect(framed.headers.get('content-security-policy')).toContain(
    'sandbox allow-scripts;',
  );
  expect(await (await get('a.dc.html')).text()).toBe('<head></head>a');
  expect((await get('linked.json')).status).toBe(404);
  await call(canvasApi('boards', 'boards/sleep'), { key });
  expect((await get('a.dc.html')).status).toBe(404);
});
