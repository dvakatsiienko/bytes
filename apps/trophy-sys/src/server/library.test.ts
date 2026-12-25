import { beforeEach, expect, test, vi } from 'vitest';

import type * as state from './state.ts';

/**
 * What the library answers when Sony gives only part of it, or nothing. psn-api,
 * the sign-in and the store are mocked; the merge, the memo, the fallbacks and
 * the routes over them are real.
 */

const sony = vi.hoisted(() => ({
  isDown:         false,
  isPlaytimeDown: false,
  isOwnedEmpty:   false,
  /** Full pages of owned games before Sony fails, or null for one short page. */
  ownedPages:     null as number | null,
  /** How many titles of its two Sony sends, and how many it says there are. */
  sent:           2,
  total:          2,
}));

const store = vi.hoisted(() => ({
  hidden:  [] as string[],
  isDown:  false,
  library: null as state.StoredLibrary | null,
}));

const title = vi.hoisted(() => (name: string, id: string) => ({
  definedTrophies:     { bronze: 1, gold: 0, platinum: 0, silver: 0 },
  earnedTrophies:      { bronze: 1, gold: 0, platinum: 0, silver: 0 },
  lastUpdatedDateTime: '2026-01-01T00:00:00Z',
  npCommunicationId:   id,
  progress:            100,
  trophyTitleIconUrl:  '',
  trophyTitleName:     name,
  trophyTitlePlatform: 'PS5',
}));

vi.mock('psn-api', () => ({
  getPurchasedGames: async (_auth: unknown, page: { start: number }) => {
    if (sony.ownedPages !== null && page.start >= sony.ownedPages * 100)
      throw new Error('html, not json');

    // The short page holds one game the trophy list has too, so it adds no row.
    const length = sony.ownedPages ? 100 : 1;

    return {
      data: {
        purchasedTitlesRetrieve: {
          games: Array.from(
            { length: sony.isOwnedEmpty ? 0 : length },
            (_, index) => ({
              image:     { url: '' },
              name:      sony.ownedPages ? `Owned ${ page.start + index }` : 'Sifu',
              platform:  'PS5',
              productId: `EP-${ index }`,
              titleId:   `PPSA${ page.start + index }`,
            }),
          ),
        },
      },
    };
  },
  getUserPlayedGames: () =>
    sony.isPlaytimeDown
      ? Promise.reject(new Error('html, not json'))
      : Promise.resolve({
          titles: [
            {
              category:           'ps5_native_game',
              lastPlayedDateTime: '2026-01-01T00:00:00Z',
              name:               'Sifu',
              playDuration:       'PT2H',
            },
          ],
        }),
  getUserTitles: vi.fn(() =>
    sony.isDown
      ? Promise.reject(new Error('html, not json'))
      : Promise.resolve({
          totalItemCount: sony.total,
          trophyTitles:   [
            title('Sifu', 'NPWR1_00'),
            title('Stray', 'NPWR2_00'),
          ].slice(0, sony.sent),
        }),
  ),
}));

vi.mock('./auth.ts', () => ({
  numberOr: Number,
  psnCall:  (_name: string, _field: string, call: () => unknown) => call(),
}));

vi.mock('./state.ts', async (original) => ({
  ...(await original<typeof state>()),
  hiddenLoad: async () => store.hidden,
  hiddenSave: async (ids: string[]) => {
    store.hidden = ids;
  },
  isAutoWriteSafe: true,
  libraryLoad:     async () => {
    if (store.isDown) throw new Error('quota');

    return store.library;
  },
  librarySave: async (library: state.StoredLibrary) => {
    store.library = library;
  },
  shownLoad: async () => [],
  shownSave: async () => undefined,
}));

process.env.ADMIN_EMAIL = 'owner@example.com';
process.env.ADMIN_PASSWORD = 'correct horse';
process.env.ADMIN_SECRET = 'test-secret';

const { getUserTitles } = await import('psn-api');
const { ADMIN_COOKIE, adminConfig, cookieRead, hiddenFlip, sessionCookie } =
  await import('./admin.ts');
const { cacheClear } = await import('./cache.ts');
const { libraryFetch } = await import('./psn.ts');
const { routeResolve } = await import('./routes.ts');

beforeEach(() => {
  cacheClear();
  sony.isDown = false;
  sony.isPlaytimeDown = false;
  sony.isOwnedEmpty = false;
  sony.ownedPages = null;
  sony.sent = 2;
  sony.total = 2;
  store.hidden = [];
  store.isDown = false;
  store.library = null;
  vi.mocked(getUserTitles).mockClear();
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});

test('a failed playtime list costs the hours, not the library', async () => {
  const whole = await libraryFetch();
  expect(whole.games[ 0 ]?.playSeconds).toBe(7200);

  cacheClear();
  sony.isPlaytimeDown = true;
  const { games } = await libraryFetch();
  expect(games[ 0 ]).toMatchObject({ name: 'Sifu', playSeconds: null });
});

test('an owned list cut short is served, and does not replace the stored one', async () => {
  await libraryFetch();
  const { library } = store;

  cacheClear();
  sony.ownedPages = 1;
  expect((await libraryFetch()).games).toHaveLength(102);
  expect(store.library).toBe(library);
});

test.each([
  [ 'an empty list', { sent: 0, total: 0 }],
  [ 'a list shorter than its own count', { sent: 1 }],
  [ 'an empty owned list', { isOwnedEmpty: true }],
])('%s does not replace the stored library', async (_case, answer) => {
  // A copy old enough to be written again by any whole read.
  const kept = { games: [], readAt: '2026-01-01T00:00:00Z' };
  store.library = kept;

  Object.assign(sony, answer);
  await libraryFetch();
  expect(store.library).toBe(kept);
});

test('the stored library is written again for a change, or once an hour', async () => {
  await libraryFetch();
  const { library } = store;
  if (!library) throw new Error('a whole read is stored');

  cacheClear();
  await libraryFetch();
  expect(store.library).toBe(library);

  const old = { ...library, readAt: new Date(Date.now() - 3_700_000).toJSON() };
  store.library = old;
  cacheClear();
  await libraryFetch();
  expect(store.library).not.toBe(old);

  store.library = { ...library, games: library.games.slice(0, 1) };
  cacheClear();
  await libraryFetch();
  expect(store.library.games).toHaveLength(2);
});

test('with Sony down the last whole library is served, with its date', async () => {
  const whole = await libraryFetch();

  cacheClear();
  sony.isPlaytimeDown = true;
  await libraryFetch();

  // A cold start: nothing in memory, only the store.
  cacheClear();
  sony.isDown = true;
  await expect(libraryFetch()).resolves.toStrictEqual({
    ...whole,
    isStale: true,
  });
});

test.each([ false, true ])(
  "with Sony down and nothing to serve, Sony's failure is what is answered (store down: %s)",
  async (isStoreDown) => {
    sony.isDown = true;
    store.isDown = isStoreDown;

    await expect(libraryFetch()).rejects.toThrow('html, not json');
  },
);

const signedIn = () => {
  const config = adminConfig();
  if (!config) throw new Error('the admin trio was set above');

  return `${ ADMIN_COOKIE }=${ cookieRead(sessionCookie(config, 'example.com'), ADMIN_COOKIE) }`;
};

const ask = (path: string, body: unknown = null) =>
  routeResolve(new URL(`https://example.com${ path }`), body ? 'POST' : 'GET', {
    body,
    headers: { cookie: signedIn(), host: 'example.com' },
  });

const namesAt = async (path: string) =>
  ((await ask(path)).body as { name: string }[]).map((game) => game.name);

test('a hide shows on the next read, and no url makes a second Sony read', async () => {
  expect(await namesAt('/api/games')).toStrictEqual([ 'Sifu', 'Stray' ]);
  expect(await namesAt('/api/games?limit=1')).toStrictEqual([ 'Sifu' ]);

  await ask('/api/admin/hidden', { hide: true, ids: [ 'NPWR1_00' ] });

  expect(await namesAt('/api/games')).toStrictEqual([ 'Stray' ]);
  expect(getUserTitles).toHaveBeenCalledOnce();
});

test('a hide saved while another waits for Sony is not lost', async () => {
  const slow =
    Promise.withResolvers<Awaited<ReturnType<typeof getUserTitles>>>();
  vi.mocked(getUserTitles).mockReturnValueOnce(slow.promise);

  const first = hiddenFlip([ 'NPWR1_00' ], true);
  // Another instance, whose own library was already warm.
  store.hidden = [ 'NPWR2_00' ];
  slow.resolve({ trophyTitles: [] } as never);
  await first;

  expect(store.hidden.toSorted()).toStrictEqual([ 'NPWR1_00', 'NPWR2_00' ]);
});
