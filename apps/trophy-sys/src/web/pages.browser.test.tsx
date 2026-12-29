import { afterEach, expect, test, vi } from 'vitest';
import { cleanup } from 'vitest-browser-react';
import { page, userEvent } from 'vitest/browser';

import type { Trophy } from '../shared/types.ts';
import { type Answers, appRender } from './app.fixture.tsx';
import { archiveFixture, gamesFixture } from './campaign.fixture.ts';
import { queryClientCreate } from './hooks/queries.ts';

/**
 * What a page claims while its data is missing, failed or old. Each case here
 * once read as a fact: an empty library, zero trophies, a good page thrown away.
 */

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

// An empty src warns once per row; a blank picture is what the test needs.
const games = gamesFixture.map((game) => ({ ...game, iconUrl: 'data:,' }));
const [ first ] = games;
if (!first) throw new Error('the fixture holds games');

const healthy = (): Answers => ({
  'GET /games': () => games,
  ...Object.fromEntries(
    games.map((game) => [
      `GET /games/${ game.id }`,
      () => ({ ...game, groups: [], trophies: [] }),
    ]),
  ),
  'GET /profile': () => ({
    accountId:     '1',
    earned:        { bronze: 4, gold: 3, platinum: 2, silver: 1 },
    level:         300,
    levelProgress: 50,
    tier:          4,
    total:         10,
  }),
  'GET /settings': () => ({ effortHideUntouched: false }),
  'GET /stats':    () => archiveFixture,
});

const bodyText = () => document.body.textContent ?? '';

test.each([ '/library', `/library/${ first.id }` ])(
  'a failed load of %s says so, and reads again on a press',
  async (path) => {
    const answers: Answers = {};
    appRender(path, answers);

    await expect
      .element(page.getByText('could not read the library'))
      .toBeVisible();
    expect(bodyText()).not.toContain('no titles to show');

    Object.assign(answers, healthy());
    await page.getByRole('button', { name: 'try again' }).click();

    await expect
      .element(
        page.getByRole('navigation').getByText(first.name, { exact: true }),
      )
      .toBeVisible();
    await expect
      .element(page.getByPlaceholder('filter trophies…'))
      .toBeVisible();
  },
);

test.each([
  [ '/journal', 'every trophy you have earned' ],
  [ '/campaign', 'trophies from' ],
  [ `/library/${ first.id }`, 'trophies' ],
])('a failed refresh keeps %s on screen', async (path, content) => {
  const answers = healthy();
  const { client } = appRender(path, answers);
  await expect.poll(bodyText).toContain(content);
  await expect.poll(bodyText).not.toContain('reading…');

  for (const key of Object.keys(answers)) delete answers[ key ];
  await client.refetchQueries();

  await expect.poll(bodyText).toContain('could not refresh');
  expect(bodyText()).toContain(content);
  expect(bodyText()).not.toContain('could not read');
});

test('a link to no game says so, and is asked for once', async () => {
  let asked = 0;
  vi.useFakeTimers({ shouldAdvanceTime: true });
  appRender(
    '/library/NPWR99999_00',
    {
      ...healthy(),
      'GET /games/NPWR99999_00': () => {
        asked += 1;

        return Response.json({ error: 'game not found' }, { status: 404 });
      },
    },
    queryClientCreate(),
  );

  await expect.element(page.getByText('game not found')).toBeVisible();
  expect(bodyText()).not.toContain('try again');
  // The list beside it is the way back.
  expect(bodyText()).toContain(first.name);

  await vi.advanceTimersByTimeAsync(11 * 60_000);
  document.dispatchEvent(new Event('visibilitychange'));
  window.dispatchEvent(new Event('visibilitychange'));
  await vi.advanceTimersByTimeAsync(5000);
  expect(asked).toBe(1);
  expect(bodyText()).toContain('game not found');
});

test('the journal left open shows a trophy earned since, with no reload', async () => {
  const [ last ] = archiveFixture.trophies.slice(-1);
  if (!last) throw new Error('the fixture holds trophies');
  const answers = healthy();
  vi.useFakeTimers({ shouldAdvanceTime: true });
  appRender('/journal', answers, queryClientCreate());
  await expect.poll(bodyText).toContain('every trophy you have earned');
  expect(bodyText()).not.toContain('2027');

  answers[ 'GET /games' ] = () => [
    { ...first, lastPlayedAt: '2027-03-05T12:00:00Z' },
    ...games.slice(1),
  ];
  answers[ 'GET /stats' ] = () => ({
    ...archiveFixture,
    trophies: [
      ...archiveFixture.trophies,
      { ...last, at: '2027-03-05T12:00:00Z' },
    ],
  });
  await vi.advanceTimersByTimeAsync(6 * 60_000);
  await expect.poll(bodyText).toContain('2027');
});

const trophyOf = (id: number, name: string): Trophy => ({
  detail:   '',
  earned:   false,
  earnedAt: null,
  grade:    'bronze',
  group:    'default',
  hidden:   false,
  iconUrl:  'data:,',
  id,
  name,
  progress: null,
  rarity:   10,
});

test('a trophy filter stays with its game, through a refresh too', async () => {
  const [ , second ] = games;
  if (!second) throw new Error('the fixture holds two games');
  const sets = new Map([
    [ first.id, [ trophyOf(1, 'find a flag'), trophyOf(2, 'swim') ]],
    [ second.id, [ trophyOf(1, 'climb'), trophyOf(2, 'dive') ]],
  ]);
  const answers = healthy();

  for (const game of [ first, second ])
    answers[ `GET /games/${ game.id }` ] = () => ({
      ...game,
      groups:   [],
      trophies: sets.get(game.id),
    });
  const { client, history } = appRender(`/library/${ first.id }`, answers);
  const box = page.getByPlaceholder('filter trophies…');
  const rowOf = (name: string) =>
    page.getByRole('navigation').getByText(name, { exact: true });
  const filterTyped = async (words: string, isShown: string) => {
    await box.fill(words);
    await expect.poll(bodyText).toContain('showing 1 of');
    expect(bodyText()).toContain(isShown);
  };
  const isWhole = async (...names: string[]) => {
    for (const name of names) await expect.poll(bodyText).toContain(name);
    await expect.element(box).toHaveValue('');
    expect(bodyText()).not.toContain('showing 1 of');
  };

  await expect.poll(bodyText).toContain('find a flag');
  await filterTyped('flag', 'find a flag');
  sets.get(first.id)?.push(trophyOf(3, 'plant a tree'));
  await client.refetchQueries();
  await expect.poll(bodyText).toContain('showing 1 of 3');
  await expect.element(box).toHaveValue('flag');

  await rowOf(second.name).click();
  await isWhole('climb', 'dive');

  await filterTyped('climb', 'climb');
  rowOf(first.name).element().closest('button')?.focus();
  await userEvent.keyboard('{Enter}');
  await isWhole('find a flag', 'swim');

  await filterTyped('swim', 'swim');
  history.back();
  await isWhole('climb', 'dive');
});

test.each([
  [ 'bought and never started', {}, 'no trophies yet' ],
  [ 'bought and played', { playSeconds: 60 }, '0/0 trophies' ],
  [ 'bought, its hours not read', { isPlaytimeMissing: true }, '0/0 trophies' ],
  [
    'bought and opened once',
    { playSeconds: 0, playedAt: '2026-01-02T00:00:00Z' },
    '0/0 trophies',
  ],
  [
    'started, with nothing earned',
    { defined: { bronze: 12, gold: 0, platinum: 0, silver: 0 }, source: 'psn' },
    '0/12 trophies',
  ],
])('a game %s says so', async (_name, facts, says) => {
  const none = { bronze: 0, gold: 0, platinum: 0, silver: 0 };
  const game = {
    ...first,
    defined:      none,
    earned:       none,
    lastPlayedAt: '',
    playedAt:     null,
    playSeconds:  null,
    progress:     0,
    source:       'psn-purchased',
    ...facts,
  };
  appRender(`/library/${ first.id }`, {
    ...healthy(),
    'GET /games':                   () => [ game ],
    [ `GET /games/${ first.id }` ]: () => ({ ...game, groups: [], trophies: [] }),
  });

  await expect
    .poll(() => document.querySelector('main > section')?.textContent)
    .toContain(says);
  if (says === 'no trophies yet')
    expect(document.querySelector('main > section')?.textContent).not.toContain(
      '0/0',
    );
});

test('nothing is counted as zero before it is read', async () => {
  const never = () => Promise.withResolvers().promise;
  appRender('/campaign', {
    'GET /games':    never,
    'GET /profile':  never,
    'GET /settings': never,
    'GET /stats':    never,
  });
  await expect.poll(bodyText).toContain('-- titles synced');
  await expect.poll(bodyText).toContain('titles played');

  const counted = [ ...document.querySelectorAll('.panel') ]
    .slice(0, 2)
    .map((panel) => panel.textContent ?? '');
  expect(counted.join(' ')).toMatch(/PLT--.*TOTAL--.*trophies--.*platinums--/u);

  // The table is the same chart, so it waits with it instead of drawing zeros.
  await page.getByText('table', { exact: true }).first().click();
  expect(document.querySelector('main table')).toBe(null);
});

test('charts draw from the rows there are, date or no date', async () => {
  appRender('/campaign', {
    ...healthy(),
    'GET /stats': () => ({ ...archiveFixture, syncedAt: null }),
  });

  await expect
    .poll(() => document.querySelectorAll('svg').length)
    .toBeGreaterThan(5);
  expect(bodyText()).not.toContain('it reads every title');
});

test('an empty journal waits for the archive, and asks for no press', async () => {
  appRender('/journal', {
    ...healthy(),
    'GET /stats': () => ({
      ...archiveFixture,
      remaining: [],
      syncedAt:  null,
      trophies:  [],
    }),
  });

  await expect
    .element(page.getByText('building the trophy archive', { exact: false }))
    .toBeVisible();
});
