import { beforeEach, expect, test, vi } from 'vitest';

/**
 * What the library answers when Sony gives only part of it. psn-api is the one
 * thing mocked here besides the sign-in: the merge and the fallbacks are real.
 */

const sony = vi.hoisted(() => ({ playtime: true }));

vi.mock('psn-api', () => ({
  getPurchasedGames: () =>
    Promise.resolve({ data: { purchasedTitlesRetrieve: { games: [] } } }),
  getUserPlayedGames: () =>
    sony.playtime
      ? Promise.resolve({
          titles: [
            {
              category:           'ps5_native_game',
              lastPlayedDateTime: '2026-01-01T00:00:00Z',
              name:               'Sifu',
              playDuration:       'PT2H',
            },
          ],
        })
      : Promise.reject(new Error('html, not json')),
  getUserTitles: () =>
    Promise.resolve({
      trophyTitles: [
        {
          definedTrophies:     { bronze: 1, gold: 0, platinum: 0, silver: 0 },
          earnedTrophies:      { bronze: 1, gold: 0, platinum: 0, silver: 0 },
          lastUpdatedDateTime: '2026-01-01T00:00:00Z',
          npCommunicationId:   'NPWR1_00',
          progress:            100,
          trophyTitleIconUrl:  '',
          trophyTitleName:     'Sifu',
          trophyTitlePlatform: 'PS5',
        },
      ],
    }),
}));

vi.mock('./auth.ts', () => ({
  numberOr: Number,
  psnCall:  (_name: string, _field: string, call: () => unknown) => call(),
}));

const { gamesFetch } = await import('./psn.ts');

beforeEach(() => {
  sony.playtime = true;
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});

test('a failed playtime list costs the hours, not the library', async () => {
  const [ whole ] = await gamesFetch();
  expect(whole?.playSeconds).toBe(7200);

  sony.playtime = false;
  const [ game ] = await gamesFetch();
  expect(game).toMatchObject({ name: 'Sifu', playSeconds: null });
});
