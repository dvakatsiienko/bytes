import { execFile } from 'node:child_process';
import { once } from 'node:events';
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmdirSync,
  symlinkSync,
  unlinkSync,
  utimesSync,
  writeFileSync,
} from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { afterAll, beforeAll, expect, it } from 'vitest';

import { blueprintApi } from '../../wire/index.ts';
import type { BlueprintEntry, DeletedBlueprint } from '../../wire/index.ts';
import { openBlueprints } from '../blueprint/index.ts';
import { createVellum } from './index.ts';

const root = mkdtempSync(join(tmpdir(), 'vellum-blueprints-'));
const repos = [ 'frame', 'bytes' ].map((repo) => join(root, repo));
const vellumOn = (data: string | undefined) =>
  createVellum({
    blueprints: { data, repos },
    dist:       '',
    health:     { app: 'vellum', code: '', designs: root, pid: 0, started: '' },
    runtime:    '',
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
  call('/api/blueprints', { name, repo });
const fileOf = (name: string, repo = 'frame') =>
  join(root, repo, 'vellum', `${ name }.blueprint.json`);

it('takes an edit of its own page by the same call and the same rules as the command’s', async () => {
  await make('map', 'frame');
  const add = (id: string, part: object) =>
    call(
      blueprintApi('map', 'edit'),
      { does: 'add', id, kind: 'box', part },
      { origin },
    );
  const good = { at: [ 0, 0 ], size: [ 240, 72 ], text: 'x' };
  expect((await add('e1', good)).said).toMatchObject({
    is:   'saved',
    part: 'b1',
  });
  const before = readFileSync(fileOf('map'));
  expect(await add('e2', { ...good, shade: 'red' })).toMatchObject({
    said:   { error: expect.stringContaining('shade') as string },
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
  expect(existsSync(join(root, 'data/blueprints/frame/late'))).toBe(false);
  expect((await call(blueprintApi('late'))).status).toBe(200);
  writeFileSync(fileOf('twin', 'bytes'), readFileSync(fileOf('twin')));
  expect(await call(blueprintApi('twin'))).toMatchObject({
    said:   { error: expect.stringContaining('frame and in bytes') as string },
    status: 404,
  });
});

it('writes through no link, and to no path', async () => {
  const outside = join(root, 'frame/outside.blueprint.json');
  writeFileSync(outside, readFileSync(fileOf('map')));
  symlinkSync(outside, fileOf('link'));
  const cut = {
    does: 'delete',
    id:   'cut',
    part: 'b1',
  };
  expect((await call(blueprintApi('link', 'edit'), cut)).said.is).toBe(
    'refused',
  );
  expect((await call(blueprintApi('../outside', 'edit'), cut)).status).toBe(
    404,
  );
  expect((await make('../up', 'frame')).status).toBe(400);
  // the name an edit is written under before it takes the file's place
  symlinkSync(outside, join(root, 'frame/vellum/.map.blueprint.json.new'));
  const before = readFileSync(outside, 'utf8');
  const word = { does: 'change', id: 'word', part: 'b1', set: { text: 'in' } };
  expect((await call(blueprintApi('map', 'edit'), word)).said.is).toBe('saved');
  expect(readFileSync(outside, 'utf8')).toBe(before);
  expect(readFileSync(fileOf('map'), 'utf8')).toContain('"in"');

  // a checkout puts a link where the folder was, while an edit waits for the file to come back
  const folder = join(root, 'frame/vellum');
  const other = join(root, 'other');
  renameSync(folder, other);
  const elsewhere = readFileSync(join(other, 'map.blueprint.json'), 'utf8');
  const late = call(blueprintApi('map', 'edit'), {
    ...word,
    id:  'late',
    set: { text: 'late' },
  });
  await new Promise((resolve) => {
    setTimeout(resolve, 100);
  });
  symlinkSync(other, folder);
  expect((await late).said.is).toBe('refused');
  expect(readFileSync(join(other, 'map.blueprint.json'), 'utf8')).toBe(
    elsewhere,
  );
  unlinkSync(folder);
  renameSync(other, folder);
});

it('lists each drawing with its shapes and its title alone, and neither of one it can’t read', async () => {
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
  const { said } = await call('/api/blueprints');
  const seen = new Map(
    (said as BlueprintEntry[]).map(({ name, outline, says }) => [
      name,
      [ outline?.shapes.map(({ kind }) => kind).join(), says ],
    ]),
  );
  expect(Object.keys(drawn).map((name) => seen.get(name))).toEqual([
    [ undefined, undefined ],
    [ '', undefined ],
    [ 'box,box', undefined ],
    [ 'text,box', undefined ],
    [ 'box,text', 'how it goes' ],
  ]);
  expect(seen.get('link') ?? [ undefined, undefined ]).toEqual([
    undefined,
    undefined,
  ]);
});

it('draws nothing where no place of its own was given', async () => {
  const bare = createServer(vellumOn(undefined).handle);
  bare.listen(0, 'localhost');
  await once(bare, 'listening');
  const response = await fetch(
    `http://localhost:${ (bare.address() as AddressInfo).port }${ blueprintApi('map') }`,
  );
  expect(await response.json()).toEqual({
    error: expect.stringContaining('VELLUM_DATA') as string,
  });
  bare.close();
});

/** a section with a box in it, a box, an arrow, and four words of dima's: on a part, the arrow and two empty spots */
const withWords = async (name: string) => {
  await make(name, 'frame');
  let made = 0;
  const edit = async (asked: object) => {
    made += 1;

    return (
      await call(blueprintApi(name, 'edit'), { ...asked, id: `s-${ made }` })
    ).said as { is: string };
  };
  const add = (kind: string, part: object) => edit({ does: 'add', kind, part });
  await add('section', { text: 'home' });
  await add('box', { in: 's1', text: 'the log' });
  await add('box', { text: 'you' });
  await add('arrow', { from: 'b1', to: 'b2' });
  const says = async (by: string, ...writes: object[]) =>
    (await call(blueprintApi(name, 'comments'), { by, writes }))
      .said as object[];
  const spots = [
    { part: 'b1' },
    { part: 'a1' },
    { at: [ 40, 80 ], in: 's1' },
    { at: [ -300, 5 ] },
  ];
  await says(
    'dima',
    ...spots.map((spot, index) => ({
      id:   `c-${ index }`,
      kind: 'open',
      spot,
      text: `word ${ index }`,
    })),
  );
  const list = async () =>
    (
      (await call(blueprintApi(name, 'comments/read'), { by: 'clio' }))
        .said as {
        comments: { address: { name: string }; place: { why?: string } }[];
      }
    ).comments.map(({ address, place }) => [ address.name, place.why ]);
  const spokenLast = async () =>
    (
      (await call(blueprintApi(name))).said as {
        comments: { address: { spoken: string } }[];
      }
    ).comments.at(-1)?.address.spoken;

  return { add, edit, list, says, spokenLast, spots };
};

it('keeps what is said on a part, an arrow and two empty spots, gone and back', async () => {
  const { edit, list, spots } = await withWords('said');
  const before = [
    [ 'box: the log', undefined ],
    [ 'arrow from b1 to b2', undefined ],
    [ 'an empty spot of section: home, nearest to b1: the log', undefined ],
    [ 'an empty spot of the blueprint, nearest to s1: home', undefined ],
  ];
  expect(await list()).toEqual(before);
  await edit({ does: 'delete', part: 's1' });
  expect(await list()).toEqual(
    before.map(([ name ], index) => [
      // what it stood nearest to went too
      index === 3 ? 'an empty spot of the blueprint' : name,
      [ 'its part is gone', 'its part is gone', 'its section is gone' ][ index ],
    ]),
  );
  await edit({ does: 'undo' });
  expect(await list()).toEqual(before);
  // others stand there now than he spoke of: that is told till they are back, on a part with none then too, and not on an empty spot
  const saidThen = async () =>
    (
      (await call(blueprintApi('said', 'comments/read'), { by: 'clio' }))
        .said as {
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
});

it('gives an agent what he said on a drawing, with no send too', async () => {
  const { list, says } = await withWords('told');
  await list();
  await says('clio', { comment: 1, id: 'r-1', kind: 'resolve', text: 'done' });
  const handovers = async (known?: string[]) =>
    (await call(blueprintApi('told', 'handovers'), { by: 'clio', known }))
      .said as {
      all:   string[];
      fresh: { comments: { number: number }[] }[];
    };
  expect(await handovers()).toEqual({ all: [], fresh: [] });

  for (let press = 0; press < 2; press += 1)
    await call(blueprintApi('told', 'send'), { key: 'one-press' });
  const { all, fresh } = await handovers([]);
  expect(all).toEqual([ 'one-press' ]);
  expect(fresh[ 0 ]?.comments.map(({ number }) => number)).toEqual([ 2, 3, 4 ]);
  await call(blueprintApi('told', 'printed'), {
    by:       'clio',
    handover: 'one-press',
  });
  expect((await handovers()).fresh).toEqual([]);

  // two sends nobody waited for tell a comment once, with the newer; one that is gone, and known to be, is no news
  await says('dima', { comment: 2, id: 'r-2', kind: 'reply', text: 'and' });
  await call(blueprintApi('told', 'send'), { key: 'second' });
  await says('dima', { comment: 2, id: 'r-3', kind: 'reply', text: 'also' });
  await says('dima', { comment: 3, id: 'r-4', kind: 'reply', text: 'this' });
  await call(blueprintApi('told', 'send'), { key: 'third' });
  expect(
    (await handovers()).fresh.map(({ comments }) =>
      comments.map(({ number }) => number),
    ),
  ).toEqual([[], [ 2, 3 ]]);
  const view = async () =>
    (await call(blueprintApi('told'))).said as {
      arrival: object;
      unsent:  number;
    };
  const unsent = async () => (await view()).unsent;
  await says('dima', { comment: 2, id: 'r-5', kind: 'remove' });
  expect(await unsent()).toBe(1);
  await list();
  expect(await unsent()).toBe(0);

  // what he said arrived once an agent read it, by its list as well as by a `wait`
  await says('dima', { comment: 3, id: 'r-6', kind: 'reply', text: 'so?' });
  expect((await view()).arrival).toEqual({ comments: 1, is: 'new' });
  await call(blueprintApi('told', 'send'), { key: 'fourth' });
  expect((await view()).arrival).toMatchObject({ is: 'called' });
  await list();
  expect((await view()).arrival).toMatchObject({ is: 'read' });
  await says('dima', { comment: 3, id: 'r-7', kind: 'reply', text: 'and' });
  await list();
  expect(await view()).toMatchObject({ arrival: { is: 'read' }, unsent: 1 });

  // what he drew goes with a call too, to each agent that waits, and a call with nothing new is none
  await call(blueprintApi('told', 'edit'), {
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
  await call(blueprintApi('told', 'send'), { key: 'drawn' });
  // a merge stopped in the middle of the file: what he drew is not gone by that
  const others = (await handovers()).all.filter((one) => one !== 'drawn');
  const whole = readFileSync(fileOf('told'));
  writeFileSync(fileOf('told'), `<<<<<<< HEAD\n${ whole }`);
  expect(
    (
      await call(blueprintApi('told', 'handovers'), {
        by:    'reader',
        known: others,
      })
    ).said,
  ).toMatchObject({
    fresh: [{ drawn: [ expect.stringMatching(/^moved: b1~/u) ] }],
  });
  writeFileSync(fileOf('told'), whole);
  await call(blueprintApi('told', 'send'), { key: 'nothing new' });
  const known = (await handovers()).all.filter((one) => one !== 'drawn');
  expect(known).not.toContain('nothing new');

  for (const agent of [ 'clio', 'codie' ])
    expect(
      (await call(blueprintApi('told', 'handovers'), { by: agent, known }))
        .said,
    ).toMatchObject({
      fresh: [{ drawn: [ expect.stringMatching(/^moved: b1~/u) ] }],
    });
  expect(await view()).toMatchObject({
    arrival:     { is: 'called' },
    unsentDrawn: 0,
  });
  await call(blueprintApi('told', 'printed'), {
    by:       'clio',
    handover: 'drawn',
  });
  expect((await view()).arrival).toMatchObject({ is: 'read' });
});

it('keeps what he said late on a part that is gone, and tells an agent so', async () => {
  const { edit, list, says, spokenLast } = await withWords('late');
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
});

it('shows whoever comes both his calls, the one another agent solved too', async () => {
  const { says } = await withWords('twice');
  const asks = (id: string) =>
    says('dima', { id, kind: 'open', spot: { part: 'b1' }, text: id });
  const [ one ] = (await asks('c-5')) as { comment: number }[];
  await call(blueprintApi('twice', 'send'), { key: 'fifth' });
  await call(blueprintApi('twice', 'comments/read'), { by: 'kit' });
  await says('kit', {
    comment: one?.comment,
    id:      'r-8',
    kind:    'resolve',
    text:    'done',
  });
  const [ two ] = (await asks('c-6')) as { comment: number }[];
  await call(blueprintApi('twice', 'send'), { key: 'sixth' });
  const { said } = await call(blueprintApi('twice', 'handovers'), {
    by:    'clio',
    known: [],
  });
  const shown = (
    said as { fresh: { comments: { number: number }[] }[] }
  ).fresh.flatMap(({ comments }) => comments.map(({ number }) => number));
  expect(shown).toContain(one?.comment);
  expect(shown).toContain(two?.comment);
});

it('keeps what was said on a drawing off another one of its name, and has it again once git brings the first one back', async () => {
  const { add, list, says } = await withWords('anew');
  const first = readFileSync(fileOf('anew'), 'utf8');
  const whys = async () => (await list()).map(([ , why ]) => why);
  unlinkSync(fileOf('anew'));
  await make('anew', 'frame');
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
  const madeUp = await call(blueprintApi('anew', 'comments'), {
    by:     'dima',
    writes: [{ ...late, drawing: 2, id: 'c-made-up' }],
  });
  expect(madeUp.said).toEqual([
    { id: 'c-made-up', why: 'there never was such a drawing' },
  ]);
  writeFileSync(fileOf('anew'), first);
  expect(await whys()).toEqual([
    undefined,
    undefined,
    undefined,
    undefined,
    'its drawing is gone',
    undefined,
  ]);
});

it('keeps a comment on an empty spot beside the part it stood nearest to, and where it was last once that one is gone', async () => {
  let made = 0;
  const edit = async (asked: object) => {
    made += 1;
    const { said } = await call(blueprintApi('beside', 'edit'), {
      by: 'dima',
      id: `n-${ made }`,
      ...asked,
    });
    expect(said.is).toBe('saved');
  };
  const say = async (id: string, write: object) =>
    call(blueprintApi('beside', 'comments'), {
      by:     'dima',
      writes: [{ id, kind: 'open', text: id, ...write }],
    });
  const seen = async () =>
    (
      (await call(blueprintApi('beside', 'comments/read'), { by: 'clio' }))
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
    const { comments, parts } = (await call(blueprintApi('beside'))).said as {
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
  await call(blueprintApi('beside', 'edit'), {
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
    const { said } = await call(blueprintApi('spots', 'edit'), {
      by: 'dima',
      id,
      ...asked,
    });
    expect(said.is).toBe('saved');
  };
  const size = (id: string, side: string, to: readonly number[]) =>
    edit(id, { does: 'resize', part: 's1', side, size: to });
  const say = (id: string) =>
    call(blueprintApi('spots', 'comments'), {
      by:     'dima',
      writes: [
        { id, kind: 'open', spot: { at: [ 300, 200 ], in: 's1' }, text: id },
      ],
    });
  /** where each of them is on the blueprint */
  const places = async () => {
    const { comments, parts } = (await call(blueprintApi('spots'))).said as {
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

it('keeps a spot in place when its section went wider, git brought the older drawing back and then its nearest part went', async () => {
  await make('older', 'frame');
  const edit = async (asked: object) => {
    const { said } = await call(blueprintApi('older', 'edit'), {
      by: 'dima',
      id: JSON.stringify(asked).replaceAll(/\W/gu, ''),
      ...asked,
    });
    expect(said).toMatchObject({ is: 'saved' });
  };
  const place = async () => {
    const { comments, parts } = (await call(blueprintApi('older'))).said as {
      comments: { adrift?: object; spot: { at: number[] } }[];
      parts:    Record<string, { at: number[] }>;
    };

    return comments.map(({ adrift, spot }) => [
      adrift !== undefined,
      ...spot.at.map((at, axis) => at + (parts.s1?.at[ axis ] ?? 0)),
    ]);
  };
  const wider = { does: 'resize', part: 's1', side: 'w', size: [ 1000, 700 ] };
  await edit({
    does: 'add',
    kind: 'section',
    part: { at: [ 400, 400 ], size: [ 900, 700 ], text: 'sec' },
  });

  for (const x of [ 100, 600 ])
    await edit({
      does: 'add',
      kind: 'box',
      part: { at: [ x, 300 ], in: 's1', size: [ 140, 60 ], text: 'box' },
    });
  await call(blueprintApi('older', 'comments'), {
    by:     'dima',
    writes: [
      {
        id:   'one',
        kind: 'open',
        spot: { at: [ 560, 320 ], in: 's1' },
        text: 'one',
      },
    ],
  });
  const older = readFileSync(fileOf('older'));
  await edit(wider);
  writeFileSync(fileOf('older'), older);
  expect(await place()).toEqual([[ false, 960, 720 ]]);
  await edit({ does: 'delete', part: 'b2' });
  expect(await place()).toEqual([[ true, 960, 720 ]]);
  // and it stands there through what comes after
  await edit({ ...wider, id: 'again' });
  expect(await place()).toEqual([[ true, 960, 720 ]]);
  await edit({ does: 'undo' });
  expect(await place()).toEqual([[ true, 960, 720 ]]);
});

it('runs a design’s screen under a key of its own, with the files of its folder alone', async () => {
  const asks = { asks: [], round: 1 };
  const list = { boards: { 'a.dc.html': { h: 9, w: 9, x: 0, y: 0 } } };
  const put = (path: string, said: unknown) =>
    writeFileSync(
      join(root, path),
      typeof said === 'string' ? said : JSON.stringify(said),
    );

  for (const [ design, screens ] of [
    [ 'one', 'takes' ],
    [ 'bare', '.' ],
  ] as const) {
    mkdirSync(join(root, design, screens), { recursive: true });
    put(`${ design }/asks.json`, { ...asks, screens });
    put(`${ design }/${ screens }/canvas.json`, list);
    put(`${ design }/${ screens }/a.dc.html`, '<head></head>a');
  }
  symlinkSync(join(root, 'one/asks.json'), join(root, 'one/takes/linked.json'));
  await call('/api/blueprints', {
    draw: [
      'screen a one/a.dc.html: a',
      'screen b one/gone.dc.html: b',
      'screen c bare/a.dc.html: c',
      'screen d nowhere/a.dc.html: d',
      'box e: e',
    ].join('\n'),
    name: 'screens',
    repo: 'frame',
  });
  const { said } = await call(blueprintApi('screens', 'screens'));
  expect(said).toEqual({
    d1: {
      file:     'a.dc.html',
      h:        9,
      design:   'one',
      title:    'a.dc.html',
      w:        9,
      pictures: {},
    },
    d2: { why: 'one has no screen gone.dc.html', pictures: {} },
    // his answers lie there too
    d3: { why: 'bare has no folder of its own for its screens', pictures: {} },
    d4: { why: 'there is no design nowhere here', pictures: {} },
  });

  for (const id of [ 'd2', 'd3', 'd4', 'b1' ])
    expect(
      (await call(blueprintApi('screens', 'screens/wake'), { id })).status,
    ).toBe(400);
  const { key } = (
    await call(blueprintApi('screens', 'screens/wake'), { id: 'd1' })
  ).said;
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
  await call(blueprintApi('screens', 'screens/sleep'), { key });
  expect((await get('a.dc.html')).status).toBe(404);
});

/** a drawing with an edit, a comment and a part that went; `edit` goes to any name of it */
const drawn = async (name: string) => {
  await make(name, 'frame');
  const edit = (on: string, id: string, asked: object) =>
    call(blueprintApi(on, 'edit'), { by: 'dima', id, ...asked });
  const add = (at: number, text: string) => ({
    does: 'add',
    kind: 'box',
    part: { at: [ at, 0 ], size: [ 240, 72 ], text },
  });
  await edit(name, `${ name }-1`, add(0, 'first'));
  await edit(name, `${ name }-2`, add(400, 'second'));
  await call(blueprintApi(name, 'comments'), {
    by:     'dima',
    writes: [
      { id: `${ name }-c`, kind: 'open', spot: { part: 'b1' }, text: 'why' },
    ],
  });
  await edit(name, `${ name }-3`, { does: 'delete', part: 'b2' });

  return { add, edit };
};
const HAS_WHY = {
  comments: [
    { place: { is: 'here' }, spot: { part: 'b1' }, words: [{ text: 'why' }] },
  ],
};
const storeOf = (name: string, repo = 'frame') =>
  join(root, 'data', 'blueprints', repo, name);
const rename = (name: string, to: string) =>
  call(blueprintApi(name, 'rename'), { to });
const remove = (name: string) => call(blueprintApi(name, 'delete'), {});
const deletedNow = async () =>
  (await call('/api/deleted-blueprints')).said as DeletedBlueprint[];

it('has what was said and done on a drawing under its new name', async () => {
  const { add, edit } = await drawn('was');
  expect((await rename('was', 'is')).status).toBe(200);

  expect((await call(blueprintApi('is'))).said).toMatchObject(HAS_WHY);
  // a number once given is given to nobody else, and his last edit can be taken back
  expect((await edit('is', 'm4', add(800, 'third'))).said.part).toBe('b3');
  await edit('is', 'm5', { does: 'undo' });
  await edit('is', 'm6', { does: 'undo' });
  expect(readFileSync(fileOf('is'), 'utf8')).toContain('second');
  expect(readdirSync(storeOf('is'))).not.toContain('renaming');

  // the old name is free, and holds nothing of it
  expect((await call(blueprintApi('was'))).status).toBe(404);
  await make('was', 'frame');
  expect((await call(blueprintApi('was'))).said).toMatchObject({
    comments: [],
    parts:    {},
  });
});

it.each([ 'rename', 'delete' ] as const)(
  'makes no folder anew for what was on its way at a %s, and keeps none of it as done',
  async (how) => {
    const old = `late-${ how }`;
    const { add, edit } = await drawn(old);
    const isGone = how === 'rename' ? rename(old, 'late-new') : remove(old);
    const late = await Promise.all([
      edit(old, 'late', add(800, 'late')),
      call(blueprintApi(old, 'comments'), {
        by:     'dima',
        writes: [
          { id: 'late-c', kind: 'open', spot: { part: 'b1' }, text: 'late' },
        ],
      }),
      isGone,
    ]);
    // each came before it, whole, or hears that there is none
    const heard = late.map(({ status }) => status);
    expect(heard.filter((status) => status !== 200 && status !== 410)).toEqual(
      [],
    );
    expect((await call(blueprintApi(old))).status).toBe(404);
    // for good: tried again it could land on another drawing of that name
    expect((await edit(old, 'later', add(900, 'later'))).status).toBe(410);
    expect(existsSync(fileOf(old))).toBe(false);
    if (how === 'rename') expect(existsSync(storeOf(old))).toBe(false);
  },
);

it('brings a deleted drawing back byte for byte, with what was said on it, by one command, and git never saw it', async () => {
  const { edit } = await drawn('gone');
  const before = readFileSync(fileOf('gone'));
  expect((await remove('gone')).status).toBe(200);
  expect(existsSync(fileOf('gone'))).toBe(false);
  expect(await call(blueprintApi('gone'))).toMatchObject({
    said:   { error: 'there is no blueprint gone' },
    status: 404,
  });

  // however old, it is told, with when and a picture
  const longAgo = new Date(Date.now() - 400 * 86_400_000);
  utimesSync(join(storeOf('gone'), 'deleted'), longAgo, longAgo);
  expect(await deletedNow()).toContainEqual(
    expect.objectContaining({
      at:      longAgo.toISOString(),
      name:    'gone',
      outline: expect.objectContaining({
        shapes: expect.arrayContaining([ expect.anything() ]) as unknown,
      }) as unknown,
      repo: 'frame',
    }),
  );

  // a server that knows nothing of it but the disk
  const other = createServer(vellumOn(join(root, 'data')).handle);
  other.listen(0, 'localhost');
  await once(other, 'listening');
  const { port } = other.address() as AddressInfo;
  await promisify(execFile)(
    process.execPath,
    [
      join(import.meta.dirname, '../../cli/vellum.ts'),
      'blueprint',
      'gone',
      'give-back',
      'last',
    ],
    { env: { ...process.env, VELLUM_URL: `http://localhost:${ port }` } },
  );
  other.close();

  expect(readFileSync(fileOf('gone')).equals(before)).toBe(true);
  expect((await deletedNow()).map(({ name }) => name)).not.toContain('gone');
  expect((await call(blueprintApi('gone'))).said).toMatchObject(HAS_WHY);
  await edit('gone', 'gone-4', { does: 'undo' });
  expect(readFileSync(fileOf('gone'), 'utf8')).toContain('second');

  // it is a drawing like any other again: one a branch takes away is not deleted
  unlinkSync(fileOf('gone'));
  expect((await call(blueprintApi('gone'))).status).toBe(200);
});

it('gives nothing back by a name that is a path', async () => {
  await drawn('inner');
  await remove('inner');
  // its store by another way round
  const way = `${ encodeURIComponent('../frame/inner') }`;

  for (const [ path, body ] of [
    [ 'kept', undefined ],
    [ 'give-back', { name: 'last' }],
  ] as const)
    expect((await call(`/api/blueprints/${ way }/${ path }`, body)).status).toBe(
      404,
    );
});

it('gives no deleted drawing back over one that has its name by now', async () => {
  await drawn('twice');
  const { undoes } = (await remove('twice')).said;

  // a new one would stand between him and it
  for (const repo of [ 'bytes', 'frame' ])
    expect(await make('twice', repo)).toEqual({
      said:   { error: 'twice is deleted' },
      status: 400,
    });
  mkdirSync(join(root, 'bytes', 'vellum'), { recursive: true });
  cpSync(fileOf('map'), fileOf('twice', 'bytes'));
  expect(
    (await call(blueprintApi('twice', 'give-back'), { name: 'last', undoes }))
      .status,
  ).toBe(404);
  expect(
    (await call(blueprintApi('twice', 'give-back'), { name: 'last' })).status,
  ).toBe(400);
  expect(existsSync(fileOf('twice'))).toBe(false);
});

it('frees the name of a deleted drawing by another name, and each is whole, by a server that knows only the disk', async () => {
  const { edit } = await drawn('shop');
  const old = readFileSync(fileOf('shop'));
  await remove('shop');
  expect((await make('shop', 'frame')).said.error).toBe('shop is deleted');
  const run = (from: string, ...words: string[]) =>
    promisify(execFile)(
      process.execPath,
      [ join(import.meta.dirname, '../../cli/vellum.ts'), 'blueprint', ...words ],
      { env: { ...process.env, VELLUM_URL: from } },
    );
  expect((await run(origin, 'shop', 'rename-deleted', 'shop-old')).stdout).toBe(
    'the deleted shop of frame is shop-old now\n',
  );
  // nothing came into a repo, and its name is one that is taken
  expect(existsSync(fileOf('shop-old'))).toBe(false);
  expect((await make('shop-old', 'bytes')).said.error).toBe(
    'shop-old is deleted',
  );
  await drawn('shop');
  await edit('shop', 'shop-new', { does: 'delete', part: 'b2' });
  const anew = readFileSync(fileOf('shop'));

  const other = createServer(vellumOn(join(root, 'data')).handle);
  other.listen(0, 'localhost');
  await once(other, 'listening');
  const { port } = other.address() as AddressInfo;
  await run(`http://localhost:${ port }`, 'shop-old', 'give-back', 'last');
  other.close();
  expect(readFileSync(fileOf('shop-old')).equals(old)).toBe(true);
  expect(readFileSync(fileOf('shop')).equals(anew)).toBe(true);

  for (const name of [ 'shop', 'shop-old' ])
    expect((await call(blueprintApi(name))).said).toMatchObject(HAS_WHY);
});

it('has a deleted one of each repo under one name, and each comes back or takes another name alone', async () => {
  await drawn('both');
  const inFrame = readFileSync(fileOf('both'));
  const { undoes: ofFrame } = (await remove('both')).said;
  mkdirSync(join(root, 'bytes', 'vellum'), { recursive: true });
  cpSync(fileOf('map'), fileOf('both', 'bytes'));
  const inBytes = readFileSync(fileOf('both', 'bytes'));
  await call(blueprintApi('both'));
  // one of them is there, and the other is told all the same
  const both = async () =>
    (await deletedNow())
      .filter(({ name }) => name.startsWith('both'))
      .map(({ name, repo }) => `${ repo }/${ name }`)
      .toSorted();
  expect(await both()).toEqual([ 'frame/both' ]);
  await remove('both');
  expect(await both()).toEqual([ 'bytes/both', 'frame/both' ]);

  // not the last one, but the one he means
  const renamed = await call(blueprintApi('both', 'rename-deleted'), {
    to:     'both-old',
    undoes: ofFrame,
  });
  expect(renamed).toMatchObject({ said: { repo: 'frame' }, status: 200 });
  expect(await both()).toEqual([ 'bytes/both', 'frame/both-old' ]);
  // and back: its twin keeps no name of the other repo
  const again = (to: string) =>
    call(blueprintApi(to === 'both' ? 'both-old' : 'both', 'rename-deleted'), {
      to,
      undoes: ofFrame,
    });
  expect((await again('both')).status).toBe(200);
  expect(await both()).toEqual([ 'bytes/both', 'frame/both' ]);
  expect((await again('both-old')).status).toBe(200);

  for (const name of [ 'both', 'both-old' ])
    expect(
      (await call(blueprintApi(name, 'give-back'), { name: 'last' })).status,
    ).toBe(200);
  expect(readFileSync(fileOf('both-old')).equals(inFrame)).toBe(true);
  expect(readFileSync(fileOf('both', 'bytes')).equals(inBytes)).toBe(true);
  expect(await both()).toEqual([]);
});

it('renames no deleted one to a name that is taken, and no drawing that is there', async () => {
  await drawn('lost');
  const { undoes } = (await remove('lost')).said;
  await drawn('lost-too');
  await remove('lost-too');
  await drawn('there');
  await drawn('branch');
  unlinkSync(fileOf('branch'));
  const why = async (name: string, to: string, more = {}) => {
    const { said, status } = await call(blueprintApi(name, 'rename-deleted'), {
      to,
      ...more,
    });
    expect(status).toBe(400);

    return said.error as string;
  };
  expect(await why('lost', 'there')).toBe('there is in frame already');
  expect(await why('lost', 'lost-too')).toBe('lost-too is deleted');
  expect(await why('lost', 'branch')).toContain('there was a branch before');
  // git had one there for a while, and a page looked at it
  cpSync(fileOf('there'), fileOf('passing'));
  expect((await call(blueprintApi('passing'))).status).toBe(200);
  unlinkSync(fileOf('passing'));
  expect(await why('lost', 'passing')).toContain('there was a passing before');
  expect(await why('lost', '../out')).toContain('lower-case letters');
  expect(await why('lost', 'free', { undoes: 'another' })).toContain(
    'no deleted blueprint',
  );
  expect(await why(encodeURIComponent('../frame/lost'), 'free')).toContain(
    'no deleted blueprint',
  );
  expect(await why('there', 'free')).toContain('no deleted blueprint');
  // no list shows it, and it is in the way all the same
  mkdirSync(fileOf('free'));
  expect(await why('lost', 'free')).toBe('free is in frame already');
  rmdirSync(fileOf('free'));
  mkdirSync(fileOf('lost'));
  expect(
    (await call(blueprintApi('lost', 'give-back'), { name: 'last' })).said,
  ).toEqual({ error: 'lost is in frame already' });
  rmdirSync(fileOf('lost'));
  // git has another one there now, which needs the store
  cpSync(fileOf('map'), fileOf('lost'));
  expect(await why('lost', 'free', { undoes })).toContain(
    'no deleted blueprint',
  );
  expect(existsSync(storeOf('free'))).toBe(false);
  expect(existsSync(storeOf('lost'))).toBe(true);
});

it('moves nothing it can’t move, and says why', async () => {
  await drawn('stays');
  await make('other', 'bytes');
  await drawn('kept');
  await remove('kept');
  const good = readFileSync(fileOf('stays'), 'utf8');
  const refusedOf = async (
    asked: Promise<{ said: { error?: string }; status: number }>,
  ) => {
    const { said, status } = await asked;
    expect(status).toBe(400);

    return said.error;
  };
  expect(await refusedOf(rename('stays', 'other'))).toBe(
    'other is in bytes already',
  );
  expect(await refusedOf(rename('stays', 'stays'))).toBe(
    'stays is in frame already',
  );
  expect(await refusedOf(rename('stays', 'kept'))).toBe('kept is deleted');
  // the command says the way back under it
  await expect(
    promisify(execFile)(
      process.execPath,
      [
        join(import.meta.dirname, '../../cli/vellum.ts'),
        'blueprint',
        'stays',
        'rename',
        'kept',
      ],
      { env: { ...process.env, VELLUM_URL: origin } },
    ),
  ).rejects.toMatchObject({
    stderr: expect.stringContaining(
      'kept is deleted. to have it back:\nbun run vellum blueprint kept give-back last\nor to free its name:\nbun run vellum blueprint kept rename-deleted kept-old',
    ) as string,
  });
  // no drawing by its name, and in the way all the same
  mkdirSync(fileOf('folder'));
  expect(await refusedOf(rename('stays', 'folder'))).toBe(
    'folder is in frame already',
  );
  expect(existsSync(storeOf('folder'))).toBe(false);
  expect(await refusedOf(rename('stays', '../out'))).toContain(
    'lower-case letters',
  );

  const eachWay = async (why: string) => {
    expect(await refusedOf(rename('stays', 'moved'))).toContain(why);
    expect(await refusedOf(remove('stays'))).toContain(why);
    expect(existsSync(fileOf('moved'))).toBe(false);
    expect(existsSync(storeOf('moved'))).toBe(false);
  };
  const hold = (isOver?: true) =>
    call(blueprintApi('stays', 'hold'), {
      isOver,
      key:  'his',
      page: 'one',
      part: 'b1',
    });
  expect((await hold()).status).toBe(200);
  await eachWay('b1 is being moved on a page right now');
  await hold(true);

  for (const [ text, why ] of [
    [ '{ "b1"', 'broken' ],
    [ '{"version": 99}', 'newer than this vellum' ],
    [ '', 'empty' ],
  ] as const) {
    writeFileSync(fileOf('stays'), text);
    await eachWay(why);
    expect(readFileSync(fileOf('stays'), 'utf8')).toBe(text);
  }
  const elsewhere = join(root, 'elsewhere.json');
  writeFileSync(elsewhere, good);
  unlinkSync(fileOf('stays'));
  symlinkSync(elsewhere, fileOf('stays'));
  await eachWay('is a link');
  expect(readFileSync(elsewhere, 'utf8')).toBe(good);
});

it.each([
  { files: [ 'cut' ], says: 'after its store alone moved', stands: 'cut' },
  { files: [ 'cut-new' ], says: 'after both moved', stands: 'cut-new' },
  {
    files:  [ 'cut', 'cut-new' ],
    says:   'and git brought the new name in meanwhile',
    stands: 'cut',
  },
])(
  'has a drawing under one name, whole, when a rename was cut off $says',
  async ({ files, stands }) => {
    const at = join(root, `cut-${ files.length }-${ stands }`);
    const store = (name: string) =>
      join(at, 'data', 'blueprints', 'frame', name);
    await drawn('cut');
    mkdirSync(join(at, 'frame', 'vellum'), { recursive: true });
    cpSync(storeOf('cut'), store('cut-new'), { recursive: true });
    writeFileSync(join(store('cut-new'), 'renaming'), 'cut');

    for (const name of files)
      cpSync(
        fileOf('cut'),
        join(at, 'frame', 'vellum', `${ name }.blueprint.json`),
      );
    await remove('cut');
    await call(blueprintApi('cut', 'give-back'), { name: 'last' });
    await rename('cut', `cut-${ files.length }-${ stands }-over`);

    const blueprints = openBlueprints({
      data:  join(at, 'data'),
      repos: [ join(at, 'frame') ],
    });
    await blueprints.start();
    const found = await blueprints.find(stands);
    if ('why' in found) throw new Error(found.why);
    const read = await found.store.read();
    expect((await found.comments.view(read)).comments).toHaveLength(1);
    expect(existsSync(join(store(stands), 'renaming'))).toBe(false);
    expect(existsSync(store(stands === 'cut' ? 'cut-new' : 'cut'))).toBe(false);
  },
);

it('has the drawing he deleted back, and no other of its name', async () => {
  // one a branch took from the other repo
  await make('pair', 'frame');
  await call(blueprintApi('pair'));
  unlinkSync(fileOf('pair'));
  await make('pair', 'bytes');
  await call(blueprintApi('pair', 'edit'), {
    by:   'dima',
    does: 'add',
    id:   'pair-1',
    kind: 'box',
    part: { at: [ 0, 0 ], size: [ 240, 72 ], text: 'his' },
  });
  const { undoes } = (await remove('pair')).said;
  expect((await call(blueprintApi('pair'))).status).toBe(404);
  await call(blueprintApi('pair', 'give-back'), { name: 'last', undoes });
  expect(readFileSync(fileOf('pair', 'bytes'), 'utf8')).toContain('his');
  expect(existsSync(fileOf('pair'))).toBe(false);
  // from another tab, once more: he has it, and no edit since is lost
  await call(blueprintApi('pair', 'edit'), {
    by:   'dima',
    does: 'change',
    id:   'pair-2',
    part: 'b1',
    set:  { text: 'since' },
  });
  expect(
    (await call(blueprintApi('pair', 'give-back'), { name: 'last', undoes }))
      .status,
  ).toBe(200);
  expect(readFileSync(fileOf('pair', 'bytes'), 'utf8')).toContain('since');

  // it can take its old name again, whatever a branch left in the other repo
  const renamed = (await rename('pair', 'pair-2')).said;
  const back = (to: string, by: string) =>
    call(blueprintApi('pair-2', 'rename'), { to, undoes: by });
  expect((await back('pair', 'another')).status).toBe(400);
  expect((await back('pair', renamed.undoes)).status).toBe(200);
});

it('gives back the very drawing he deleted, whatever git had under its name since', async () => {
  const { edit } = await drawn('oak');
  const older = readFileSync(fileOf('oak'), 'utf8');
  await edit('oak', 'oak-his', {
    does: 'change',
    part: 'b1',
    set:  { text: 'his last words' },
  });
  const his = readFileSync(fileOf('oak'));
  const { storeId } = (await call(blueprintApi('oak'))).said;
  const { undoes } = (await remove('oak')).said;
  const undo = () =>
    call(blueprintApi('oak', 'give-back'), { name: 'last', undoes });

  // an undo says «done» for no other drawing, though a list and a page saw that one
  writeFileSync(fileOf('oak'), older);
  await call('/api/blueprints');
  await call(blueprintApi('oak'));
  expect((await undo()).status).toBe(404);
  expect(readFileSync(fileOf('oak'), 'utf8')).toBe(older);
  // and what was pressed on his lands on no other
  const late = () =>
    call(
      blueprintApi('oak', 'edit'),
      { by: 'dima', does: 'delete', id: 'oak-late', part: 'b2' },
      { 'vellum-store-id': storeId },
    );
  expect((await late()).status).toBe(410);

  // the branch goes again, and his is still the one that is deleted
  unlinkSync(fileOf('oak'));
  expect(await deletedNow()).toContainEqual(
    expect.objectContaining({ name: 'oak', undoes }),
  );
  expect((await undo()).status).toBe(200);
  expect(readFileSync(fileOf('oak')).equals(his)).toBe(true);
  expect((await late()).status).toBe(200);

  // deleted anew: the undo of the first time is over, with git's file there too
  await remove('oak');
  expect((await undo()).status).toBe(404);
  writeFileSync(fileOf('oak'), older);
  expect((await undo()).status).toBe(404);
});

it('undoes a rename only while his own drawing has the name', async () => {
  const { edit } = await drawn('ash');
  const renamed = (await rename('ash', 'birch')).said;
  const back = () =>
    call(blueprintApi('birch', 'rename'), {
      to:     'ash',
      undoes: renamed.undoes,
    });
  const his = readFileSync(fileOf('birch'));
  writeFileSync(fileOf('birch'), readFileSync(fileOf('map')));
  await call('/api/blueprints');
  await call(blueprintApi('birch'));
  expect(await back()).toMatchObject({
    said:   { error: 'there is another birch by now' },
    status: 400,
  });
  // his again, and worked on since: it is his still
  writeFileSync(fileOf('birch'), his);
  await edit('birch', 'birch-on', {
    does: 'change',
    part: 'b1',
    set:  { text: 'since' },
  });
  expect((await back()).status).toBe(200);
  expect(readFileSync(fileOf('ash'), 'utf8')).toContain('since');
});

it('gives the deleted one back by the command over the one git put there, which is kept', async () => {
  await drawn('fir');
  const his = readFileSync(fileOf('fir'));
  await remove('fir');
  const gits = readFileSync(fileOf('map'), 'utf8');
  writeFileSync(fileOf('fir'), gits);
  expect(
    (await call(blueprintApi('fir', 'give-back'), { name: 'last' })).status,
  ).toBe(200);
  expect(readFileSync(fileOf('fir')).equals(his)).toBe(true);
  await call(blueprintApi('fir', 'give-back'), { name: '2' });
  expect(readFileSync(fileOf('fir'), 'utf8')).toBe(gits);
});

it('takes an undo for done when git brought the very same drawing back first', async () => {
  await drawn('elm');
  const his = readFileSync(fileOf('elm'));
  const { undoes } = (await remove('elm')).said;
  writeFileSync(fileOf('elm'), his);
  expect(
    (await call(blueprintApi('elm', 'give-back'), { name: 'last', undoes }))
      .status,
  ).toBe(200);
  // his again, so one a branch takes, and not a deleted one
  unlinkSync(fileOf('elm'));
  expect((await deletedNow()).map(({ name }) => name)).not.toContain('elm');
});

it('refuses what was pressed on an earlier drawing of the name, and knows the drawing by its new one', async () => {
  const { add } = await drawn('first');
  const { storeId } = (await call(blueprintApi('first'))).said;
  await rename('first', 'second');
  await make('first', 'frame');
  await call(blueprintApi('first', 'edit'), {
    ...add(0, 'of the new one'),
    by: 'dima',
    id: 'first-new',
  });
  const pressed = async (name: string, what: string, body: object) =>
    (
      await call(blueprintApi(name, what), body, {
        'vellum-store-id': storeId,
      })
    ).status;
  const gone = { by: 'dima', does: 'delete', id: 'first-late', part: 'b1' };
  const comment = {
    by:     'dima',
    writes: [
      { id: 'first-c', kind: 'open', spot: { part: 'b1' }, text: 'late' },
    ],
  };

  for (const [ what, body ] of [
    [ 'edit', gone ],
    [ 'comments', comment ],
    [ 'send', {}],
    [ 'delete', {}],
    [ 'rename', { to: 'third' }],
  ] as const)
    expect(await pressed('first', what, body)).toBe(410);
  expect((await call(blueprintApi('first'))).said).toMatchObject({
    comments: [],
    parts:    { b1: { text: 'of the new one' } },
  });
  expect(await pressed('second', 'edit', gone)).toBe(200);
});

it('knows a deleted drawing that git brought back for one like any other once somebody works on it', async () => {
  const { edit } = await drawn('seen');
  const text = readFileSync(fileOf('seen'));
  await remove('seen');
  writeFileSync(fileOf('seen'), text);
  await edit('seen', 'seen-on', {
    does: 'change',
    part: 'b1',
    set:  { text: 'worked on' },
  });
  unlinkSync(fileOf('seen'));
  expect((await deletedNow()).map(({ name }) => name)).not.toContain('seen');
  expect((await call(blueprintApi('seen'))).said).toMatchObject({
    parts: { b1: { text: 'worked on' } },
  });
});

/** what a page or git does to a drawing, and the id it has then */
const idRoom = async (name: string) => {
  const { edit } = await drawn(name);
  const older = readFileSync(fileOf(name), 'utf8');
  await edit(name, `${ name }-his`, {
    does: 'change',
    part: 'b1',
    set:  { text: 'his last words' },
  });
  let count = 0;

  return {
    /** a press of a page that has this drawing open */
    press: async (storeId: string, text = 'late', at = name) =>
      (
        await call(
          blueprintApi(at, 'edit'),
          {
            by:   'dima',
            does: 'change',
            id:   `${ name }-press-${ (count += 1) }`,
            part: 'b1',
            set:  { text },
          },
          { 'vellum-store-id': storeId },
        )
      ).status,
    git: (text?: string) =>
      text === undefined
        ? unlinkSync(fileOf(name))
        : writeFileSync(fileOf(name), text),
    giveBack: (body: object = {}) =>
      call(blueprintApi(name, 'give-back'), { name: 'last', ...body }),
    his: readFileSync(fileOf(name), 'utf8'),
    now: async (at = name) =>
      (await call(blueprintApi(at))).said.storeId as string,
    older,
  };
};

it('keeps a drawing’s id through a rename, its undo and a branch that goes and comes with any text', async () => {
  const { git, his, now, older, press } = await idRoom('id-goes');
  const id = await now();
  const { undoes } = (await rename('id-goes', 'id-went')).said;
  expect(await now('id-went')).toBe(id);
  await call(blueprintApi('id-went', 'rename'), { to: 'id-goes', undoes });
  expect(await now()).toBe(id);
  git();
  git(older);
  expect(await now()).toBe(id);
  git(his);
  expect(await press(id)).toBe(200);
});

it('gives a new drawing an id of its own where a branch took one, and the old undo of a rename is not for it', async () => {
  await idRoom('id-early');
  const { undoes } = (await rename('id-early', 'id-new')).said;
  const id = (await call(blueprintApi('id-new'))).said.storeId;
  unlinkSync(fileOf('id-new'));
  await make('id-new', 'frame');
  await call(blueprintApi('id-new', 'edit'), {
    by:   'dima',
    does: 'add',
    id:   'id-new-1',
    kind: 'box',
    part: { at: [ 0, 0 ], size: [ 240, 72 ], text: 'of the new one' },
  });
  expect((await call(blueprintApi('id-new'))).said.storeId).not.toBe(id);
  expect(
    (
      await call(
        blueprintApi('id-new', 'edit'),
        { by: 'dima', does: 'delete', id: 'id-new-late', part: 'b3' },
        { 'vellum-store-id': id },
      )
    ).status,
  ).toBe(410);
  expect(
    (await call(blueprintApi('id-new', 'rename'), { to: 'id-early', undoes }))
      .status,
  ).toBe(400);
});

it('keeps the id of a deleted drawing whose own text git brings back, and a press that waited lands', async () => {
  const { git, giveBack, his, now, older, press } = await idRoom('id-same');
  const id = await now();
  await remove('id-same');
  git(his);
  // with no look before it, as after a death between the note and the file
  expect(await press(id, 'worked on')).toBe(200);
  expect(await now()).toBe(id);
  await remove('id-same');
  git(older);
  expect(await now()).not.toBe(id);
  expect(await press(id)).toBe(410);
  git();
  await giveBack();
  expect(await now()).toBe(id);
});

it('swaps no id between his deleted drawing and one of git’s that nobody opened', async () => {
  const { git, giveBack, now, older, press } = await idRoom('id-gits');
  const id = await now();
  await remove('id-gits');
  git(older);
  const { undoes } = (await remove('id-gits')).said;
  await giveBack({ undoes });
  expect(readFileSync(fileOf('id-gits'), 'utf8')).toBe(older);
  expect(await now()).not.toBe(id);
  expect(await press(id)).toBe(410);
  expect(readFileSync(fileOf('id-gits'), 'utf8')).toBe(older);
});

it('swaps no id between git’s drawing and his deleted one that nobody opened', async () => {
  const { git, giveBack, his, now, older, press } = await idRoom('id-his');
  const { undoes } = (await remove('id-his')).said;
  git(older);
  const gits = await now();
  // the server starts anew over it, after a death in a «give back» maybe: his is still the deleted one
  await openBlueprints({ data: join(root, 'data'), repos }).start();
  expect((await giveBack({ undoes })).status).toBe(404);
  expect((await giveBack()).status).toBe(200);
  expect(readFileSync(fileOf('id-his'), 'utf8')).toBe(his);
  expect(await now()).not.toBe(gits);
  expect(await press(gits)).toBe(410);
  expect(readFileSync(fileOf('id-his'), 'utf8')).toBe(his);
});

const soon = (ms = 60) =>
  new Promise((resolve) => {
    setTimeout(resolve, ms);
  });

it('puts no press and no comment that waits in line on a drawing that is made meanwhile', async () => {
  const { git, now, press } = await idRoom('id-waits');
  const id = await now();
  git();
  // it waits a moment for a file that is away, and all else waits for it
  const look = now();
  await soon();
  const made = call('/api/blueprints', {
    draw: 'box a: of the new one',
    name: 'id-waits',
    repo: 'frame',
  });
  await soon();
  const late = press(id);
  const said = call(
    blueprintApi('id-waits', 'comments'),
    {
      by:     'dima',
      writes: [
        { id: 'waits-c', kind: 'open', spot: { at: [ 9, 9 ] }, text: 'late' },
      ],
    },
    { 'vellum-store-id': id },
  );
  await look;
  expect((await made).said.ids).toBeDefined();
  expect(await late).toBe(410);
  expect((await said).status).toBe(410);
  expect(readFileSync(fileOf('id-waits'), 'utf8')).toContain('of the new one');
});

it('lands a press on no other text that git puts there while the press waits for the file', async () => {
  const { git, his, now, older, press } = await idRoom('id-half');
  await remove('id-half');
  git(older);
  const gits = await now();
  // half written
  git('');
  const late = press(gits);
  await soon(120);
  git(his);
  expect(await late).toBe(410);
  expect(readFileSync(fileOf('id-half'), 'utf8')).toBe(his);
});

it('gives his drawing back with his id though somebody works on git’s that very moment', async () => {
  const { git, giveBack, his, now, older, press } = await idRoom('id-both');
  const id = await now();

  for (const wait of [ 0, 3, 8 ]) {
    await remove('id-both');
    git(older);
    const gits = await now();
    const worked = press(gits);
    await soon(wait);
    await giveBack();
    await worked;
    const isHis = readFileSync(fileOf('id-both'), 'utf8') === his;
    expect((await now()) === id).toBe(isHis);
    git(his);
    await giveBack();
  }
});

it('says what «last» is as «give-back last» brings it, with git’s come and gone', async () => {
  const { git, giveBack } = await idRoom('id-kept');
  await remove('id-kept');
  await make('id-none', 'frame');
  git(readFileSync(fileOf('id-none'), 'utf8'));
  await call(blueprintApi('id-kept'));
  git();
  const { said } = await call(blueprintApi('id-kept', 'kept'));
  const last = said.filter(({ name }: { name: string }) => name === 'last');
  expect(last).toHaveLength(1);
  expect((await giveBack()).said.parts).toBe(last[ 0 ].parts);
});

it('reads a damaged id as his or gives a new one, and the list stands', async () => {
  const { now, press } = await idRoom('id-hurt');
  const id = await now();
  const path = join(storeOf('id-hurt'), 'store-id');
  writeFileSync(path, `${ id }\n`);
  expect(await press(id)).toBe(200);

  for (const text of [ '', 'жук' ]) {
    writeFileSync(path, text);
    const fresh = await now();
    expect(fresh).toMatch(/^[\da-f-]{36}$/u);
    expect(await press(fresh)).toBe(200);
  }
  unlinkSync(path);
  mkdirSync(path);
  expect((await call('/api/blueprints')).status).toBe(200);
  expect((await call(blueprintApi('id-hurt'))).status).toBe(200);
});
