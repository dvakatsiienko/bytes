import { randomUUID } from 'node:crypto';
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
  symlinkSync,
  unlinkSync,
  utimesSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { openBlueprints } from './index.ts';

/** what a death leaves at each step of a delete, of a recover and of the first start over what the build before had deleted: each on a disk of its own, looked at by a server that starts there */
const root = mkdtempSync(join(tmpdir(), 'vellum-archive-'));
const model = join(root, 'model');
const KEY = '0123456789abcdef';
const LONG_AGO = new Date('2026-12-20T10:00:00.000Z');

const at = (base: string) => ({
  file: (name: string) =>
    join(base, 'frame', 'vellum', `${ name }.blueprint.json`),
  store: (name: string) => join(base, 'data', 'blueprints', 'frame', name),
});
const serverOn = async (base: string) => {
  const blueprints = openBlueprints({
    data:  join(base, 'data'),
    repos: [ join(base, 'frame'), join(base, 'bytes') ],
  });
  await blueprints.start();

  return blueprints;
};
const told = async (
  blueprints: Awaited<ReturnType<typeof serverOn>>,
  name: string,
) => {
  const found = await blueprints.find(name);
  if ('why' in found) return found.why;
  const read = await found.store.read();
  const { comments } = await found.comments.view(read);

  return {
    comments: comments.length,
    id:       found.storeId(),
    says:     Object.values(Object.fromEntries(read.drawn ?? [])).map((part) =>
      'text' in part ? part.text : '',
    ),
    steps: read.steps,
  };
};

let text = '';
let id = '';
beforeAll(async () => {
  mkdirSync(join(model, 'frame', 'vellum'), { recursive: true });
  const blueprints = await serverOn(model);
  await blueprints.create('test', 'frame', 'box one: One\nbox two: Two');
  const made = await blueprints.find('test');
  if ('why' in made) throw new Error(made.why);
  await made.store.edit({
    by:   'dima',
    does: 'change',
    id:   randomUUID(),
    part: 'b1',
    set:  { text: 'his' },
  });
  await made.comments.write('dima', [
    { id: 'c', kind: 'open', spot: { part: 'b1' }, text: 'why' },
  ]);
  text = readFileSync(at(model).file('test'), 'utf8');
  id = made.storeId() ?? '';
});
afterAll(() => rmSync(root, { force: true, recursive: true }));

const HIS = { comments: 1, says: [ 'his', 'Two' ], steps: { undo: true } };
const noteOf = (store: string) => {
  writeFileSync(
    join(store, 'deleted'),
    JSON.stringify({ storeId: id, text, undoes: 'his-undo' }),
  );
  utimesSync(join(store, 'deleted'), LONG_AGO, LONG_AGO);
};
const nameOn = (store: string, name = 'test') =>
  writeFileSync(
    join(store, 'deleted-name'),
    JSON.stringify({ key: KEY, name }),
  );
const mark = (store: string) => writeFileSync(join(store, 'on-its-way'), '');

let count = 0;
/** a disk of its own, with the drawing on it */
const disk = () => {
  count += 1;
  const base = join(root, String(count));
  cpSync(model, base, { recursive: true });

  return { base, ...at(base) };
};
type Disk = ReturnType<typeof disk>;
const archived = `test-${ KEY }`;
const toArchive = ({ store }: Disk) =>
  renameSync(store('test'), store(archived));

/** started twice: the second start finds nothing left to do */
const startedOn = async (base: string) => {
  await serverOn(base);
  const once = readdirSync(
    join(base, 'data', 'blueprints', 'frame'),
  ).toSorted();
  const blueprints = await serverOn(base);
  expect(
    readdirSync(join(base, 'data', 'blueprints', 'frame')).toSorted(),
  ).toEqual(once);

  return blueprints;
};
const HAND = (was: string) => was.replace('Two', 'by a hand');

describe('a delete or a recover that was cut off while the file is there leaves the drawing live', () => {
  it.each<[string, (one: Disk) => void]>([
    [ 'the mark alone', ({ store }) => mark(store('test')) ],
    [
      'the note, before the file goes',
      ({ store }) => {
        mark(store('test'));
        noteOf(store('test'));
      },
    ],
    [
      'a recover, after the file is there',
      ({ store }) => {
        mark(store('test'));
        noteOf(store('test'));
        nameOn(store('test'));
      },
    ],
  ])('%s; a hand that changed the file since, too', async (_says, cut) => {
    for (const isChanged of [ false, true ]) {
      const one = disk();
      cut(one);
      if (isChanged) writeFileSync(one.file('test'), HAND(text));
      const blueprints = await startedOn(one.base);
      expect(blueprints.deleted()).toEqual([]);
      expect(await told(blueprints, 'test')).toMatchObject({
        ...HIS,
        id,
        says: [ 'his', isChanged ? 'by a hand' : 'Two' ],
      });
    }
  });
});

describe('cut off with the file gone, or deleted by the build before, it lies in the archive and comes back whole', () => {
  it.each<[string, (one: Disk) => void]>([
    [
      'the file went, and no more',
      ({ store }) => {
        mark(store('test'));
        noteOf(store('test'));
      },
    ],
    [
      'it has its name in the archive, and lies where it was',
      ({ store }) => {
        mark(store('test'));
        noteOf(store('test'));
        nameOn(store('test'));
      },
    ],
    [
      'it lies in the archive, marked still',
      (one) => {
        mark(one.store('test'));
        noteOf(one.store('test'));
        nameOn(one.store('test'));
        toArchive(one);
      },
    ],
    [ 'the build before deleted it', ({ store }) => noteOf(store('test')) ],
    [
      'the first start was cut off',
      ({ store }) => {
        noteOf(store('test'));
        nameOn(store('test'));
      },
    ],
  ])('%s', async (_says, cut) => {
    const one = disk();
    cut(one);
    unlinkSync(one.file('test'));
    const blueprints = await startedOn(one.base);
    expect(blueprints.deleted()).toMatchObject([
      { at: LONG_AGO.toISOString(), name: 'test', undoes: 'his-undo' },
    ]);
    expect(existsSync(one.store('test'))).toBe(false);
    // its name is free, and what is made there is not touched
    await blueprints.create('test', 'frame', 'box one: new');
    const live = await told(blueprints, 'test');
    expect(live).toMatchObject({ comments: 0, says: [ 'new' ] });
    expect(
      await blueprints.recover('test', 'last', {
        to:     'test-2',
        undoes: 'his-undo',
      }),
    ).toMatchObject({ name: 'test-2' });
    expect(readFileSync(one.file('test-2'), 'utf8')).toBe(text);
    expect(await told(await startedOn(one.base), 'test-2')).toMatchObject({
      ...HIS,
      id,
    });
    expect(await told(blueprints, 'test')).toEqual(live);
  });
});

it('a recover under another name that was cut off before the file keeps the name it had', async () => {
  const one = disk();
  noteOf(one.store('test'));
  nameOn(one.store('test'));
  mark(one.store('test'));
  unlinkSync(one.file('test'));
  renameSync(one.store('test'), one.store('test-2'));
  const blueprints = await startedOn(one.base);
  expect(blueprints.deleted()).toMatchObject([{ name: 'test' }]);
});

it('git’s own drawing over one the build before deleted gets a store for itself, and keeps its id', async () => {
  const one = disk();
  noteOf(one.store('test'));
  const gits = randomUUID();
  writeFileSync(join(one.store('test'), 'store-id'), gits);
  writeFileSync(one.file('test'), HAND(text));
  const blueprints = await startedOn(one.base);
  expect(await told(blueprints, 'test')).toMatchObject({
    comments: 0,
    id:       gits,
    says:     [ 'his', 'by a hand' ],
  });
  expect(blueprints.deleted()).toMatchObject([{ name: 'test' }]);
  await blueprints.recover('test', 'last', { to: 'old', undoes: 'his-undo' });
  expect(await told(blueprints, 'old')).toMatchObject({ ...HIS, id });
});

it('git’s file with the text of the deleted one, from the build before, is the deleted one', async () => {
  const one = disk();
  noteOf(one.store('test'));
  const blueprints = await startedOn(one.base);
  expect(blueprints.deleted()).toEqual([]);
  expect(await told(blueprints, 'test')).toMatchObject({ ...HIS, id });
});

describe('a note of the build before, over a file nobody could read at the first start, goes once he works there', () => {
  const edit = async (blueprints: Awaited<ReturnType<typeof serverOn>>) => {
    const found = await blueprints.find('test');
    if ('why' in found) throw new Error(found.why);
    await found.store.edit({
      by:   'dima',
      does: 'change',
      id:   randomUUID(),
      part: 'b1',
      set:  { text: 'since' },
    });
  };

  it.each<[string, (path: string) => void]>([
    [ 'an empty one', (path) => writeFileSync(path, '') ],
    [
      'a link',
      (path) => {
        unlinkSync(path);
        symlinkSync(`${ path }.elsewhere`, path);
      },
    ],
  ])('%s', async (_says, spoil) => {
    const one = disk();
    noteOf(one.store('test'));
    spoil(one.file('test'));
    const blueprints = await startedOn(one.base);
    rmSync(one.file('test'));
    writeFileSync(one.file('test'), HAND(text));
    const before = await told(blueprints, 'test');
    await edit(blueprints);
    const again = await startedOn(one.base);
    expect(again.deleted()).toEqual([]);
    expect(await told(again, 'test')).toMatchObject({
      comments: 1,
      id:       typeof before === 'string' ? '' : before.id,
      says:     [ 'since', 'by a hand' ],
      steps:    { undo: true },
    });
    // what he had deleted is among the kept ones
    const found = await again.find('test');
    if ('why' in found) throw new Error(found.why);
    expect((await found.store.versions()).map((kept) => kept.text)).toContain(
      text,
    );
  });
});

it('one with a damaged note is found by its folder alone, and comes back as it was last known', async () => {
  const one = disk();
  noteOf(one.store('test'));
  writeFileSync(join(one.store('test'), 'deleted'), '{ "text"');
  unlinkSync(one.file('test'));
  const blueprints = await startedOn(one.base);
  const [ { folder, undoes } = { folder: '', undoes: '?' } ] =
    blueprints.deleted();
  expect(undoes).toBe('');
  expect(await blueprints.recover(folder, 'last', { undoes })).toMatchObject({
    name: 'test',
  });
  expect(await told(blueprints, 'test')).toMatchObject(HIS);
  expect(blueprints.deleted()).toEqual([]);
});

it('a build that knows no archive gives one back, or renames it, under the name of its folder, and that is its name then', async () => {
  const one = disk();
  noteOf(one.store('test'));
  nameOn(one.store('test'));
  unlinkSync(one.file('test'));
  toArchive(one);
  // as that build renames a deleted one
  renameSync(one.store(archived), one.store('later'));
  const blueprints = await startedOn(one.base);
  expect(blueprints.deleted()).toMatchObject([{ name: 'later' }]);
  expect(statSync(one.store(`later-${ KEY }`)).isDirectory()).toBe(true);
});

describe('a disk that takes one note and not the next', () => {
  /** nothing can be written there */
  const full = (store: string, note: string) =>
    mkdirSync(join(store, `${ note }.new`), { recursive: true });

  it('a delete stops before the file goes, and all stays as it was', async () => {
    const one = disk();
    const blueprints = await startedOn(one.base);
    full(one.store('test'), 'deleted-name');
    await expect(blueprints.delete('test')).rejects.toThrow();
    expect(await told(blueprints, 'test')).toMatchObject({ ...HIS, id });
    unlinkSync(one.file('test'));
    expect(blueprints.deleted()).toEqual([]);
  });

  it('a recover that wrote the file leaves it with all that is its own', async () => {
    const one = disk();
    const blueprints = await startedOn(one.base);
    await blueprints.delete('test');
    const [ { folder } = { folder: '' } ] = blueprints.deleted();
    full(one.store(folder), 'returned');
    await expect(blueprints.recover('test', 'last')).rejects.toThrow();
    expect(await told(blueprints, 'test')).toMatchObject({ ...HIS, id });
    rmSync(join(one.store('test'), 'returned.new'), { recursive: true });
    // with room again the next look ends it, so a branch that takes the file deletes nothing
    await blueprints.find('test');
    unlinkSync(one.file('test'));
    expect(blueprints.deleted()).toEqual([]);
    writeFileSync(one.file('test'), text);
    expect(await told(await startedOn(one.base), 'test')).toMatchObject({
      ...HIS,
      id,
    });
  });

  it('one store that can’t be settled stops no other at a start', async () => {
    const one = disk();
    cpSync(one.store('test'), one.store('other'), { recursive: true });

    for (const name of [ 'other', 'test' ]) noteOf(one.store(name));
    full(one.store('other'), 'deleted-name');
    unlinkSync(one.file('test'));
    const blueprints = await serverOn(one.base);
    expect(
      blueprints
        .deleted()
        .map(({ folder }) => folder.length)
        .toSorted((a, b) => a - b),
    ).toEqual([ 'other'.length, archived.length ]);
  });
});

it('one whose folder could not be moved after its file went comes back under its own name', async () => {
  const one = disk();
  const blueprints = await startedOn(one.base);
  mark(one.store('test'));
  noteOf(one.store('test'));
  nameOn(one.store('test'));
  unlinkSync(one.file('test'));
  const inOther = join(one.base, 'bytes', 'vellum', 'test.blueprint.json');
  mkdirSync(join(one.base, 'bytes', 'vellum'), { recursive: true });
  writeFileSync(inOther, text);
  expect(
    await blueprints.recover('test', 'last', { undoes: 'his-undo' }),
  ).toMatchObject({ isTaken: true });
  unlinkSync(inOther);
  expect(
    await blueprints.recover('test', 'last', { undoes: 'his-undo' }),
  ).toMatchObject({ name: 'test' });
  expect(await told(blueprints, 'test')).toMatchObject({ ...HIS, id });
  expect(blueprints.deleted()).toEqual([]);
});
