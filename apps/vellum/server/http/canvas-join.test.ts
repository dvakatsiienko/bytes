import { once } from 'node:events';
import {
  copyFileSync,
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

import { markedId } from '../../layout/index.ts';
import { canvasApi, readMarked } from '../../wire/index.ts';
import type { CanvasPart } from '../../wire/index.ts';
import { createVellum } from './index.ts';

const root = mkdtempSync(join(tmpdir(), 'vellum-joins-'));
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
const saidOn = async (name: string) =>
  ((await call(canvasApi(name))).said as { comments: object[] }).comments;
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
    error: 'moves has no file now, so nothing is joined to it',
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
  expect((await join_('renamed', 'was')).error).toContain('nothing lies here');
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

  // where he said something already nothing is mixed: both keep what they have
  await drawnAndSaid('list', 'on list');
  git(fileOf('list'), fileOf('rows'));
  const say = (write: object) =>
    call(canvasApi('rows', 'comments'), { by: 'dima', writes: [ write ] });
  await say({ id: 'new', kind: 'open', spot: { part: 'b1' }, text: 'mine' });
  expect(await joined('rows', 'list')).toMatchObject({
    error: expect.stringContaining('something was said on rows') as string,
  });
  expect(await saidOn('rows')).toMatchObject([{ words: [{ text: 'mine' }] }]);
  expect(await lostFor('rows')).toEqual([
    { comments: 1, isTooLate: true, name: 'list', repo: 'frame' },
  ]);
});

it('gives no number and no edit twice across a join, and takes back what was done under the new name alone', async () => {
  await drawnAndSaid('first', 'on first');
  await call(canvasApi('first', 'send'), { key: 'h-first' });
  await call(canvasApi('first', 'printed'), {
    by:       'clio',
    handover: 'h-first',
  });
  git(fileOf('first'), fileOf('second'));
  expect((await boxOf('second', 's-3', 'three')).said.part).toBe('b3');
  await call(canvasApi('second', 'edit'), {
    by:   'clio',
    does: 'delete',
    id:   's-gone',
    part: 'b3',
  });
  expect((await boxOf('second', 's-4', 'four')).said.part).toBe('b4');
  expect(await joined('second', 'first')).toMatchObject({ comments: 1 });
  // a `wait` that ran under the new name before the join knows of no call, and prints none that was printed
  const { said } = await call(canvasApi('second', 'handovers'), {
    by:    'clio',
    known: [],
  });
  expect(said).toMatchObject({ all: [ 'h-first' ], fresh: [] });
  expect((await boxOf('second', 's-4', 'four')).said.part).toBe('b4');
  expect((await boxOf('second', 's-5', 'five', 'codie')).said.part).toBe('b5');
  const undone = await call(canvasApi('second', 'edit'), {
    by:   'clio',
    does: 'undo',
    id:   's-back',
  });
  expect(undone.said).toMatchObject({ is: 'saved', part: 'b4' });
  const his = await call(canvasApi('second', 'edit'), {
    by:   'dima',
    does: 'undo',
    id:   's-his',
  });
  expect(his.said).toMatchObject({ is: 'refused', isEmpty: true });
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
  // his edits of this one lie under its old name, and what he did to the other is not done to it
  const undone = await call(canvasApi('taken', 'edit'), {
    by:   'dima',
    does: 'undo',
    id:   'taken-back',
  });
  expect(undone.said).toMatchObject({ is: 'refused' });
  expect(readFileSync(fileOf('taken'), 'utf8')).toContain('of this one');
});

/** edits and words of his on one drawing, each with an id of its own */
const hisOn = (name: string) => {
  let made = 0;

  return {
    edit: async (asked: object) => {
      const { said } = await call(canvasApi(name, 'edit'), {
        by: 'dima',
        id: `${ name }-e${ (made += 1) }`,
        ...asked,
      });
      expect(said).toMatchObject({ is: 'saved' });
    },
    say: async (spot: object) => {
      await call(canvasApi(name, 'comments'), {
        by:     'dima',
        writes: [
          { id: `${ name }-w${ (made += 1) }`, kind: 'open', spot, text: 'why' },
        ],
      });
    },
  };
};
const boxAt = (text: string, at: number[], more = {}) => ({
  does: 'add',
  kind: 'box',
  part: { at, size: [ 200, 80 ], text, ...more },
});

/** out by its left, or in */
const sized = (width: number) => ({
  does: 'resize',
  part: 's1',
  side: 'w',
  size: [ width, 600 ],
});

it('has each mark where it stood across a join, whatever was done under either name', async () => {
  await make('stood', 'frame');
  const { edit, say } = hisOn('stood');
  await edit({
    does: 'add',
    kind: 'section',
    part: { at: [ 400, 400 ], size: [ 800, 600 ], text: 'steps' },
  });
  await edit(boxAt('in it', [ 40, 80 ], { in: 's1' }));
  await edit(boxAt('beside it', [ 40, 400 ], { in: 's1' }));
  await say({ at: [ 700, 90 ], in: 's1' });
  await say({ at: [ 700, 500 ], in: 's1' });
  // the corner goes out, and then the part the second one held to goes
  await edit(sized(880));
  await edit({ does: 'delete', part: 'b2' });
  const before = await saidOn('stood');
  expect(before).toMatchObject([
    { spot: { in: 's1' } },
    { adrift: { part: 'b2' } },
  ]);
  const spots = (all: object[]) =>
    all.map((one) => {
      const { adrift, spot } = one as { adrift?: object; spot: object };

      return { adrift, spot };
    });

  git(fileOf('stood'), fileOf('stands'));
  await commentsOn('stands');
  expect(await joined('stands', 'stood')).toMatchObject({ comments: 2 });
  expect(spots(await saidOn('stands'))).toEqual(spots(before));

  // and once more, with the corner gone out under the new name before the join
  await hisOn('stands').edit(sized(920));
  const after = spots(await saidOn('stands'));
  expect(after).not.toEqual(spots(before));
  git(fileOf('stands'), fileOf('standing'));
  await commentsOn('standing');
  await hisOn('standing').edit(sized(880));
  await joined('standing', 'stands');
  expect(spots(await saidOn('standing'))).toEqual(spots(before));

  // a section that says something else is another one: the mark by the box in it goes with that, the other stands on the desk where it stood
  git(fileOf('standing'), fileOf('elsewhere'));
  writeFileSync(
    fileOf('elsewhere'),
    readFileSync(fileOf('elsewhere'), 'utf8').replace('steps', 'other steps'),
  );
  await commentsOn('elsewhere');
  await joined('elsewhere', 'standing');
  const [ first, second ] = spots(before) as { spot: { at: number[] } }[];
  const { at } = (
    (await call(canvasApi('elsewhere'))).said as {
      parts: { s1: { at: [number, number] } };
    }
  ).parts.s1;
  expect(spots(await saidOn('elsewhere'))).toEqual([
    first,
    {
      adrift: expect.objectContaining({ part: 'b2' }) as object,
      spot:   { at: second?.spot.at.map((one, axis) => one + (at[ axis ] ?? 0)) },
    },
  ]);
});

it('joins to a drawing he only drew on and called an agent for, and keeps a comment he took back off a stranger', async () => {
  await make('paid', 'frame');
  const { edit, say } = hisOn('paid');
  await edit(boxAt('pay by card', [ 0, 0 ]));
  await edit(boxAt('second', [ 0, 400 ]));
  await say({ part: 'b1' });
  await say({ part: 'b2' });
  const off = (is: 'remove' | 'restore', name: string) =>
    call(canvasApi(name, 'comments'), {
      by:     'dima',
      writes: [{ comment: 1, id: is, kind: is, saw: 0 }],
    });
  await off('remove', 'paid');
  git(fileOf('paid'), fileOf('pays'));
  writeFileSync(
    fileOf('pays'),
    readFileSync(fileOf('pays'), 'utf8').replace('pay by card', 'log out now'),
  );
  await commentsOn('pays');
  await hisOn('pays').edit(boxAt('drawn here', [ 0, 800 ]));
  await call(canvasApi('pays', 'send'), { key: 'drew' });
  expect(await joined('pays', 'paid')).toMatchObject({ name: 'paid' });
  const { said } = await call(canvasApi('pays', 'handovers'), { by: 'clio' });
  expect(said).toMatchObject({
    fresh: [
      { drawn: [ expect.stringContaining('drawn here') ], handover: 'drew' },
    ],
  });
  await off('restore', 'pays');
  expect(await saidOn('pays')).toMatchObject([
    { place: { is: 'moved' } },
    { place: { is: 'here' } },
  ]);
});

it('says of a part that was gone before the join that it is gone, whoever has its number now', async () => {
  await make('had', 'frame');
  const { edit, say } = hisOn('had');
  await edit(boxAt('one', [ 0, 0 ]));
  await edit(boxAt('two', [ 0, 400 ]));
  await say({ part: 'b2' });
  await say({ at: [ 300, 420 ] });
  await edit({ does: 'delete', part: 'b2' });
  git(fileOf('had'), fileOf('has'));
  // a hand gives the number again
  writeFileSync(
    fileOf('has'),
    readFileSync(fileOf('has'), 'utf8').replace('"b1"', '"b2"'),
  );
  await joined('has', 'had');
  expect(await saidOn('has')).toMatchObject([
    { place: { is: 'moved', why: 'its part is gone' } },
    { adrift: { part: 'b2', spoken: 'two' }, place: { is: 'here' } },
  ]);
});

it.each([
  [ 'one-copy', 'as they were drawn' ],
  [ 'first-copy', 'with a hand in the other one since' ],
])(
  'puts nothing said on one of two copies on what the other one drew under the same number: %s, %s',
  async (name, how) => {
    const copy = `${ name }-more`;
    await make(name, 'frame');
    const [ one, other ] = [ hisOn(name), hisOn(copy) ];
    await one.edit(boxAt(`in both of ${ name }`, [ 0, 0 ]));
    copyFileSync(fileOf(name), fileOf(copy));
    await commentsOn(copy);
    await other.edit(boxAt('of the other', [ 0, 400 ]));
    await one.edit(boxAt('of this one', [ 0, 400 ]));
    await one.say({ part: 'b2' });
    await one.say({ part: 'b1' });

    if (how.startsWith('with a hand')) {
      const text = readFileSync(fileOf(copy), 'utf8');
      writeFileSync(fileOf(copy), text.replace('200', '240'));
      await commentsOn(copy);
    }
    unlinkSync(fileOf(name));
    await joined(copy, name);
    expect(await saidOn(copy)).toMatchObject([
      { place: { is: 'moved' } },
      { place: { is: 'here' } },
    ]);
  },
);

it('counts a mark from the corner that this name knew of the section before', async () => {
  const section = {
    does: 'add',
    kind: 'section',
    part: { at: [ 400, 400 ], size: [ 800, 600 ], text: 'the corner' },
  };
  await make('corner', 'frame');
  const { edit, say } = hisOn('corner');
  await edit(section);
  copyFileSync(fileOf('corner'), fileOf('cornered'));
  await commentsOn('cornered');
  await hisOn('cornered').edit(sized(880));
  unlinkSync(fileOf('cornered'));
  await say({ at: [ 100, 100 ], in: 's1' });
  await edit(sized(960));
  const before = await saidOn('corner');
  expect(before).toMatchObject([{ spot: { at: [ 260, 100 ] } }]);
  git(fileOf('corner'), fileOf('cornered'));
  await commentsOn('cornered');
  await joined('cornered', 'corner');
  expect(await saidOn('cornered')).toMatchObject([
    { spot: { at: [ 260, 100 ] } },
  ]);
});

it('keeps a comment on the bare canvas across a join, also of a drawing once drawn anew', async () => {
  await drawnAndSaid('afresh', 'on afresh');
  unlinkSync(fileOf('afresh'));
  await make('afresh', 'frame');
  const { edit, say } = hisOn('afresh');
  await edit(boxAt('again', [ 0, 0 ]));
  await say({ at: [ 900, 900 ] });
  git(fileOf('afresh'), fileOf('newer'));
  await commentsOn('newer');
  await joined('newer', 'afresh');
  expect(await saidOn('newer')).toMatchObject([
    { place: { is: 'moved' } },
    { place: { is: 'here' }, spot: { at: [ 900, 900 ] } },
  ]);
});

it('takes nothing said under the old name while a join runs, and a join cut off by a death is done again', async () => {
  await drawnAndSaid('slow');
  await call(canvasApi('slow', 'comments'), {
    by:     'clio',
    writes: [{ comment: 1, id: 'answered', kind: 'reply', saw: 0, text: 'so' }],
  });
  git(fileOf('slow'), fileOf('slower'));
  await commentsOn('slower');
  const lying = join(root, 'data/canvases/frame/slow');
  const lines = readFileSync(join(lying, 'comments.jsonl'), 'utf8');
  const say = (id: string) =>
    call(canvasApi('slow', 'comments'), {
      by:     'dima',
      writes: [{ id, kind: 'open', spot: { at: [ 900, 900 ] }, text: id }],
    });
  const joining = joined('slower', 'slow');
  const answers: number[] = [];

  for (let nth = 0; nth < 40 && existsSync(lying); nth += 1)
    answers.push((await say(`nth-${ nth }`)).status);
  expect(await joining).toMatchObject({ name: 'slow' });
  // told to come again, or in before it began
  expect(answers).toContain(503);
  expect(await commentsOn('slower')).toBe(
    1 + answers.filter((status) => status === 200).length,
  );
  expect(existsSync(lying)).toBe(false);

  const had = await commentsOn('slower');
  const words = async () =>
    (await saidOn('slower')).map((one) => (one as { words: object[] }).words);
  const before = await words();
  mkdirSync(lying);
  writeFileSync(join(lying, 'comments.jsonl'), lines);
  expect(await joined('slower', 'slow')).toMatchObject({ comments: 1 });
  expect(await commentsOn('slower')).toBe(had);
  expect(await words()).toEqual(before);

  // he went on under both names before it was done again: nothing is mixed, and nothing is lost
  await call(canvasApi('slower', 'comments'), {
    by:     'dima',
    writes: [
      { id: 'here', kind: 'open', spot: { at: [ 0, 900 ] }, text: 'here' },
    ],
  });
  const [ opened = '{}' ] = lines.split('\n');
  const { at } = JSON.parse(opened) as { at: string };
  const there = { ...(JSON.parse(opened) as object), comment: 2, id: 'there' };
  const reply = { at, author: 'dima', kind: 'reply' };
  const more = [
    { ...there, text: 'there' },
    { ...reply, comment: 2, id: 'to-there', text: 'on it' },
    { ...reply, comment: 1, id: 'to-why', text: 'on why' },
  ].map((one) => JSON.stringify(one));
  mkdirSync(lying);
  writeFileSync(
    join(lying, 'comments.jsonl'),
    `${ [ lines.trimEnd(), ...more ].join('\n') }\n`,
  );
  expect(await joined('slower', 'slow')).toMatchObject({
    error: expect.stringContaining('something was said on slower') as string,
  });
  expect(await words()).toEqual([
    ...before,
    [ expect.objectContaining({ text: 'here' }) ],
  ]);
  expect(existsSync(lying)).toBe(true);
});

it('makes no new drawing under a name whose drawing goes by another now, and joins none that has no file', async () => {
  await drawnAndSaid('old', 'on old');
  git(fileOf('old'), fileOf('young'));
  const again = await call('/api/canvases', { name: 'old', repo: 'frame' });
  expect(again.said).toMatchObject({
    error: expect.stringMatching(
      /^old seems to be young now.* join old$/u,
    ) as string,
  });
  expect(existsSync(fileOf('old'))).toBe(false);
  // nor once he said something on it there
  await call(canvasApi('young', 'comments'), {
    by:     'dima',
    writes: [{ id: 'y', kind: 'open', spot: { part: 'b1' }, text: 'mine' }],
  });
  // and then nothing tells to join the two, which is refused
  expect(await lostFor('young')).toMatchObject([
    { isTooLate: true, name: 'old' },
  ]);
  expect(
    (await call('/api/canvases', { name: 'old', repo: 'frame' })).said,
  ).toMatchObject({
    error: expect.stringMatching(/take another name$/u) as string,
  });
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

it('joins nothing while the file holds no drawing, and all once it is mended', async () => {
  await drawnAndSaid('merged', 'in a merge');
  const text = readFileSync(fileOf('merged'), 'utf8');
  unlinkSync(fileOf('merged'));
  writeFileSync(fileOf('merges'), text.replace('{', '<<<<<<< HEAD\n{'));
  expect(await joined('merges', 'merged')).toMatchObject({
    error: expect.stringContaining('nothing is joined to it yet') as string,
  });
  writeFileSync(fileOf('merges'), text);
  await joined('merges', 'merged');
  expect(await saidOn('merges')).toMatchObject([{ place: { is: 'here' } }]);
});

it('tells an arrow with no words by the parts it runs between', async () => {
  await make('ways', 'frame');
  const { edit, say } = hisOn('ways');
  await edit(boxAt('cart', [ 0, 0 ]));
  await edit(boxAt('pay', [ 0, 400 ]));
  await edit(boxAt('done', [ 0, 800 ]));

  for (const [ from, to ] of [
    [ 'b1', 'b2' ],
    [ 'b1', 'b3' ],
  ])
    await edit({ does: 'add', kind: 'arrow', part: { from, to } });
  await say({ part: 'a1' });
  await say({ part: 'a2' });
  const text = readFileSync(fileOf('ways'), 'utf8');
  unlinkSync(fileOf('ways'));
  writeFileSync(fileOf('way'), text.replace('"pay"', '"log out"'));
  await joined('way', 'ways');
  expect(await saidOn('way')).toMatchObject([
    { place: { is: 'moved' } },
    { place: { is: 'here' } },
  ]);
});

it('brings all along to a repo where a new drawing of the name was refused before', async () => {
  await drawnAndSaid('later', 'on later');
  git(fileOf('later'), join(root, 'later'));
  const { status } = await call('/api/canvases', {
    draw: 'no line of any drawing',
    name: 'later',
    repo: 'bytes',
  });
  expect(status).toBe(400);
  git(join(root, 'later'), fileOf('later', 'bytes'));
  expect(await commentsOn('later')).toBe(1);
  const added = await boxOf('later', 'later-new', 'new');
  expect(added.said).toMatchObject({ part: 'b3' });
});

it('leaves a mark where it stood when its part went and he takes back a resize from before that', async () => {
  await make('stays', 'frame');
  const { edit, say } = hisOn('stays');
  await edit({
    does: 'add',
    kind: 'section',
    part: { at: [ 400, 400 ], size: [ 800, 600 ], text: 'the corner' },
  });
  await edit(boxAt('beside it', [ 500, 80 ], { in: 's1' }));
  await say({ at: [ 560, 100 ], in: 's1' });
  await edit(sized(900));
  const seen = await saidOn('stays');
  expect(seen).toMatchObject([{ spot: { at: [ 660, 100 ] } }]);
  // an agent that saw it, so its delete is no edit of his to take back
  const { said } = await call(canvasApi('stays'));
  const { parts } = said as { parts: Record<string, CanvasPart> };
  const deleted = await call(canvasApi('stays', 'edit'), {
    by:   'clio',
    does: 'delete',
    id:   'stays-gone',
    part: 'b1',
    saw:  readMarked(markedId(new Map(Object.entries(parts)), 'b1')).saw,
  });
  expect(deleted.said).toMatchObject({ is: 'saved' });
  expect(await saidOn('stays')).toMatchObject([
    { adrift: { part: 'b1' }, spot: { at: [ 660, 100 ] } },
  ]);
  await edit({ does: 'undo' });
  expect(await saidOn('stays')).toMatchObject([
    { adrift: { part: 'b1' }, spot: { at: [ 560, 100 ] } },
  ]);
});
