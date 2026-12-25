import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import type { CanvasEdit } from '../../wire/index.ts';
import { isPlaced } from '../../wire/index.ts';
import { readCanvas } from './canvas-file.ts';
import { createCanvasStore } from './canvas-store.ts';

/** what an agent's undo may do to the places dima gave by hand */

let root = '';
let file = '';
let count = 0;
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'vellum-writers-'));
  file = join(root, 'repo/map.canvas.json');
  mkdirSync(join(root, 'repo'));
});
afterEach(() => rmSync(root, { recursive: true }));

const write = (...lines: string[]) =>
  writeFileSync(file, [ '{', ...lines, '"version": 2', '}', '' ].join('\n'));
const now = () => readFileSync(file, 'utf8');
const canvas = () => {
  const read = readCanvas(now());
  if (read.is !== 'good') throw new Error(read.is);

  return read.canvas;
};
type Asked<E = CanvasEdit> = E extends CanvasEdit
  ? Omit<E, 'by' | 'id'>
  : never;
const by = async (who: string | undefined, asked: Asked) => {
  count += 1;
  const id = `e${ count }`;
  const store = createCanvasStore({ dir: join(root, 'store'), file });

  return {
    id,
    ...(await store.edit({ ...asked, by: who, id } as CanvasEdit)),
  };
};
const undo: Asked = { does: 'undo' };
const redo: Asked = { does: 'redo' };

it.each<[string, Asked[]]>([
  [
    'on the very spot where a layout put it',
    [{ at: [ 0, 0 ], does: 'move', part: 'b2' }],
  ],
  [
    'by a new size alone',
    [{ does: 'resize', part: 'b2', side: 'se', size: [ 280, 120 ] }],
  ],
  [
    'in a section that a layout moved',
    [{ at: [ 48, 64 ], does: 'move', in: 's2', part: 'b3' }],
  ],
])('takes no part away that he put there since: %s', async (_what, his) => {
  // as large as a layout makes them, so it gives each a place and nothing more
  write(
    '"b1": {"at":[0,0],"size":[120,52],"text":"one"},',
    '"b2": {"at":[600,0],"size":[120,52],"text":"two"},',
    '"b3": {"at":[36,56],"in":"s2","size":[120,52],"text":"in it"},',
    '"s2": {"at":[0,300],"size":[192,144],"text":"a section"},',
  );
  const { id } = await by('clio', { does: 'tidy' });
  const laid = canvas();
  const spot = laid.get('b2');

  for (const asked of his)
    expect(
      await by('dima', {
        ...asked,
        ...('at' in asked && asked.part === 'b2' && isPlaced(spot)
          ? { at: spot.at }
          : {}),
      } as Asked),
    ).toMatchObject({ is: 'saved' });
  const before = now();
  expect(await by('clio', undo)).toMatchObject({
    is:  'refused',
    why: expect.stringContaining(' was changed since') as string,
  });
  expect(now()).toBe(before);

  // with his own taken back hers can go too
  await by('dima', undo);
  expect(await by('clio', { does: 'undo', edit: id })).toMatchObject({
    is: 'saved',
  });
});

it.each<[string, Asked, string]>([
  [
    'added',
    { does: 'add', kind: 'box', part: { in: 's1', text: 'first box of it' } },
    'b2',
  ],
  [ 'moved in', { does: 'move', in: 's1', part: 'b1' }, 'b1' ],
])(
  'puts no part again into a section that he made too small for it: %s',
  async (_how, hers, part) => {
    write(
      '"b1": {"at":[600,0],"size":[160,52],"text":"one"},',
      '"s1": {"at":[0,0],"size":[80,60],"text":"s"},',
    );
    expect(await by('clio', hers)).toMatchObject({ is: 'saved' });
    const his = await by('dima', {
      does: 'add',
      kind: 'box',
      part: { at: [ 180, 60 ], in: 's1', size: [ 80, 40 ], text: 'x' },
    });
    expect(await by('clio', undo)).toMatchObject({ is: 'saved' });
    await by('dima', {
      does: 'delete',
      part: 'part' in his ? (his.part ?? '') : '',
    });
    await by('dima', {
      does: 'resize',
      part: 's1',
      side: 'se',
      size: [ 80, 60 ],
    });
    expect(await by('clio', redo)).toMatchObject({
      is:  'refused',
      why: expect.stringContaining(
        `s1 is too small for ${ part } since`,
      ) as string,
    });
  },
);

describe("an agent's undo beside what dima placed", () => {
  const drawing = (b2: string) => [
    '"b1": {"at":[0,0],"size":[120,52],"text":"one"},',
    `"b2": {"at":${ b2 },"size":[120,52],"text":"two"},`,
    '"b3": {"at":[36,56],"in":"s2","size":[120,52],"text":"in it"},',
    '"s2": {"at":[0,300],"size":[192,144],"text":"a section"},',
  ];
  const hisMove: Asked = { at: [ 48, 64 ], does: 'move', in: 's2', part: 'b3' };
  const saved = async (who: string, asked: Asked) => {
    const said = await by(who, asked);
    expect(said).toMatchObject({ is: 'saved' });

    return said.id;
  };

  it('goes once git put back all that it had changed', async () => {
    write(...drawing('[600,0]'));
    await saved('clio', { does: 'tidy' });
    const tidied = now();
    write(...drawing('[600,0]'));
    const store = createCanvasStore({ dir: join(root, 'store'), file });
    await store.read();
    writeFileSync(file, tidied);
    await store.read();
    await saved('clio', undo);
  });

  it('counts a place that he gave again by a redo, and none that he freed', async () => {
    write(...drawing('[600,0]'));
    await saved('dima', hisMove);
    await saved('dima', undo);
    const tidy = await saved('clio', { does: 'tidy' });
    await saved('dima', redo);
    expect(await by('clio', undo)).toMatchObject({
      is:  'refused',
      why: expect.stringContaining('b3 was changed since') as string,
    });
    await saved('dima', undo);
    const { at } = canvas().get('b2') as { at: [number, number] };
    await saved('dima', { at, does: 'move', part: 'b2' });
    await saved('dima', { does: 'free', part: 'b2' });
    await saved('clio', { does: 'undo', edit: tidy });
  });

  it('leaves the pin on a part that he put elsewhere', async () => {
    write(...drawing('[600,0]'));
    await saved('clio', { at: [ 600, 0 ], does: 'move', part: 'b2' });
    await saved('dima', { at: [ 700, 40 ], does: 'move', part: 'b2' });
    const before = now();
    expect(await by('clio', undo)).toMatchObject({ is: 'refused' });
    expect(now()).toBe(before);
  });

  const hersRound: Asked = { at: [ 0, 500 ], does: 'move', part: 's2' };
  const refusedFor = (id: string) => ({
    is:  'refused',
    why: expect.stringContaining(`${ id } was changed since`) as string,
  });

  it('counts a pin that he brought back, and none that he took off and gave back since', async () => {
    write(...drawing('[600,0]'));
    await saved('dima', hisMove);
    await saved('dima', { does: 'free', part: 'b3' });
    await saved('clio', hersRound);
    await saved('dima', undo);
    const before = now();
    expect(await by('clio', undo)).toMatchObject(refusedFor('b3'));
    expect(now()).toBe(before);

    const again = await saved('clio', { ...hersRound, at: [ 0, 800 ] } as Asked);
    await saved('dima', { does: 'free', part: 'b3' });
    await saved('dima', undo);
    await saved('clio', { does: 'undo', edit: again });
  });

  it('counts nothing that he took back, did again and took back once more', async () => {
    write(...drawing('[600,0]'));
    // pinned from before, so its pin tells nothing
    await saved('clio', { at: [ 36, 56 ], does: 'move', in: 's2', part: 'b3' });
    await saved('clio', hersRound);
    await saved('dima', hisMove);
    await saved('dima', undo);
    await saved('dima', redo);
    await saved('dima', undo);
    await saved('clio', undo);
  });

  it('counts nothing that git changed and put back, of a part no edit ever touched', async () => {
    write(...drawing('[600,0]'));
    const edit = await saved('clio', hersRound);
    const hers = now();
    const store = createCanvasStore({ dir: join(root, 'store'), file });
    const byGit = async (text: string) => {
      writeFileSync(file, text);
      await store.read();
    };
    const elsewhere = hers.replace('"at":[36,56]', '"at":[48,64]');
    expect(elsewhere).not.toBe(hers);
    await byGit(elsewhere);
    expect(await by('clio', { does: 'undo', edit })).toMatchObject(
      refusedFor('b3'),
    );
    await byGit(hers);
    await saved('clio', undo);
  });

  it('puts a part again into a section that was only moved', async () => {
    write(
      '"b1": {"at":[600,0],"size":[160,52],"text":"one"},',
      '"s1": {"at":[0,0],"size":[80,60],"text":"s"},',
    );
    await saved('clio', { at: [ -4, 20 ], does: 'move', in: 's1', part: 'b1' });
    await saved('clio', undo);
    await saved('dima', { at: [ 0, 200 ], does: 'move', part: 's1' });
    await saved('clio', redo);
  });
});
