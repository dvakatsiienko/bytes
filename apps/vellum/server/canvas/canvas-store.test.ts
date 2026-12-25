import {
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  utimesSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { beforeEach, expect, it } from 'vitest';

import { ownMark } from '../../layout/index.ts';
import { placeOf } from '../../wire/index.ts';
import type { Canvas, CanvasEdit, CanvasPart } from '../../wire/index.ts';
import { openCanvasComments } from './canvas-comments.ts';
import { readCanvas, textOf } from './canvas-file.ts';
import { createCanvasStore } from './canvas-store.ts';
import type { Step } from './canvas-store.ts';

/** what a server's death leaves is all on disk, so one that stops at a step and is made anew stands for it; real kills: `canvas-kills.mjs` */

let root = '';
let file = '';
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'vellum-canvas-'));
  mkdirSync(join(root, 'repo'));
  file = join(root, 'repo/map.canvas.json');
  write(box('b1'));
});

const open = (onStep?: (step: Step) => void) =>
  createCanvasStore({ dir: join(root, 'store/map'), file, onStep });
const dyingAt = (at: Step) =>
  open((step) => {
    if (step === at) throw new Error('killed');
  });
const box = (id: string, text = id) =>
  `"${ id }": {"at":[0,0],"size":[240,72],"text":"${ text }"},`;
const textWith = (...lines: string[]) =>
  [ '{', ...lines, '"version": 1', '}', '' ].join('\n');
const write = (...lines: string[]) => writeFileSync(file, textWith(...lines));
const now = () => readFileSync(file, 'utf8');
const texts = () => {
  const read = readCanvas(now());

  return read.is === 'good'
    ? [ ...read.canvas ].map(([ id, { text }]) => `${ id } ${ text }`)
    : read.is;
};
const add = (id: string): CanvasEdit => ({
  does: 'add',
  id,
  kind: 'box',
  part: { at: [ 0, 0 ], size: [ 240, 72 ], text: id },
});

it.each<Step>([
  'after the log',
  'before the swap',
  'after the swap',
  'after the mark',
])('has an edit once, by its first number, after a death %s', async (step) => {
  await expect(dyingAt(step).edit(add('new'))).rejects.toThrow('killed');
  const store = open();
  await store.start();
  expect(texts()).toEqual([ 'b1 b1', 'b2 new' ]);
  expect(await store.edit(add('new'))).toEqual({
    also: [],
    edit: 'new',
    is:   'saved',
    part: 'b2',
  });
  expect(texts()).toEqual([ 'b1 b1', 'b2 new' ]);
  expect(readdirSync(join(root, 'repo'))).toEqual([ 'map.canvas.json' ]);
});

it('puts the edit on top of what a checkout brought between the look and the swap', async () => {
  let isOut = false;
  const store = open((step) => {
    if (step !== 'before the swap' || isOut) return;
    isOut = true;
    write(box('b1', 'theirs'), box('b2', 'theirs too'));
  });
  // b2 is taken by then, so it gets another number and overwrites nobody
  expect(await store.edit(add('mine'))).toMatchObject({ part: 'b3' });
  expect(texts()).toEqual([ 'b1 theirs', 'b2 theirs too', 'b3 mine' ]);
});

it('never puts a saved edit back, nor gives its number again, after a checkout to before it', async () => {
  const before = now();
  await open().edit(add('first'));
  writeFileSync(file, before);
  const store = open();
  await store.start();
  expect(now()).toBe(before);
  expect(await store.edit(add('second'))).toMatchObject({ part: 'b3' });
  expect(texts()).toEqual([ 'b1 b1', 'b3 second' ]);
});

it('never gives the number of a part that only a hand or a parts file put there, once it is gone', async () => {
  write(box('b1'), box('b2'));
  const store = open();
  await store.read();
  // one drawn in its place is another drawing, with no edit made on either, until git brings the first back
  rmSync(file);
  await store.create();
  expect((await store.read()).drawing).toBe(1);
  write(box('b1'));
  expect((await store.read()).drawing).toBe(0);
  expect(await store.edit(add('mine'))).toMatchObject({ part: 'b3' });
  await store.edit({ does: 'delete', id: 'gone', part: 'b3' });
  // deleted to be drawn anew
  rmSync(file);
  await open().create((highest) => {
    expect(highest).toEqual({ box: 3 });

    return new Map();
  });
  // the old drawing's edits are none of the new one's
  expect(await open().edit(add('mine'))).toMatchObject({ is: 'refused' });
  expect(await open().edit({ does: 'undo', id: 'back' })).toMatchObject({
    is: 'refused',
  });

  // git brings the first back, a part is deleted there, and git takes it away again
  write(box('b4'));
  await open().read();
  const newer = now();
  write(box('b1'), box('b2'));
  await open().edit({ does: 'delete', id: 'there', part: 'b1' });
  const older = now();
  write(box('b4'));
  expect(now()).toBe(newer);

  for (const edit of [ undefined, 'there' ])
    expect(
      await open().edit({ does: 'undo', edit, id: `here-${ edit }` }),
    ).toMatchObject({ is: 'refused' });
  expect(now()).toBe(newer);
  writeFileSync(file, older);
  expect(await open().edit({ does: 'undo', id: 'there-again' })).toMatchObject({
    is: 'saved',
  });

  // the last part that tells which drawing it is goes, and comes back, a new one beside it or not
  for (const [ index, beside ] of [ false, true ].entries()) {
    write(box('b1'));
    if (beside) await open().edit(add(`beside-${ index }`));
    await open().edit({ does: 'delete', id: `last-${ index }`, part: 'b1' });
    expect(
      await open().edit({ does: 'undo', id: `last-back-${ index }` }),
    ).toMatchObject({ is: 'saved', part: 'b1' });
  }

  // and a part moved on the other drawing, or back there by an undo, says nothing of where it belongs
  write(box('b1'));
  await open().edit({ does: 'delete', id: 'sole', part: 'b1' });
  write(box('b4'));
  await open().edit({ at: [ 40, 40 ], does: 'move', id: 'b4-on', part: 'b4' });

  expect(
    await open().edit({ does: 'undo', edit: 'sole', id: 'sole-back' }),
  ).toMatchObject({ is: 'refused' });
  expect(await open().edit({ does: 'undo', id: 'b4-off' })).toMatchObject({
    is:   'saved',
    part: 'b4',
  });
  await open().edit({ does: 'delete', id: 'b4-gone', part: 'b4' });
  expect(await open().edit({ does: 'undo', id: 'b4-back' })).toMatchObject({
    is: 'saved',
  });
  expect(await open().edit({ does: 'undo', id: 'too-far' })).toMatchObject({
    is: 'refused',
  });
});

it('gives back the last delete, once, also after a restart', async () => {
  write(box('b1'), box('b2'), '"a1": {"from":"b1","to":"b2"},');
  const store = open();
  await store.edit({ does: 'delete', id: 'gone', part: 'b2' });
  expect(await open().edit({ does: 'undo', id: 'back' })).toMatchObject({
    also: [ 'a1' ],
    part: 'b2',
  });
  expect(texts()).toEqual([ 'b1 b1', 'b2 b2', 'a1 undefined' ].toSorted());
  expect(await store.edit({ does: 'undo', id: 'again' })).toEqual({
    is:      'refused',
    isEmpty: true,
    why:     'there is no edit of an agent with no name left to undo',
  });
  expect(await store.edit({ does: 'undo', edit: 'gone', id: 'named' })).toEqual(
    { is: 'refused', why: 'gone was undone already' },
  );
});

it.each([
  [ 'broken', '{ "b1": <<<<<<<', 'broken' ],
  [ 'empty', '', 'empty' ],
  [ 'newer', '{ "version": 3 }', 'version 3' ],
  [ 'of other bytes', Buffer.from([ 0x7b, 0xff, 0x7d ]), 'utf-8' ],
])(
  'writes no byte into a file that is %s, and says so',
  async (what, held, why) => {
    writeFileSync(file, held);
    const said = await open().edit(add('new'));
    expect(said).toMatchObject({
      // a merge may end, and nobody mends a file of a newer vellum
      is:  what === 'newer' ? 'refused' : 'not now',
      why: expect.stringContaining(why) as string,
    });
    expect(readFileSync(file)).toEqual(Buffer.from(held));

    // and the page keeps the last good one, which names an arrow that ends on nothing
    write(box('b1'), '"a1": {"from":"b1","to":"b7"},');
    await open().read();
    writeFileSync(file, held);
    const { drawn, loose, why: slip } = await open().read();
    expect([ slip?.includes(why), drawn?.size, loose ]).toEqual([
      true,
      2,
      [{ id: 'a1', lost: 'b7' }],
    ]);
  },
);

it('makes no file that is gone, and tells what it can of an edit a death cut off', async () => {
  await expect(dyingAt('before the swap').edit(add('cut'))).rejects.toThrow();
  const before = now();
  rmSync(file);
  const store = open();
  await store.start();
  expect(await store.edit(add('new'))).toMatchObject({ is: 'not now' });
  expect(await store.edit(add('cut'))).toMatchObject({ is: 'unknown' });
  expect(readdirSync(join(root, 'repo'))).toEqual([]);
  writeFileSync(file, before);
  expect(await store.edit(add('cut'))).toMatchObject({ is: 'saved' });
  expect(texts()).toEqual([ 'b1 b1', 'b2 cut' ]);
  // the one that was told «not now» was not done behind its writer's back, and is done once when it is sent again
  expect(await store.edit(add('new'))).toMatchObject({ is: 'saved' });
  expect(await store.edit(add('new'))).toMatchObject({ part: 'b3' });
  expect(texts()).toEqual([ 'b1 b1', 'b2 cut', 'b3 new' ]);
});

it('does an edit that a broken file stopped in the middle once, when it is sent again after another', async () => {
  const whole = now();
  const store = open((step) => {
    if (step === 'after the log') writeFileSync(file, '{ "b1": <<<<<<<');
  });
  const change: CanvasEdit = {
    by:   'clio',
    does: 'change',
    id:   'late',
    part: 'b1',
    set:  { text: 'clio' },
  };
  expect(await store.edit(change)).toMatchObject({ is: 'not now' });
  writeFileSync(file, whole);
  await open().start();
  expect(now()).toBe(whole);
  await open().edit({ ...add('between'), by: 'clio' });
  expect(await open().edit(change)).toMatchObject({ is: 'saved' });
  expect(await open().edit(change)).toMatchObject({ is: 'saved' });
  expect(texts()).toEqual([ 'b1 clio', 'b2 between' ]);
  // it is the last one of its writer
  await open().edit({ by: 'clio', does: 'undo', id: 'back' });
  expect(texts()).toEqual([ 'b1 b1', 'b2 between' ]);
});

it('draws a newer file as far as it can be read, and not what was there before', async () => {
  write(box('b1'));
  await open().read();
  writeFileSync(file, `{ ${ box('b2') } "later": 1, "version": 3 }`);
  expect((await open().read()).isLast).toBe(true);
  writeFileSync(file, `{ ${ box('b2') } "version": 3 }`);
  const { drawn, isLast } = await open().read();
  expect([[ ...(drawn?.keys() ?? []) ], isLast ]).toEqual([[ 'b2' ], false ]);
});

it('waits for a file that is being written this moment', async () => {
  const whole = now();
  writeFileSync(file, '');
  setTimeout(() => writeFileSync(file, whole), 80);
  expect(await open().edit(add('new'))).toMatchObject({ is: 'saved' });
});

it('gives back a drawing a checkout wiped, and what stood there since', async () => {
  const store = open();
  await store.edit(add('drawn'));
  const drawn = now();
  write(box('b1', 'other branch'));
  await store.read();
  const [ kept ] = await store.versions();
  expect(kept?.text).toBe(drawn);
  expect(await store.giveBack(kept?.name ?? '')).toEqual({ parts: 2 });
  expect(now()).toBe(drawn);
  expect((await store.versions())[ 0 ]?.text).toContain('other branch');

  // bytes no text holds can't be kept, so they are not written over
  const bytes = Buffer.from([ 0x7b, 0xe9, 0x7d ]);
  writeFileSync(file, bytes);
  expect(await store.giveBack('last')).toHaveProperty('refused');
  expect(readFileSync(file)).toEqual(bytes);

  // a branch without it, and git takes the empty folder too: it is there to give back all the same
  rmSync(dirname(file), { recursive: true });
  expect(await store.giveBack('last')).toEqual({ parts: 2 });
  expect(now()).toBe(drawn);
});

it('knows a part that is gone by the words it had last, whoever took it away', async () => {
  const store = open();
  const onceThere = async (id: string) =>
    (await store.onceThere([ id ])).get(id)?.part;
  const known = async () => (await onceThere('b2'))?.text;
  const byGit = async (...lines: string[]) => {
    write(box('b1'), ...lines);
    await store.read();
  };
  await byGit(box('b2', 'first'));
  await store.edit({
    does: 'change',
    id:   'reworded',
    part: 'b2',
    set:  { text: 'by an edit' },
  });
  await store.edit({ does: 'delete', id: 'gone', part: 'b2' });
  expect(await known()).toBe('by an edit');
  await byGit(box('b2', 'by git'));
  await byGit();
  expect(await known()).toBe('by git');
  expect(await onceThere('b3')).toBeUndefined();
  // of one so long gone that no drawing is kept with it, its number alone is known
  writeFileSync(join(root, 'store/map/highest-ids'), 'b5');
  expect(await onceThere('b5')).toMatchObject({ text: '' });
});

it('knows the words of a part that a hand changed right before an edit took it away', async () => {
  write(box('b2', 'old'));
  const store = open();
  await store.read();
  write(box('b2', 'new'));
  await store.edit({ by: 'dima', does: 'delete', id: 'gone', part: 'b2' });
  const at = readFileSync(join(root, 'store/map/edits.jsonl'), 'utf8')
    .split('\n')
    .flatMap((line) =>
      line.includes('"does"') ? [ JSON.parse(line).at ] : [],
    )[ 0 ];
  // put away in the same millisecond, which a file's time has parts of
  const time = (Date.parse(at) + 0.7) / 1000;
  utimesSync(join(root, 'store/map/kept/1.canvas.json'), time, time);
  utimesSync(join(root, 'store/map/last.canvas.json'), time, time);
  expect((await store.onceThere([ 'b2' ])).get('b2')?.part.text).toBe('new');
});

it('goes through no link that comes in the middle of a read or an edit', async () => {
  write(box('b1'));
  await open().read();
  write(box('b1', 'outside'));
  const linked = (isLink: () => boolean, onStep?: (step: Step) => void) =>
    createCanvasStore({ dir: join(root, 'store/map'), file, isLink, onStep });

  // it came while the file was read
  let looks = 0;
  const { drawn, why } = await linked(() => (looks += 1) > 1).read();
  expect([ drawn?.get('b1')?.text, why ]).toEqual([
    'b1',
    expect.stringContaining('link') as string,
  ]);

  // at any look an edit takes, up to the one right before the new text is in its place
  for (let at = 1; at <= 6; at += 1) {
    let asked = 0;
    let isWritten = false;
    const store = linked(
      () => (asked += 1) >= at,
      (step) => {
        // the new text stands beside the file now, and the link was not there yet
        if (step === 'before the swap') isWritten = asked >= at;
      },
    );
    expect(await store.edit(add(`at-${ at }`))).toMatchObject({ is: 'refused' });
    expect([ texts(), isWritten ]).toEqual([[ 'b1 outside' ], false ]);
  }

  const after = (looks: number) => {
    let asked = 0;

    return () => (asked += 1) > looks;
  };

  const [ kept ] = await open().versions();
  expect(kept?.text).toContain('"b1"');

  for (const looks of [ 2, 3 ])
    expect(
      await linked(after(looks)).giveBack(kept?.name ?? ''),
    ).toHaveProperty('refused');
  expect(texts()).toEqual([ 'b1 outside' ]);
  rmSync(file);

  for (const looks of [ 0, 1 ])
    expect(await linked(after(looks)).create()).toBe(false);
  expect(readdirSync(join(root, 'repo'))).toEqual([]);
});

it('keeps twenty drawings, none twice', async () => {
  const store = open();

  for (let turn = 1; turn <= 25; turn += 1) {
    write(box('b1', String(turn)));
    await store.read();
  }

  for (const back of [ '20', 'now' ]) {
    write(box('b1', back));
    await store.read();
  }
  const kept = (await store.versions()).map(({ text }) => text);
  expect([ kept.length, new Set(kept).size ]).toEqual([ 20, 20 ]);
});

it.each([
  [
    'a number past the last',
    [ '"b999999999": {"at":[400,0],"size":[240,72],"text":"b"},' ],
    'box n: new',
  ],
  [
    'a section too deep',
    Array.from(
      { length: 99 },
      (_, index) =>
        `"s${ index + 2 }": {"at":[0,0],"in":"s${ index + 1 }","size":[240,72],"text":"in"},`,
    ),
    'section n: new\n  box m: in it',
  ],
])(
  'refuses an edit whose file it could not read again: %s',
  async (_what, more, draw) => {
    const level = more.length > 1 ? 's100' : 's1';
    write(
      `"s1": {"at":[0,0],"size":[240,72],"text":"top"${ level === 's1' ? ',"level":true' : '' }},`,
      ...more.map((line) =>
        line.startsWith('"s100"')
          ? line.replace('"size"', '"level":true,"size"')
          : line,
      ),
    );
    const before = now();
    expect(
      await open().edit({ does: 'dig', draw, id: 'dig', part: level }),
    ).toMatchObject({
      is:  'refused',
      why: expect.stringContaining('could not be read again') as string,
    });
    expect(now()).toBe(before);
  },
);

it('tells each of two digs the ids of its own names, and the same again when one is sent twice', async () => {
  write(
    '"s1": {"at":[0,0],"level":true,"size":[240,72],"text":"one"},',
    '"s2": {"at":[400,0],"level":true,"size":[240,72],"text":"two"},',
  );
  const store = open();
  const dig = (part: string, name: string) =>
    store.edit({ does: 'dig', draw: `box ${ name }: ${ name }`, id: name, part });
  const both = await Promise.all([ dig('s1', 'list'), dig('s2', 'other') ]);
  const dug = [
    { left: [], made: [{ id: 'b1', name: 'list' }] },
    { left: [], made: [{ id: 'b2', name: 'other' }] },
  ];
  expect(both).toMatchObject(dug.map((one) => ({ dug: one })));
  expect(
    await open().edit({
      does: 'dig',
      draw: 'box list: list',
      id:   'list',
      part: 's1',
    }),
  ).toMatchObject({ dug: dug[ 0 ] });
});

it('refuses an id that stands for another edit', async () => {
  const store = open();
  await store.edit(add('one'));
  expect(
    await store.edit({ does: 'delete', id: 'one', part: 'b1' }),
  ).toMatchObject({ is: 'refused' });
  expect(texts()).toHaveLength(2);
});

it('writes a file the way the next edit leaves it alone', async () => {
  await open().edit(add('new'));
  const read = readCanvas(now());
  expect(read.is === 'good' && textOf(read.canvas)).toBe(now());
});

it('gives back an arrow that had lost its other end before the delete', async () => {
  write('"a1": {"from":"b1","to":"b9"},', box('b1'));
  const before = now();
  const store = open();
  await store.edit({ does: 'delete', id: 'gone', part: 'b1' });
  expect(await store.edit({ does: 'undo', id: 'back' })).toMatchObject({
    is: 'saved',
  });
  expect(now()).toBe(before);
});

it('keeps a drawing that was wiped before anybody read it, and names a line of its log nobody can read', async () => {
  const drawn = now();
  await open().start();
  write(box('b1', 'wiped'));
  expect((await open().versions()).map(({ text }) => text)).toEqual([ drawn ]);
  const log = join(root, 'store/map/edits.jsonl');
  writeFileSync(log, '{"kind":"edit","asked":\n');
  expect((await open().read()).broken).toEqual([ 'edits.jsonl line 1' ]);
});

it('takes his own steps back one by one, past a part he moved after a resize', async () => {
  write(
    '"b1": {"at":[60,80],"in":"s1","size":[120,52],"text":"one"},',
    '"s1": {"at":[400,400],"size":[600,300],"text":"shop"},',
  );
  const store = open();
  const parts = async () => (await store.read()).drawn as Canvas;
  const states = [ await parts() ];
  const steps = [
    { at: [ -20, 80 ], does: 'move', in: 's1', part: 'b1' },
    { does: 'resize', part: 's1', side: 'w', size: [ 700, 300 ] },
    { at: [ 200, 80 ], does: 'move', in: 's1', part: 'b1' },
    { does: 'resize', part: 's1', side: 'e', size: [ 1000, 300 ] },
    { at: [ 800, 80 ], does: 'move', in: 's1', part: 'b1' },
    { does: 'resize', part: 's1', side: 'e', size: [ 1200, 300 ] },
    { does: 'resize', part: 's1', side: 'nw', size: [ 1160, 280 ] },
  ];

  for (const [ index, step ] of steps.entries()) {
    const landed = await store.edit({
      by: 'dima',
      id: `step-${ index }`,
      ...step,
    } as CanvasEdit);
    expect(landed.is).toBe('saved');
    states.push(await parts());
  }

  const back = states.keys().toArray().toReversed().slice(1);

  for (const [ does, order ] of [
    [ 'undo', back ],
    [ 'redo', states.keys().toArray().slice(1) ],
    [ 'undo', back ],
  ] as const)
    for (const index of order) {
      const landed = await store.edit({
        by: 'dima',
        does,
        id: `${ does }-${ Math.random() }`.replace('.', ''),
      });
      expect(landed.is).toBe('saved');
      expect(await parts()).toEqual(states[ index ]);
    }
});

it('tries a step again with a hand’s part out of its way, and goes past it when that one stays', async () => {
  write(
    '"b1": {"at":[36,56],"in":"s2","size":[300,72],"text":"in"},',
    '"b2": {"at":[900,300],"size":[120,52],"text":"two"},',
    '"b5": {"at":[900,900],"size":[120,52],"text":"five"},',
    '"s2": {"at":[0,300],"size":[400,200],"text":"shop"},',
  );
  const store = open();
  let count = 0;
  const edit = async (by: string, asked: object) => {
    count += 1;

    return store.edit({ by, id: `e${ count }`, ...asked } as CanvasEdit);
  };
  const undo = { does: 'undo' };
  const inWay = {
    is:  'refused',
    why: expect.stringMatching(/b2, or free it$/u) as string,
  };
  await edit('dima', { at: [ 900, 1000 ], does: 'move', part: 'b5' });
  const level = { does: 'change', part: 's2', set: { level: true } };
  await edit('dima', level);
  await edit('clio', { at: [ 280, 300 ], does: 'move', part: 'b2' });
  expect(await edit('dima', undo)).toMatchObject(inWay);
  await edit('clio', { at: [ 900, 300 ], does: 'move', part: 'b2' });
  expect(await edit('dima', undo)).toMatchObject({ is: 'saved', part: 's2' });

  await edit('dima', level);
  await edit('clio', { at: [ 280, 300 ], does: 'move', part: 'b2' });
  expect(await edit('dima', undo)).toMatchObject(inWay);
  expect(await edit('dima', undo)).toMatchObject({
    is:  'refused',
    why: expect.stringContaining('the next undo goes past it') as string,
  });
  expect(await edit('dima', undo)).toMatchObject({ is: 'saved', part: 'b5' });
});

it.each<[string, string[], object[], Record<string, object | undefined>]>([
  [
    'does it again as it was, out of a section that is full',
    [
      '"b1": {"at":[36,56],"in":"s2","size":[120,52],"text":"one"},',
      '"b2": {"at":[36,156],"in":"s2","size":[120,52],"text":"two"},',
      '"s1": {"at":[0,0],"size":[60,40],"text":"later"},',
      '"s2": {"at":[100,0],"size":[400,300],"text":"full"},',
    ],
    [
      { does: 'move', in: 's1', part: 'b1' },
      { does: 'undo' },
      { does: 'redo' },
    ],
    {
      b1: { in: 's1' },
      s1: { size: [ 192, 144 ] },
      s2: { at: [ 232, 0 ] },
    },
  ],
  [
    'takes the box away alone once one that made room was moved',
    [
      '"b2": {"at":[80,0],"size":[120,52],"text":"two"},',
      '"s1": {"at":[0,0],"size":[60,40],"text":"later"},',
    ],
    [
      { does: 'add', kind: 'box', part: { in: 's1', text: 'first' } },
      { at: [ 1000, 0 ], by: 'dima', does: 'move', part: 'b2' },
      { does: 'undo' },
    ],
    { b2: { at: [ 1000, 0 ] }, b3: undefined, s1: { size: [ 192, 144 ] } },
  ],
  [
    'leaves a box where he put it in one that made room',
    [
      '"s1": {"at":[0,0],"size":[60,40],"text":"later"},',
      '"s2": {"at":[80,0],"size":[300,200],"text":"two"},',
    ],
    [
      { does: 'add', kind: 'box', part: { in: 's1', text: 'first' } },
      {
        by:   'dima',
        does: 'add',
        kind: 'box',
        part: { at: [ 36, 56 ], in: 's2', text: 'his' },
      },
      { does: 'undo' },
    ],
    { b1: undefined, b2: { at: [ 36, 56 ] }, s2: { at: [ 212, 0 ] } },
  ],
  [
    'leaves the section around as large as a box he put there needs',
    [
      '"s1": {"at":[36,56],"in":"s9","size":[60,40],"text":"later"},',
      '"s9": {"at":[0,0],"size":[140,132],"text":"out"},',
    ],
    [
      { does: 'add', kind: 'box', part: { in: 's1', text: 'first' } },
      {
        by:   'dima',
        does: 'add',
        kind: 'box',
        part: { at: [ 236, 56 ], in: 's9', text: 'his' },
      },
      { does: 'undo' },
    ],
    { b1: undefined, s1: { size: [ 192, 144 ] }, s9: { size: [ 272, 236 ] } },
  ],
])(
  'of a first box in an empty section: %s',
  async (_what, lines, edits, left) => {
    write(...lines);
    const store = open();

    for (const [ index, asked ] of edits.entries())
      expect(
        await store.edit({
          by: 'clio',
          id: `e${ index }`,
          ...asked,
        } as unknown as CanvasEdit),
      ).toMatchObject({ is: 'saved' });
    const is = Object.fromEntries((await store.read()).drawn as Canvas);

    for (const [ id, part ] of Object.entries(left))
      if (part) expect(is[ id ]).toMatchObject(part);
      else expect(is).not.toHaveProperty(id);
  },
);

it('says what lies on the old place of a first box, and leaves it where it is', async () => {
  write(
    '"b1": {"at":[80,0],"size":[120,52],"text":"one"},',
    '"b2": {"at":[240,0],"size":[120,52],"text":"two"},',
    '"s1": {"at":[0,0],"size":[60,40],"text":"later"},',
  );
  const store = open();
  await store.edit({
    by:   'clio',
    does: 'move',
    id:   'in',
    in:   's1',
    part: 'b1',
  });
  await store.edit({
    at:   [ 800, 0 ],
    by:   'dima',
    does: 'move',
    id:   'his',
    part: 'b2',
  });
  expect(
    await store.edit({ by: 'clio', does: 'undo', id: 'back' }),
  ).toMatchObject({
    is:  'refused',
    why: expect.stringContaining(
      's1 made room for b1 and lies on its old place',
    ) as string,
  });
  expect((await store.read()).drawn?.get('b1')).toMatchObject({ in: 's1' });
});

it('takes back his resize alone, with an agent at work in the section since', async () => {
  write(
    '"b1": {"at":[60,80],"in":"s1","size":[120,52],"text":"one"},',
    '"s1": {"at":[400,400],"size":[400,300],"text":"shop"},',
  );
  const store = open();
  const parts = async () => (await store.read()).drawn as Canvas;
  const land = async (asked: object) => {
    const landed = await store.edit({
      id: `e${ Math.random() }`.replace('.', ''),
      ...asked,
    } as CanvasEdit);
    expect(landed).toMatchObject({ is: 'saved' });
  };
  await land({
    by:   'dima',
    does: 'resize',
    part: 's1',
    side: 'nw',
    size: [ 500, 400 ],
  });
  const { drawn = new Map(), placedByDima } = await store.read();
  expect(placedByDima).toEqual([ 's1' ]);
  expect(placeOf(drawn, 'b1')).toEqual([ 460, 480 ]);
  await land({
    at:   [ 200, 300 ],
    by:   'clio',
    does: 'move',
    part: 'b1',
    saw:  ownMark('b1', drawn.get('b1') as CanvasPart),
  });
  await land({
    by:   'clio',
    does: 'add',
    kind: 'box',
    part: { at: [ 340, 120 ], in: 's1', size: [ 120, 52 ], text: 'two' },
  });
  const was = await parts();
  await land({ by: 'dima', does: 'undo' });
  const is = await parts();
  expect(is.get('s1')).toEqual({
    at:   [ 400, 400 ],
    size: [ 400, 300 ],
    text: 'shop',
  });

  for (const id of [ 'b1', 'b2' ])
    expect(placeOf(is, id)).toEqual(placeOf(was, id));
  await land({ by: 'dima', does: 'redo' });
  expect(await parts()).toEqual(was);
  // her own last edit is hers still
  await land({ by: 'clio', does: 'undo' });
  expect((await parts()).has('b2')).toBe(false);
});

it('takes no picture any more once its folder goes elsewhere', async () => {
  const said = mkdtempSync(join(tmpdir(), 'vellum-moves-'));
  const { letGo, pictures } = openCanvasComments(
    join(said, 'comments.jsonl'),
    () => Promise.reject(new Error('nobody asks for the drawing')),
    () => Promise.resolve(new Map()),
    () => Promise.reject(new Error('nor for what he drew')),
  );
  await letGo();
  await expect(
    pictures.save('p.png', Buffer.from('no matter')),
  ).rejects.toThrow('send it again');
  expect(readdirSync(said)).toEqual([]);
});
