import {
  cpSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  symlinkSync,
  utimesSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it, vi } from 'vitest';

import { OLD_ENV } from '../../wire/index.ts';
import { openBlueprints as openDrawings } from '../blueprint/index.ts';
import { createVellum } from '../http/index.ts';
import { inCopies } from '../numbers/copies.ts';
import { holdFolder } from '../one-server.ts';
import { screenCopiesDir } from '../place.ts';
import { renameFiles } from '../rename-files.ts';

/** the move of files the build before wrote, and its way back; frozen like the files themselves */

const copied = () => {
  const root = mkdtempSync(join(tmpdir(), 'vellum-move-'));

  for (const dir of [ 'data', 'jobs', 'press' ])
    cpSync(join(import.meta.dirname, dir), join(root, dir), {
      recursive: true,
    });
  // what a round left of its pictures
  cpSync(join(root, 'jobs/shop/takes'), join(root, 'state/boards/shop-1'), {
    recursive: true,
  });

  return root;
};
const move = (root: string, isBack = false, onStep = () => {}) =>
  renameFiles(
    {
      data:    join(root, 'data'),
      designs: [ join(root, 'jobs') ],
      repos:   [ join(root, 'press') ],
      state:   join(root, 'state'),
    },
    isBack,
    onStep,
  );
/** every file by its path with what it holds, but for the copies and the lock */
const filesOf = (root: string) =>
  Object.fromEntries(
    readdirSync(root, { recursive: true })
      .map(String)
      .filter(
        (path) =>
          statSync(join(root, path)).isFile() &&
          !/before-rename|server\./u.test(path),
      )
      .toSorted()
      .map((path) => [ path, readFileSync(join(root, path), 'utf8') ]),
  );
const opened = async (root: string) => {
  const found = await openDrawings({
    data:  join(root, 'data'),
    repos: [ join(root, 'press') ],
  }).find('map');
  if ('why' in found) throw new Error(found.why);

  return found;
};

it('moves every file once, whole, and back again to the letter', async () => {
  const root = copied();
  const listFile = join(root, 'jobs/shop/asks.json');
  // the same word deeper in the list, before its own key
  writeFileSync(
    listFile,
    readFileSync(listFile, 'utf8').replace('{', '{ "note": { "asks": 1 },'),
  );
  const before = filesOf(root);
  // the page says when a design last changed by the time of its list, to the millisecond
  utimesSync(listFile, 1000, 2000.0186);
  const { copy = '', files, left, moved } = await move(root);
  expect({ files, left, moved }).toEqual({ files: 10, left: [], moved: 6 });
  expect(
    Object.keys(filesOf(root)).filter((path) => !path.startsWith('jobs/')),
  ).toEqual([
    'data/blueprints/press/map/comments.jsonl',
    'data/blueprints/press/map/edits.jsonl',
    'data/blueprints/press/map/highest-ids',
    'data/blueprints/press/map/kept/1.blueprint.json',
    'data/blueprints/press/map/last.blueprint.json',
    'press/vellum/map.blueprint.json',
    'state/screens/shop-1/Front.dc.html',
    'state/screens/shop-1/Shelf.dc.html',
    'state/screens/shop-1/canvas.json',
  ]);
  expect(readdirSync(copy, { recursive: true }).join()).toContain(
    'last.canvas.json',
  );
  // the designer's list: its own key and its name, and no letter more
  const { 'jobs/shop/asks.json': list = '', ...drawings } = before;
  const turned = list.replace('"asks": [', '"decisions": [');
  expect(filesOf(root)[ 'jobs/shop/decisions.json' ]).toBe(turned);
  const { mtimeMs } = statSync(join(root, 'jobs/shop/decisions.json'));
  expect(Math.floor(mtimeMs)).toBe(2_000_018);
  expect(await move(root)).toEqual({
    kept:   [],
    left:   [],
    moved:  0,
    turned: 0,
  });

  const { kept } = await move(root, true);
  expect(kept).toEqual([ join(root, 'jobs/shop/decisions.json') ]);
  expect(filesOf(root)).toEqual({
    ...drawings,
    'jobs/shop/decisions.json': turned,
  });
});

/** runs right behind the first look at a file, before its swap */
const inThatMoment = (act: () => void) => {
  let isDone = false;

  return () => {
    if (!isDone) queueMicrotask(act);
    isDone = true;
  };
};

it('leaves what he saves in that moment, and a list behind a link out of the folder', async () => {
  const root = copied();
  const list = join(root, 'jobs/shop/asks.json');
  const now = join(root, 'jobs/shop/decisions.json');
  const far = mkdtempSync(join(tmpdir(), 'vellum-far-'));
  cpSync(list, join(far, 'asks.json'));
  symlinkSync(far, join(root, 'jobs/far'));
  symlinkSync('loop', join(root, 'jobs/loop'));
  const saved = readFileSync(list, 'utf8').replace('greeting', 'word');
  const save = (path: string) => () => writeFileSync(path, saved);

  await expect(move(root, false, inThatMoment(save(list)))).rejects.toThrow(
    'run it again',
  );
  expect(readFileSync(list, 'utf8')).toBe(saved);
  // the new name, begun beside the old one
  await expect(move(root, false, inThatMoment(save(now)))).rejects.toThrow(
    'run it again',
  );
  expect(readFileSync(now, 'utf8')).toBe(saved);
  expect(readFileSync(list, 'utf8')).toBe(saved);
  rmSync(now);

  await move(root);
  expect(readFileSync(now, 'utf8')).toBe(
    saved.replace('"asks"', '"decisions"'),
  );
  expect(readdirSync(far)).toEqual([ 'asks.json' ]);
});

it('leaves what he saves behind a list’s turn, and says so', async () => {
  const root = copied();
  const list = join(root, 'jobs/shop/asks.json');
  const saved = readFileSync(list, 'utf8').replace('greeting', 'word');
  await expect(
    move(root, false, () => {
      if (readFileSync(list, 'utf8').includes('"decisions"'))
        writeFileSync(list, saved);
    }),
  ).rejects.toThrow('decisions.json: saved while the files moved');
  expect(readFileSync(join(root, 'jobs/shop/decisions.json'), 'utf8')).toBe(
    saved,
  );
});

it('goes back with a list that has its name from before and today’s fields', async () => {
  const root = copied();
  await move(root);
  const list = join(root, 'jobs/shop/asks.json');
  writeFileSync(
    list,
    '{"asks":[{"id":"ask-1","screen":"Front.dc.html"}],"round":1}',
  );
  const saved = '{"asks":[{"id":"ask-2","screen":"Front.dc.html"}],"round":1}';
  await expect(
    move(
      root,
      true,
      inThatMoment(() => writeFileSync(list, saved)),
    ),
  ).rejects.toThrow('run it again');
  expect(readFileSync(list, 'utf8')).toBe(saved);
  await move(root, true);
  expect(readFileSync(list, 'utf8')).toContain('"board":"Front.dc.html"');
});

it.each([ false, true ])(
  'goes on where a stop left it, after any step, on the way back: %s',
  async (isBack) => {
    const start = async () => {
      const root = copied();
      if (isBack) await move(root);
      if (isBack) await drawSince(root);

      return root;
    };
    const whole = await start();
    await move(whole, isBack);
    const moved = Object.keys(filesOf(whole));

    // the list takes two: its key, then its name
    for (let step = 0; step < (isBack ? 5 : 7); step += 1) {
      const root = await start();
      let steps = 0;
      await expect(
        move(root, isBack, () => {
          if (steps === step) throw new Error('stopped');
          steps += 1;
        }),
      ).rejects.toThrow('stopped');
      // the app opens it half moved too
      const { store } = await opened(root);
      expect((await store.read()).drawn?.size).toBe(6);
      await move(root, isBack);
      expect(Object.keys(filesOf(root))).toEqual(moved);
      expect(filesOf(root)[ 'press/vellum/map.canvas.json' ]).toBe(
        filesOf(whole)[ 'press/vellum/map.canvas.json' ],
      );
      expect(filesOf(root)[ 'press/vellum/map.blueprint.json' ]).toBe(
        filesOf(whole)[ 'press/vellum/map.blueprint.json' ],
      );
    }
  },
);

/** he moves the shelf and says two things */
const drawSince = async (root: string) => {
  const { comments, store } = await opened(root);
  expect(
    await store.edit({
      at:   [ 40, 900 ],
      by:   'dima',
      does: 'move',
      id:   'since',
      part: 'd2',
    }),
  ).toMatchObject({ is: 'saved' });
  await comments.write('dima', [
    { id: 'c-since', kind: 'open', spot: { at: [ 5, 5 ] }, text: 'said since' },
    {
      id:   'c-since-2',
      kind: 'open',
      spot: { part: 'd1' },
      text: 'the screen here',
    },
  ]);
};

it('gives the build before what was said and drawn since the move', async () => {
  const root = copied();
  await move(root);
  await drawSince(root);
  const kept = 'data/blueprints/press/map/kept/1.blueprint.json';
  utimesSync(join(root, kept), 1000, 2000);
  // a kill in the middle of a write left them
  const halves = [
    `${ kept.replace('1.b', '.1.b') }.new`,
    'press/vellum/.map.blueprint.json.new',
  ];

  for (const half of halves) writeFileSync(join(root, half), '{ "scre');
  expect((await move(root, true)).turned).toBe(4);
  // its time says when it was put away
  const { mtimeMs } = statSync(
    join(root, 'data/canvases/press/map/kept/1.canvas.json'),
  );
  expect(mtimeMs).toBe(2_000_000);
  const now = filesOf(root);
  const drawing = now[ 'press/vellum/map.canvas.json' ];
  expect(drawing).toContain('"board":"shop/Shelf.dc.html"');
  expect(drawing).toContain('[40,900]');
  const said = now[ 'data/canvases/press/map/comments.jsonl' ] ?? '';
  expect(said).toContain('said since');
  expect(said).toContain('"the screen here"');
  expect(said).toContain('empty spot of the canvas');
  // no field of ours in any file has a name that build can't read
  expect(Object.values(now).join('\n')).not.toMatch(
    /"(?:screens?|design|blueprint)":|"kind":"screen"/u,
  );
});

it('moves nothing beside a server that runs, and leaves what stands under both names', async () => {
  const root = copied();
  const held = holdFolder(join(root, 'data'), {
    pid: process.pid,
    url: 'http://localhost:1',
  });
  await expect(move(root)).rejects.toThrow('localhost:1');
  if ('letGo' in held) held.letGo();

  writeFileSync(
    join(root, 'press/vellum/map.blueprint.json'),
    '{\n"version": 1\n}\n',
  );
  const { left } = await move(root);
  expect(left).toHaveLength(1);
  expect(
    readFileSync(join(root, 'press/vellum/map.canvas.json'), 'utf8'),
  ).toContain('he walks in');
});

it('has a design from the folder under either name, and says so when both hold it', async () => {
  const root = copied();
  cpSync(join(root, 'jobs/shop'), join(root, 'designs/till'), {
    recursive: true,
  });
  const names = async (folder: string, of = root) => {
    const vellum = createVellum({
      blueprints: { data: undefined, repos: [] },
      dist:       '',
      health:     {
        app:     'vellum',
        code:    '',
        designs: join(of, folder),
        pid:     0,
        started: '',
      },
      runtime: '',
    });
    const ask = async (path: string) => {
      let said = '';
      await new Promise<void>((resolve) => {
        vellum.handle(
          { headers: { host: 'localhost' }, method: 'GET', url: path } as never,
          {
            end: (text: string) => {
              said = text;
              resolve();
            },
            writeHead: () => {},
          } as never,
        );
      });

      return JSON.parse(said) as unknown;
    };
    const all = await ask('/api/designs');
    const shop = await ask('/api/designs/shop');
    vellum.stop();

    return { all, shop };
  };
  expect(await names('jobs')).toMatchObject({
    all:  [ 'shop', 'till' ],
    shop: { name: 'shop' },
  });
  expect(await names('designs')).toMatchObject({
    all:  [ 'shop', 'till' ],
    shop: { name: 'shop' },
  });
  cpSync(join(root, 'jobs/shop'), join(root, 'designs/shop'), {
    recursive: true,
  });
  const linked = mkdtempSync(join(tmpdir(), 'vellum-linked-'));
  cpSync(join(root, 'jobs'), join(linked, 'designs'), { recursive: true });
  symlinkSync(join(linked, 'designs'), join(linked, 'jobs'));
  expect(await names('designs', linked)).toMatchObject({
    all:  [ 'shop' ],
    shop: { name: 'shop' },
  });
  // a copy of a studio whose link leads to the real one holds what was copied, and no more
  const copy = mkdtempSync(join(tmpdir(), 'vellum-copy-'));
  cpSync(join(root, 'designs/till'), join(copy, 'designs/till'), {
    recursive: true,
  });
  symlinkSync(join(root, 'jobs'), join(copy, 'jobs'));
  expect(await names('designs', copy)).toMatchObject({
    all:  [ 'till' ],
    shop: { error: expect.any(String) as string },
  });
  expect(await names('designs')).toMatchObject({
    all:  [ 'shop', 'till' ],
    shop: { error: expect.stringContaining('stands in two folders') as string },
  });
});

it.each([ 'VELLUM_DESIGNS', OLD_ENV ])(
  'keeps no copy through a link out of the copied designs, told of them as %s',
  (name) => {
    const root = mkdtempSync(join(tmpdir(), 'vellum-told-'));
    symlinkSync(tmpdir(), join(root, '.vellum'));
    vi.stubEnv('VELLUM_DESIGNS', undefined);
    vi.stubEnv(name, root);
    expect(() => inCopies(join(screenCopiesDir(), 'a.dc.html'))).toThrow(
      'the designs folder',
    );
    vi.unstubAllEnvs();
  },
);
