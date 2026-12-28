import { afterEach, expect, test, vi } from 'vitest';
import { cleanup } from 'vitest-browser-react';
import { page } from 'vitest/browser';

import { type Answers, appRender } from './app.fixture.tsx';
import { archiveFixture, gamesFixture } from './campaign.fixture.ts';

/**
 * What a page claims while its data is missing, failed or old. Each case here
 * once read as a fact: an empty library, zero trophies, a good page thrown away.
 */

afterEach(() => {
  cleanup();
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
  const client = appRender(path, answers);
  await expect.poll(bodyText).toContain(content);
  await expect.poll(bodyText).not.toContain('reading…');

  for (const key of Object.keys(answers)) delete answers[ key ];
  await client.refetchQueries();

  await expect.poll(bodyText).toContain('could not refresh');
  expect(bodyText()).toContain(content);
  expect(bodyText()).not.toContain('could not read');
});

test.each([
  [ 'bought and never started', {}, 'not started' ],
  [ 'bought and played', { playSeconds: 60 }, '0/0 trophies' ],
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
  if (says === 'not started')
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
