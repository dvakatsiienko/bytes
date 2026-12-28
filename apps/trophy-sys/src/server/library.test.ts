import {
  environmentManager,
  focusManager,
  QueryObserver,
} from '@tanstack/react-query';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';

import type { GameTrophy, NewsFeed, TrophyArchive } from '../shared/types.ts';
import {
  gameOptions,
  gamesOptions,
  profileOptions,
  queryClientCreate,
  statsOptions,
} from '../web/hooks/queries.ts';
import type * as state from './state.ts';

/**
 * What the library answers when Sony gives only part of it, or nothing. psn-api,
 * the sign-in and the store are mocked; the merge, the memo, the fallbacks and
 * the routes over them are real.
 */

const sony = vi.hoisted(() => ({
  /** How many times it was asked for anything. */
  calls:          0,
  /** A second trophy earned in every game. */
  hasNew:         false,
  /** The new trophy is counted, and not in the game's list yet. */
  isListBehind:   false,
  isDown:         false,
  isOwnedDown:    false,
  isPlaytimeDown: false,
  isOwnedEmpty:   false,
  /** Full pages of owned games before Sony fails, or null for one short page. */
  ownedPages:     null as number | null,
  /** How many titles of its two Sony sends, and how many it says there are. */
  sent:           2,
  titles:         [ 'Sifu', 'Stray' ],
  total:          2,
}));

const store = vi.hoisted(() => ({
  archive:  null as state.StoredArchive | null,
  baseline: {} as state.TrophyState,
  hidden:   [] as string[],
  isDown:   false,
  library:  null as state.StoredLibrary | null,
  shown:    [] as string[],
}));

const title = vi.hoisted(() => (name: string, id: string) => ({
  definedTrophies: { bronze: 1, gold: 0, platinum: 0, silver: 0 },
  earnedTrophies:  {
    bronze:   sony.hasNew ? 2 : 1,
    gold:     0,
    platinum: 0,
    silver:   0,
  },
  lastUpdatedDateTime: sony.hasNew
    ? '2026-01-02T00:00:00Z'
    : '2026-01-01T00:00:00Z',
  npCommunicationId:   id,
  progress:            100,
  trophyTitleIconUrl:  '',
  trophyTitleName:     name,
  trophyTitlePlatform: 'PS5',
}));

vi.mock('psn-api', () => ({
  getPurchasedGames: async (_auth: unknown, page: { start: number }) => {
    if (sony.isOwnedDown) throw new Error('html, not json');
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
  getTitleTrophies: async () => ({
    trophies: [
      { trophyId: 1, trophyName: 'first', trophyType: 'bronze' },
      { trophyId: 2, trophyName: 'second', trophyType: 'bronze' },
    ],
    trophySetVersion: '01.00',
  }),
  getTitleTrophyGroups:          async () => ({ trophyGroups: [] }),
  getUserTrophiesEarnedForTitle: async () => ({
    trophies: [
      { earned: true, earnedDateTime: '2026-01-01T00:00:00Z', trophyId: 1 },
      ...(sony.hasNew && !sony.isListBehind
        ? [
            {
              earned:         true,
              earnedDateTime: '2026-01-02T00:00:00Z',
              trophyId:       2,
            },
          ]
        : []),
    ],
  }),
  getUserTrophyProfileSummary: async () => ({ earnedTrophies: {} }),
  getUserPlayedGames:          () =>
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
          trophyTitles:   sony.titles
            .map((name, index) => title(name, `NPWR${ index + 1 }_00`))
            .slice(0, sony.sent),
        }),
  ),
}));

vi.mock('./auth.ts', () => ({
  numberOr: Number,
  psnCall:  (_name: string, _field: string, call: () => unknown) => {
    sony.calls += 1;

    return call();
  },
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
  shownLoad: async () => store.shown,
  shownSave: async (ids: string[]) => {
    store.shown = ids;
  },
  stateLoad: async () => ({ ...store.baseline }),
  stateSave: async (baseline: state.TrophyState) => {
    store.baseline = baseline;
  },
  statsLoad: async () => store.archive,
  statsSave: async (archive: state.StoredArchive) => {
    store.archive = archive;
  },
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
  sony.hasNew = false;
  sony.isDown = false;
  sony.isListBehind = false;
  sony.isOwnedDown = false;
  sony.isPlaytimeDown = false;
  sony.isOwnedEmpty = false;
  sony.ownedPages = null;
  sony.sent = 2;
  sony.titles = [ 'Sifu', 'Stray' ];
  sony.total = 2;
  store.archive = null;
  store.baseline = {};
  store.shown = [];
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
    hasEveryGame: false,
    isStale:      true,
    rowIds:       new Map(),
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

/** The games each reader shows, by id. */
const shownBy = async () => {
  const idsOf = (rows: { gameId: string }[]) =>
    [ ...new Set(rows.map((row) => row.gameId)) ].toSorted();
  const answer = async <T>(path: string) => (await ask(path)).body as T;
  const { remaining, trophies } = await answer<TrophyArchive>('/api/stats');
  const news = await answer<NewsFeed>('/api/news');

  return {
    games: (await answer<{ id: string }[]>('/api/games'))
      .map((game) => game.id)
      .toSorted(),
    news:  idsOf(news.trophies as GameTrophy[]),
    stats: idsOf([ ...remaining, ...trophies ]),
  };
};

test('every reader hides the same games: by hand, by the name, not the one he unhid', async () => {
  sony.titles = [ 'Sifu', 'Stray', 'Nier Soundtrack', 'Hades Artbook' ];
  sony.sent = 4;
  sony.total = 4;
  store.hidden = [ 'NPWR2_00' ];
  store.shown = [ 'NPWR4_00' ];
  // Known before, with nothing earned in it: all four count as news.
  store.baseline = { old: { defined: 1, trophies: [], version: '' } };
  const seen = [ 'NPWR1_00', 'NPWR4_00' ];
  expect(await shownBy()).toStrictEqual({
    games: seen,
    news:  seen,
    stats: seen,
  });

  // Inside the minute the reads are remembered: the lists are not.
  store.hidden = [];
  store.shown = [ 'NPWR3_00' ];
  const flipped = [ 'NPWR1_00', 'NPWR2_00', 'NPWR3_00' ];
  expect(await shownBy()).toStrictEqual({
    games: flipped,
    news:  flipped,
    stats: flipped,
  });

  store.shown = [];
  const scan = (await ask('/api/stats/sync', {})).body as TrophyArchive;
  expect(scan.games).toBe(2);
  const news = (await ask('/api/snapshot', {})).body as NewsFeed;
  expect(news.trophies.map((trophy) => trophy.gameId)).not.toContain(
    'NPWR3_00',
  );
  // What is written stays whole.
  expect(Object.keys(store.baseline)).toContain('NPWR3_00');
  expect(store.archive?.games).toBe(4);
});

test('with no library to name the games, the archive goes by the stored ids', async () => {
  await ask('/api/stats');
  cacheClear();
  store.library = null;
  store.hidden = [ 'NPWR2_00' ];
  sony.isDown = true;

  const { body, headers, status } = await ask('/api/stats');
  expect(status).toBe(200);
  expect(headers?.[ 'x-archive-refresh' ]).toBe('failed');
  expect(
    (body as TrophyArchive).trophies.map((row) => row.gameId),
  ).toStrictEqual([ 'NPWR1_00' ]);
});

test('a link to a game nobody has is a 404, one of his opens', async () => {
  expect((await ask('/api/games/NPWR1_00')).status).toBe(200);

  for (const id of [ 'NPWR9_00', '%20', 'a%2Fb', 'NPWR1_00/x' ])
    expect(await ask(`/api/games/${ id }`), id).toMatchObject({
      body:   { error: 'game not found' },
      status: 404,
    });
});

test('a link to a bought game still opens once he has started it', async () => {
  sony.titles = [ 'Stray' ];
  sony.sent = sony.total = 1;
  expect((await ask('/api/games/PPSA0')).body).toMatchObject({ id: 'PPSA0' });

  cacheClear();
  sony.titles = [ 'Stray', 'Sifu' ];
  sony.sent = sony.total = 2;
  expect(await ask('/api/games/PPSA0')).toMatchObject({
    body:   { id: 'NPWR2_00', name: 'Sifu', source: 'psn' },
    status: 200,
  });
});

test('a bought game says when its hours were not read', async () => {
  sony.titles = [ 'Stray' ];
  sony.sent = sony.total = 1;
  expect((await ask('/api/games/PPSA0')).body).not.toHaveProperty(
    'isPlaytimeMissing',
  );

  cacheClear();
  sony.isPlaytimeDown = true;
  expect((await ask('/api/games/PPSA0')).body).toMatchObject({
    isPlaytimeMissing: true,
  });
});

test.each([
  [ 'the owned games fail', { isOwnedDown: true }],
  [ 'the owned games come empty', { isOwnedEmpty: true }],
  [ 'a page of the owned games fails', { ownedPages: 1 }],
  [ 'the trophy list comes short', { sent: 1 }],
  [ 'Sony is down, with a library stored', { isDown: true }],
])('no game is called missing while %s', async (_case, answer) => {
  await libraryFetch();
  cacheClear();
  Object.assign(sony, answer);

  await expect(ask('/api/games/NPWR9_00')).rejects.toThrow('unknown game');
});

test("with Sony down and nothing stored, a game link answers Sony's failure", async () => {
  sony.isDown = true;

  await expect(ask('/api/games/NPWR9_00')).rejects.toThrow('html, not json');
});

/** The page's own queries over the real routes, as an open tab has them. */
const tabOpen = (now = Date.now()) => {
  const asked: string[] = [];
  let held: Promise<void> | undefined;
  vi.useFakeTimers({ now });
  // With no window it takes node for a server, and polls nothing.
  environmentManager.setIsServer(() => false);
  focusManager.setFocused(true);
  vi.stubGlobal('fetch', async (path: string, init?: RequestInit) => {
    asked.push(path);
    if (path === '/api/games') await held;
    const { body, status } = await routeResolve(
      new URL(path, 'https://example.com'),
      init?.method ?? 'GET',
    );

    return Response.json(body, { status });
  });
  const client = queryClientCreate();
  client.mount();

  return {
    asked,
    client,
    seen: () => ({
      game: client
        .getQueryData(gameOptions('NPWR1_00').queryKey)
        ?.trophies.filter((trophy) => trophy.earned).length,
      stats: client.getQueryData(statsOptions.queryKey)?.trophies.length,
    }),
    /** The library's next answers wait for it. */
    hold:  (until: Promise<void>) => (held = until),
    watch: () => {
      const all = [
        new QueryObserver(client, statsOptions),
        new QueryObserver(client, gameOptions('NPWR1_00')),
      ];

      for (const one of all) one.subscribe(() => undefined);
    },
    // What the header of every page asks for, and all a tab asked again before.
    watchHeader: () => {
      new QueryObserver(client, profileOptions).subscribe(() => undefined);
      new QueryObserver(client, gamesOptions).subscribe(() => undefined);
    },
  };
};

const MINUTE = 60_000;

afterEach(() => {
  focusManager.setFocused(undefined);
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

test('a tab left open for a quiet hour asks Sony for no more than its header does', async () => {
  const quietHour = async (isWatching: boolean) => {
    cacheClear();
    const tab = tabOpen();
    tab.watchHeader();
    // Out of step with the library's poll, as a page opened later is.
    await vi.advanceTimersByTimeAsync(2 * MINUTE);
    if (isWatching) tab.watch();
    await vi.advanceTimersByTimeAsync(MINUTE);
    sony.calls = 0;
    tab.asked.length = 0;
    await vi.advanceTimersByTimeAsync(60 * MINUTE);
    tab.client.clear();
    tab.client.unmount();

    return { asked: tab.asked, calls: sony.calls };
  };
  const header = await quietHour(false);
  const all = await quietHour(true);

  expect(header.calls).toBeGreaterThan(0);
  expect(all.calls).toBe(header.calls);
  expect(all.asked).not.toContain('/api/stats');
  expect(all.asked).not.toContain('/api/stats/sync');
});

test('a title Sony never sends whole costs a quiet hour nothing more', async () => {
  sony.hasNew = sony.isListBehind = true;
  const tab = tabOpen(Date.parse('2026-01-03T00:00:00Z'));
  tab.watchHeader();
  await vi.advanceTimersByTimeAsync(2 * MINUTE);
  tab.watch();
  await vi.advanceTimersByTimeAsync(5 * MINUTE);

  sony.calls = 0;
  await vi.advanceTimersByTimeAsync(60 * MINUTE);
  expect(sony.calls).toBe(48);
});

test('what the library shows on a focus, the archive and the open game show too', async () => {
  const tab = tabOpen();
  tab.watchHeader();
  await vi.advanceTimersByTimeAsync(30_000);
  tab.watch();
  await vi.advanceTimersByTimeAsync(5000);

  sony.hasNew = true;
  focusManager.setFocused(false);
  await vi.advanceTimersByTimeAsync(30_000);
  focusManager.setFocused(true);
  await vi.advanceTimersByTimeAsync(2000);
  expect(tab.seen()).toStrictEqual({ game: 2, stats: 4 });
});

test('a new trophy reaches the archive and the open game while the tab is only looked at', async () => {
  const tab = tabOpen();
  tab.watchHeader();
  tab.watch();
  await vi.advanceTimersByTimeAsync(2 * MINUTE);
  expect(tab.seen()).toStrictEqual({ game: 1, stats: 2 });

  sony.hasNew = true;
  await vi.advanceTimersByTimeAsync(4 * MINUTE);
  expect(tab.seen()).toStrictEqual({ game: 2, stats: 4 });
});

test('a trophy counted before its list has it still reaches the archive and the open game', async () => {
  const tab = tabOpen(Date.parse('2026-01-02T00:00:00Z'));
  tab.watchHeader();
  tab.watch();
  sony.hasNew = sony.isListBehind = true;
  await vi.advanceTimersByTimeAsync(6 * MINUTE);
  expect(tab.seen()).toStrictEqual({ game: 1, stats: 2 });

  sony.isListBehind = false;
  await vi.advanceTimersByTimeAsync(5 * MINUTE);
  expect(tab.seen()).toStrictEqual({ game: 2, stats: 4 });

  // One that never agrees is let go after an hour.
  sony.isListBehind = true;
  tab.client.setQueryData(
    gameOptions('NPWR1_00').queryKey,
    (game) => game && { ...game, trophies: game.trophies.slice(0, 1) },
  );
  await vi.advanceTimersByTimeAsync(60 * MINUTE);
  tab.asked.length = 0;
  await vi.advanceTimersByTimeAsync(30 * MINUTE);
  expect(tab.asked).not.toContain('/api/games/NPWR1_00');
});

test('a tab open on a bought game, or on one not known yet, finds it once the list has it', async () => {
  sony.titles = [ 'Stray' ];
  sony.sent = sony.total = 1;
  const tab = tabOpen();
  tab.watchHeader();
  const open = [ 'PPSA0', 'NPWR2_00' ].map(
    (id) => new QueryObserver(tab.client, gameOptions(id)),
  );

  for (const one of open) one.subscribe(() => undefined);
  await vi.advanceTimersByTimeAsync(MINUTE);
  const ids = () => open.map((one) => one.getCurrentResult().data?.id);
  expect(ids()).toStrictEqual([ 'PPSA0', undefined ]);

  sony.titles = [ 'Stray', 'Sifu' ];
  sony.sent = sony.total = 2;
  await vi.advanceTimersByTimeAsync(5 * MINUTE);
  expect(ids()).toStrictEqual([ 'NPWR2_00', 'NPWR2_00' ]);
});

test('a library read that ends in a hidden tab asks for nothing more', async () => {
  const tab = tabOpen();
  tab.watchHeader();
  tab.watch();
  await vi.advanceTimersByTimeAsync(4 * MINUTE);

  const { promise, resolve } = Promise.withResolvers<void>();
  tab.hold(promise);
  tab.asked.length = 0;
  await vi.advanceTimersByTimeAsync(2 * MINUTE);
  expect(tab.asked).toContain('/api/games');
  focusManager.setFocused(false);
  resolve();
  await vi.advanceTimersByTimeAsync(MINUTE);
  expect(tab.asked).not.toContain('/api/stats');
});

test('a hidden tab asks for nothing', async () => {
  const tab = tabOpen();
  tab.watchHeader();
  tab.watch();
  await vi.advanceTimersByTimeAsync(2 * MINUTE);

  focusManager.setFocused(false);
  tab.asked.length = 0;
  await vi.advanceTimersByTimeAsync(60 * MINUTE);
  expect(tab.asked).toStrictEqual([]);
});
