import {
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import type { BlueprintEdit } from '../../wire/index.ts';
import { isPlaced } from '../../wire/index.ts';
import { readBlueprint } from './blueprint-file.ts';
import { createBlueprintStore } from './blueprint-store.ts';

/** what an agent's undo may do to the places dima gave by hand */

let root = '';
let file = '';
let count = 0;
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'vellum-writers-'));
  file = join(root, 'repo/map.blueprint.json');
  mkdirSync(join(root, 'repo'));
});
afterEach(() => rmSync(root, { recursive: true }));

const write = (...lines: string[]) =>
  writeFileSync(file, [ '{', ...lines, '"version": 2', '}', '' ].join('\n'));
const now = () => readFileSync(file, 'utf8');
const blueprint = () => {
  const read = readBlueprint(now());
  if (read.is !== 'good') throw new Error(read.is);

  return read.blueprint;
};
type Asked<E = BlueprintEdit> = E extends BlueprintEdit
  ? Omit<E, 'by' | 'id'>
  : never;
const by = async (who: string | undefined, asked: Asked) => {
  count += 1;
  const id = `e${ count }`;
  const store = createBlueprintStore({ dir: join(root, 'store'), file });

  return {
    id,
    ...(await store.edit({ ...asked, by: who, id } as BlueprintEdit)),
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
  const laid = blueprint();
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
    const store = createBlueprintStore({ dir: join(root, 'store'), file });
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
    const { at } = blueprint().get('b2') as { at: [number, number] };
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

  const byGit = async (change: (text: string) => string) => {
    const store = createBlueprintStore({ dir: join(root, 'store'), file });
    await store.read();
    const text = change(now());
    expect(text).not.toBe(now());
    writeFileSync(file, text);
    await store.read();
  };
  it('counts nothing that git changed and put back, of a part no edit ever touched', async () => {
    write(...drawing('[600,0]'));
    const edit = await saved('clio', hersRound);
    await byGit((text) => text.replace('"at":[36,56]', '"at":[48,64]'));
    expect(await by('clio', { does: 'undo', edit })).toMatchObject(
      refusedFor('b3'),
    );
    await byGit((text) => text.replace('"at":[48,64]', '"at":[36,56]'));
    await saved('clio', undo);
  });

  it.each([ 'unpinned', 'pinned there' ])(
    'counts nothing of his that git took away again: %s',
    async (how) => {
      write(...drawing('[600,0]'));
      if (how === 'pinned there')
        await saved('clio', {
          at:   [ 36, 56 ],
          does: 'move',
          in:   's2',
          part: 'b3',
        });
      await saved('clio', hersRound);
      const hers = now();
      await saved('dima', hisMove);
      await byGit(() => hers);
      await saved('clio', undo);
    },
  );

  const small = [
    '"b1": {"at":[600,0],"size":[160,52],"text":"one"},',
    '"s1": {"at":[0,0],"size":[80,60],"text":"s"},',
  ];
  it.each([ 'dima', 'git' ])(
    'puts a part again into a section that was only moved, by %s',
    async (who) => {
      write(...small);
      await saved('clio', { at: [ -4, 20 ], does: 'move', in: 's1', part: 'b1' });
      await saved('clio', undo);
      if (who === 'git')
        await byGit((text) => text.replace('"at":[0,0]', '"at":[0,200]'));
      else await saved(who, { at: [ 0, 200 ], does: 'move', part: 's1' });
      await saved('clio', redo);
    },
  );

  it('puts none into a section that git made too small, and he moved since', async () => {
    write(...small.map((one) => one.replace('[80,60]', '[200,100]')));
    await saved('clio', { at: [ 20, 40 ], does: 'move', in: 's1', part: 'b1' });
    await saved('clio', undo);
    await byGit((text) => text.replace('"size":[200,100]', '"size":[80,60]'));
    await saved('dima', { at: [ 0, 200 ], does: 'move', part: 's1' });
    expect(await by('clio', redo)).toMatchObject({
      is:  'refused',
      why: expect.stringContaining('s1 is too small for b1 since') as string,
    });
  });

  it('takes a line of an older build, which says less, for a place given since', async () => {
    write(...drawing('[600,0]'));
    await saved('dima', hisMove);
    const move = (from: string, to: string) =>
      byGit((text) => text.replace(`"at":[${ from }]`, `"at":[${ to }]`));
    await move('48,64', '36,56');
    await saved('clio', hersRound);
    await move('36,56', '60,70');
    await move('60,70', '48,64');
    const log = readdirSync(join(root, 'store')).find((name) =>
      name.endsWith('.jsonl'),
    );
    const path = join(root, 'store', log ?? '');
    const lines = readFileSync(path, 'utf8');
    const old = lines.replaceAll(/,"was":\{[^}]*\}/gu, '');
    expect(old).not.toBe(lines);
    writeFileSync(path, old);
    expect(await by('clio', undo)).toMatchObject(refusedFor('b3'));
  });
});

it('moves no part along that git put back at the very place he gave it', async () => {
  const lines = (b2: string) => [
    '"b1": {"at":[0,0],"size":[120,52],"text":"one"},',
    `"b2": {"at":${ b2 },"size":[120,52],"text":"in it"},`,
    '"s1": {"at":[0,300],"size":[400,300],"text":"a section"},',
  ];
  write(...lines('[36,56],"in":"s1"'));
  const older = now();
  await by('dima', { at: [ 36, 160 ], does: 'move', in: 's1', part: 'b2' });
  const his =
    now()
      .split('\n')
      .find((line) => line.includes('"b2"')) ?? '';
  writeFileSync(file, older);
  await by('clio', { at: [ 600, 300 ], does: 'move', in: null, part: 's1' });
  writeFileSync(
    file,
    now()
      .split('\n')
      .map((line) => (line.includes('"b2"') ? his : line))
      .join('\n'),
  );
  const before = now();
  expect(await by('clio', undo)).toMatchObject({
    is:  'refused',
    why: expect.stringContaining('b2 was changed since') as string,
  });
  expect(now()).toBe(before);
});

/** a section that an agent made a level, and git then put a part into the room it had */
const besideLevel = async () => {
  write(
    '"b1": {"at":[36,56],"in":"s1","size":[120,52],"text":"in"},',
    '"b2": {"at":[236,56],"in":"s1","size":[120,52],"text":"in too"},',
    '"b3": {"at":[900,0],"size":[120,52],"text":"beside"},',
    '"s1": {"at":[0,0],"size":[600,300],"text":"a section"},',
  );
  await by('clio', { does: 'change', part: 's1', set: { level: true } });
  const at = isPlaced(blueprint().get('s1')) && blueprint().get('s1');
  const right = at && isPlaced(at) ? at.at[ 0 ] + at.size[ 0 ] + 24 : 0;

  return now()
    .split('\n')
    .map((line) =>
      line.includes('"b3"')
        ? `"b3": {"at":[${ right },0],"size":[120,52],"text":"beside"},`
        : line,
    )
    .join('\n');
};

it('pushes no part aside that git put into its room since', async () => {
  writeFileSync(file, await besideLevel());
  const before = now();
  expect(await by('clio', undo)).toMatchObject({
    is:  'refused',
    why: expect.stringContaining('b3 was put in its way since') as string,
  });
  expect(now()).toBe(before);
});

it('means the same step again when the part came in its way just as it landed', async () => {
  const then = await besideLevel();
  count += 1;
  const store = createBlueprintStore({
    dir:    join(root, 'store'),
    file,
    onStep: (step) => {
      if (step === 'after the log') writeFileSync(file, then);
    },
  });
  expect(
    await store.edit({ by: 'clio', does: 'undo', id: `e${ count }` }),
  ).toMatchObject({ is: 'refused' });
  await by('dima', { at: [ 900, 0 ], does: 'move', in: null, part: 'b3' });
  expect(await by('clio', undo)).toMatchObject({ is: 'saved', part: 's1' });
});
