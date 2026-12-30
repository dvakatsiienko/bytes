import {
  cpSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  renameSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

import { inOurNames } from '../../wire/index.ts';
import { openBlueprints as openDrawings } from '../blueprint/index.ts';
import { readDecisions } from '../store/index.ts';

/**
 * Files as the build before the names changed wrote them, frozen: the script
 * that changed the names never came in here. Only what this file takes from
 * the code goes by the name the code has.
 */

/** the same files after the move, or half way through it */
const moves = {
  'as they were': () => {},
  'half moved':   (root: string) =>
    renameSync(
      join(root, 'data/canvases/press/map/last.canvas.json'),
      join(root, 'data/canvases/press/map/last.blueprint.json'),
    ),
  moved: (root: string) => {
    const store = join(root, 'data/canvases/press/map');
    renameSync(
      join(root, 'press/vellum/map.canvas.json'),
      join(root, 'press/vellum/map.blueprint.json'),
    );
    renameSync(
      join(store, 'last.canvas.json'),
      join(store, 'last.blueprint.json'),
    );
    renameSync(
      join(store, 'kept/1.canvas.json'),
      join(store, 'kept/1.blueprint.json'),
    );
    renameSync(join(root, 'data/canvases'), join(root, 'data/blueprints'));
  },
  'moved, and written since': (root: string) => {
    moves.moved(root);

    for (const file of [
      'press/vellum/map.blueprint.json',
      'data/blueprints/press/map/edits.jsonl',
      'data/blueprints/press/map/comments.jsonl',
      'jobs/shop/asks.json',
    ]) {
      const text = readFileSync(join(root, file), 'utf8');
      writeFileSync(
        join(root, file),
        text
          .replaceAll('"board":', '"screen":')
          .replaceAll('"boards":', '"screens":')
          .replaceAll('"kind":"board"', '"kind":"screen"'),
      );
    }
  },
} satisfies Record<string, (root: string) => void>;

describe.each(Object.entries(moves))('old files, %s', (_how, move) => {
  const root = mkdtempSync(join(tmpdir(), 'vellum-old-names-'));

  for (const dir of [ 'data', 'jobs', 'press' ])
    cpSync(join(import.meta.dirname, dir), join(root, dir), {
      recursive: true,
    });
  move(root);
  const drawings = openDrawings({
    data:  join(root, 'data'),
    repos: [ join(root, 'press') ],
  });
  const opened = async () => {
    const found = await drawings.find('map');
    if ('why' in found) throw new Error(found.why);

    return found;
  };

  it('are the same drawing, with its comments, its kept ones and its steps', async () => {
    expect(drawings.list().map(({ name, why }) => ({ name, why }))).toEqual([
      { name: 'map', why: undefined },
    ]);
    const { comments, store } = await opened();
    const read = await store.read();
    expect(read).toMatchObject({
      broken: [],
      isLast: false,
      steps:  { undo: true },
    });
    expect([ ...(read.drawn ?? []) ].map(([ id, { text }]) => [ id, text ])).toEqual(
      [
        [ 'a1', 'he walks in' ],
        [ 'b1', 'the till, by the door' ],
        [ 'b2', 'the lane' ],
        [ 'd1', 'the front' ],
        [ 'd2', 'the shelf' ],
        [ 's1', 'the shop' ],
      ],
    );
    expect(Object.values(read.drawn?.get('d1') ?? {})).toContain(
      'shop/Front.dc.html',
    );
    // a look puts none away for its names alone
    expect(
      (await store.versions()).map(({ name, parts }) => [ name, parts ]),
    ).toEqual([[ '1', 6 ]]);
    const said = await comments.view(read);
    expect(JSON.stringify(said)).toContain('move it left');
    expect(JSON.stringify(said)).toContain('room for a door');
  });

  it('take an edit, and give back what was drawn before it', async () => {
    const { store } = await opened();
    const now = async () => {
      const { drawn } = await store.read();

      return Object.values(drawn?.get('d2') ?? {});
    };
    // his last step of the old build was made on the shelf's picture
    const step = await store.edit({
      by:   'dima',
      does: 'delete',
      id:   'e1',
      part: 'd2',
    });
    expect(step).toMatchObject({ is: 'saved' });
    expect(await now()).toEqual([]);
    expect(
      await store.edit({ by: 'dima', does: 'undo', id: 'e2' }),
    ).toMatchObject({ is: 'saved' });
    expect(await now()).toContain('shop/Shelf.dc.html');
    expect(await store.giveBack('1')).toMatchObject({ parts: 6 });
    // each file still goes by one name
    const files = readdirSync(root, { recursive: true }).map(String);
    expect(
      files.filter((name) => /\/map\.\w+\.json$/u.test(name)),
    ).toHaveLength(1);
    expect(
      files.filter((name) => /\/last\.\w+\.json$/u.test(name)),
    ).toHaveLength(1);
  });

  it('are the same asks', async () => {
    const { decisions } = await readDecisions(join(root, 'jobs/shop'));
    expect(
      decisions.map((decision) => [
        decision.id,
        Object.values(decision).includes('Front.dc.html') ||
          Object.values(decision).includes('Shelf.dc.html'),
      ]),
    ).toEqual([
      [ 'ask-1', true ],
      [ 'ask-2', true ],
    ]);
  });
});

it('opens neither of two files that are one drawing, and says so', async () => {
  const root = mkdtempSync(join(tmpdir(), 'vellum-old-names-'));
  cpSync(join(import.meta.dirname, 'press'), join(root, 'press'), {
    recursive: true,
  });
  cpSync(
    join(root, 'press/vellum/map.canvas.json'),
    join(root, 'press/vellum/map.blueprint.json'),
  );
  const drawings = openDrawings({
    data:  join(root, 'data'),
    repos: [ join(root, 'press') ],
  });
  expect(await drawings.find('map')).toMatchObject({
    why: expect.stringContaining('rename one') as string,
  });
  expect(drawings.list()).toHaveLength(1);
});

it('has the marks the build before gave, so an agent’s mark and a press that waits still fit', async () => {
  const { markedId } = await import('../../layout/part-line.ts');
  const at = [ 0, 0 ] as const;
  const inOurs = JSON.parse(
    inOurNames(
      '{"at":[1,2],"in":"s1","board":"shop/Front.dc.html","pin":true,"size":[320,240],"text":"a design"}',
    ),
  ) as never;
  const drawing = new Map([
    [ 's1', { at, size: [ 900, 600 ], text: 'the shop' } as never ],
    [ 'd1', inOurs ],
  ]);
  // read off the build before
  expect([ 's1', 'd1' ].map((id) => markedId(drawing, id))).toEqual([
    's1~vhpbkq32',
    'd1~2djs',
  ]);
});
