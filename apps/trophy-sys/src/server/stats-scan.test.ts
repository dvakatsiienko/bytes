import { beforeEach, expect, test, vi } from 'vitest';

import type { StoredArchive } from './state.ts';

const PLAYED_AT = '2026-01-01T00:00:00Z';
const READ_AT = '2026-02-01T00:00:00.000Z';

const sony = vi.hoisted(() => ({
  /** Titles whose trophies Sony will not send. */
  broken:     new Set<string>(),
  /** What it says instead. */
  reason:     'html, not json',
  /** Every title asked for, in order. */
  asked:      [] as string[],
  isDown:     false,
  /** Titles Sony has taken off the list. */
  unlisted:   new Set<string>(),
  /** Titles whose newest trophy the list counts and the trophy call lacks. */
  late:       new Set<string>(),
  /** Titles with a second trophy, earned but sent without its date. */
  undated:    new Set<string>(),
  lastPlayed: {} as Record<string, string>,
}));

const store = vi.hoisted(() => ({
  archive: null as StoredArchive | null,
  isFull:  false,
}));

vi.mock('./state.ts', () => ({
  hiddenLoad:      async () => [],
  isAutoWriteSafe: true,
  shownLoad:       async () => [],
  statsLoad:       async () => store.archive,
  statsSave:       async (archive: StoredArchive) => {
    if (store.isFull) throw new Error('quota');
    store.archive = archive;
  },
}));

vi.mock('./cache.ts', () => ({
  cached: (_key: string, read: () => unknown) => read(),
}));

vi.mock('./psn.ts', () => ({
  libraryFetch: async () => {
    if (sony.isDown) throw new Error('html, not json');

    return {
      games: [ 'A', 'B' ]
        .filter((id) => !sony.unlisted.has(id))
        .map((id) => ({
          earned: {
            bronze:   sony.undated.has(id) || sony.late.has(id) ? 2 : 1,
            gold:     0,
            platinum: 0,
            silver:   0,
          },
          id,
          lastPlayedAt: sony.lastPlayed[ id ] ?? PLAYED_AT,
          name:         id,
        })),
      isStale: false,
      readAt:  READ_AT,
    };
  },
  trophiesFetch: async (game: { id: string }) => {
    sony.asked.push(game.id);
    if (sony.broken.has(game.id)) throw new Error(sony.reason);

    const trophy = {
      earned:   true,
      earnedAt: PLAYED_AT,
      grade:    'bronze',
      id:       1,
      name:     game.id,
      rarity:   10,
    };

    return {
      trophies: sony.undated.has(game.id)
        ? [ trophy, { ...trophy, earnedAt: null, id: 2 }]
        : [ trophy ],
    };
  },
}));

const { statsFetch, statsSync } = await import('./stats.ts');

const storedGames = () =>
  store.archive?.trophies.map((row) => row.gameId).toSorted();

/** The titles the next read asks Sony for. */
const askedNext = async () => {
  sony.asked.length = 0;
  await statsFetch();

  return sony.asked.toSorted();
};

beforeEach(() => {
  store.archive = null;
  store.isFull = false;
  sony.isDown = false;
  sony.broken.clear();
  sony.reason = 'html, not json';
  sony.late.clear();
  sony.undated.clear();
  sony.unlisted.clear();
  sony.lastPlayed = {};
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});

test('a game Sony fails on keeps the trophies stored before', async () => {
  await statsSync();
  expect(storedGames()).toStrictEqual([ 'A', 'B' ]);

  sony.broken.add('B');
  await statsSync();
  expect(storedGames()).toStrictEqual([ 'A', 'B' ]);
  expect(store.archive?.failed).toHaveLength(1);
});

test('a game Sony no longer lists keeps its trophies through a full rescan', async () => {
  await statsSync();
  sony.unlisted.add('B');

  const archive = await statsSync();

  expect(storedGames()).toStrictEqual([ 'A', 'B' ]);
  expect(archive.games).toBe(2);
});

test('a rescan Sony answers short keeps the longer list, and asks again', async () => {
  sony.undated.add('B');
  await statsSync();
  // Two trophies counted, one sent.
  sony.undated.clear();
  sony.late.add('B');
  store.archive?.trophies.push({
    at:     PLAYED_AT,
    gameId: 'B',
    grade:  'bronze',
    name:   'second',
    rarity: 10,
  });

  await statsSync();

  expect(storedGames()).toStrictEqual([ 'A', 'B', 'B' ]);
  expect(await askedNext()).toStrictEqual([ 'B' ]);
});

test('a whole read with fewer dated trophies keeps the longer list, and is settled', async () => {
  await statsSync();
  store.archive?.trophies.push({
    at:     PLAYED_AT,
    gameId: 'B',
    grade:  'bronze',
    name:   'second',
    rarity: 10,
  });
  // Both trophies counted and both sent, one of them without its date.
  sony.undated.add('B');

  await statsSync();

  expect(storedGames()).toStrictEqual([ 'A', 'B', 'B' ]);
  expect(await askedNext()).toStrictEqual([]);
});

test('a reason that quotes a token is stored and logged without it', async () => {
  const token = 'T'.repeat(64);
  sony.broken.add('B');
  sony.reason = `refused ${ token }`;

  const archive = await statsSync();

  expect(archive.failed).toStrictEqual([ 'B: refused …' ]);
  expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain(
    token,
  );
});

test('a rescan that reads nothing is an error, and leaves the archive alone', async () => {
  await statsSync();
  sony.broken.add('A').add('B');

  await expect(statsSync()).rejects.toThrow('read no trophies');
  expect(storedGames()).toStrictEqual([ 'A', 'B' ]);
});

test('one title Sony never answers for leaves the others settled', async () => {
  sony.broken.add('B');

  const { archive, refresh } = await statsFetch();
  expect(archive.trophies).toHaveLength(1);
  expect(archive.syncedAt).not.toBeNull();
  expect(refresh).toBe('failed');
  expect(console.error).toHaveBeenCalledWith(
    'archive: 1 of 2 titles not read whole, first B: html, not json',
  );

  expect(await askedNext()).toStrictEqual([ 'B' ]);

  sony.broken.clear();
  expect(await askedNext()).toStrictEqual([ 'B' ]);
  expect(await askedNext()).toStrictEqual([]);
});

test('a title played again is read again, and only that one', async () => {
  await statsFetch();
  sony.lastPlayed = { A: '2026-01-05T00:00:00Z' };

  expect(await askedNext()).toStrictEqual([ 'A' ]);
});

test('a title whose newest trophy is still on its way is asked for again', async () => {
  sony.late.add('A');
  await statsFetch();

  expect(await askedNext()).toStrictEqual([ 'A' ]);
});

test('an earned trophy Sony dates to nothing does not reread its title for ever', async () => {
  sony.undated.add('A');
  await statsFetch();

  expect(await askedNext()).toStrictEqual([]);
});

test('an archive from before stamps rereads only the title it is short on', async () => {
  await statsFetch();
  const { stamps: _stamps, ...old } = store.archive as StoredArchive;
  store.archive = {
    ...old,
    trophies: old.trophies.filter((row) => row.gameId === 'A'),
  };

  expect(await askedNext()).toStrictEqual([ 'B' ]);
  expect(await askedNext()).toStrictEqual([]);
});

test('a refused save still serves the fresh trophies, and says it failed', async () => {
  store.isFull = true;

  const { archive, refresh } = await statsFetch();

  expect(archive.trophies).toHaveLength(2);
  expect(refresh).toBe('failed');
});

test('with Sony down the stored archive is served, marked, and logged', async () => {
  await statsFetch();
  sony.isDown = true;

  const { archive, refresh } = await statsFetch();

  expect(archive.trophies).toHaveLength(2);
  expect(refresh).toBe('failed');
  expect(console.error).toHaveBeenCalled();
});

test('a check that finds nothing new still says when it was made', async () => {
  await statsFetch();

  const { archive, refresh } = await statsFetch();

  expect(refresh).toBe('none');
  expect(archive.checkedAt).toBe(READ_AT);
  expect(archive).not.toHaveProperty('stamps');
});
