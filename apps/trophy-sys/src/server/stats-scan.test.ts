import { beforeEach, expect, test, vi } from 'vitest';

import type { TrophyArchive } from '../shared/types.ts';

const store = vi.hoisted(() => ({
  archive:   null as TrophyArchive | null,
  isSonyBad: false,
}));

vi.mock('./state.ts', () => ({
  hiddenLoad:      async () => [],
  isAutoWriteSafe: true,
  statsLoad:       async () => store.archive,
  statsSave:       async (archive: TrophyArchive) => {
    store.archive = archive;
  },
}));

vi.mock('./cache.ts', () => ({
  cached: (_key: string, read: () => unknown) => read(),
}));

vi.mock('./psn.ts', () => ({
  gamesFetch: async () =>
    [ 'A', 'B' ].map((id) => ({
      earned: { bronze: 1, gold: 0, platinum: 0, silver: 0 },
      id,
      name:   id,
    })),
  trophiesFetch: async (game: { id: string }) => {
    if (store.isSonyBad && game.id === 'B') throw new Error('html, not json');

    return {
      trophies: [
        {
          earned:   true,
          earnedAt: '2026-01-01T00:00:00Z',
          grade:    'bronze',
          id:       1,
          name:     game.id,
          rarity:   10,
        },
      ],
    };
  },
}));

const { statsSync } = await import('./stats.ts');

beforeEach(() => {
  store.archive = null;
  store.isSonyBad = false;
});

test('a game Sony fails on keeps the trophies stored before', async () => {
  await statsSync();
  const before = store.archive?.trophies.map((row) => row.gameId).toSorted();
  expect(before).toStrictEqual([ 'A', 'B' ]);

  store.isSonyBad = true;
  await statsSync();
  const after = store.archive?.trophies.map((row) => row.gameId).toSorted();
  expect(after).toStrictEqual([ 'A', 'B' ]);
  expect(store.archive?.failed).toHaveLength(1);
});
