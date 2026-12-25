import { afterEach, expect, test, vi } from 'vitest';
import { cleanup } from 'vitest-browser-react';
import { page } from 'vitest/browser';

import type { Game } from '../shared/types.ts';
import { type Answers, appRender } from './app.fixture.tsx';
import { gamesFixture } from './campaign.fixture.ts';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const [ one, two ] = gamesFixture as [Game, Game];

const signedIn = (extra: Answers): Answers => ({
  'GET /admin/session': () => ({ authed: true }),
  'GET /games?all=1':   () => [ one, two ],
  'GET /settings':      () => ({ effortHideUntouched: false }),
  ...extra,
});

const hide = (game: Game) =>
  page.getByRole('button', { name: `hide ${ game.name }`, exact: true });

/** A flip the test answers by hand, one resolver per request sent. */
const flipsHeld = () => {
  const sent: PromiseWithResolvers<unknown>[] = [];
  const answer = () => {
    const held = Promise.withResolvers<unknown>();
    sent.push(held);

    return held.promise;
  };

  return { answer, sent };
};

const lockedCount = () => document.body.textContent?.split('[·] …').length;

test('two games hidden quickly both unlock, one request after the other', async () => {
  const { answer, sent } = flipsHeld();
  appRender('/console', signedIn({ 'POST /admin/hidden': answer }));

  await hide(one).click();
  await hide(two).click();
  await expect.poll(lockedCount).toBe(3);
  expect(sent).toHaveLength(1);

  sent[ 0 ]?.resolve({});
  await expect.poll(() => sent.length).toBe(2);
  sent[ 1 ]?.resolve({});

  await expect.poll(lockedCount).toBe(1);
});

test('the refusal of an earlier press is shown', async () => {
  const { answer, sent } = flipsHeld();
  appRender('/console', signedIn({ 'POST /admin/hidden': answer }));

  await hide(one).click();
  await hide(two).click();
  await expect.poll(() => sent.length).toBe(1);
  sent[ 0 ]?.reject(new Error('the store is full'));
  await expect.poll(() => sent.length).toBe(2);
  sent[ 1 ]?.resolve({});

  await expect
    .element(page.getByText('the store is full', { exact: false }))
    .toBeVisible();
});

test('a refusal stays through a press on another title, and goes with its own', async () => {
  const { answer, sent } = flipsHeld();
  appRender('/console', signedIn({ 'POST /admin/hidden': answer }));
  const refusal = page.getByText(`${ one.name }: the store is full`, {
    exact: false,
  });

  await hide(one).click();
  await expect.poll(() => sent.length).toBe(1);
  sent[ 0 ]?.reject(new Error('the store is full'));
  await expect.element(refusal).toBeVisible();

  await hide(two).click();
  await expect.poll(() => sent.length).toBe(2);
  sent[ 1 ]?.resolve({});
  await expect.poll(lockedCount).toBe(1);
  await expect.element(refusal).toBeVisible();

  await hide(one).click();
  await expect.element(refusal).not.toBeInTheDocument();
});

test('two refused presses leave both rows as they were', async () => {
  const { answer, sent } = flipsHeld();
  const answers = signedIn({ 'POST /admin/hidden': answer });
  appRender('/console', answers);

  await hide(one).click();
  await hide(two).click();
  await expect.poll(() => sent.length).toBe(1);
  // The server is gone, so no fresh list comes to put the rows right.
  delete answers[ 'GET /games?all=1' ];
  sent[ 0 ]?.reject(new Error('the store is full'));
  await expect.poll(() => sent.length).toBe(2);
  sent[ 1 ]?.reject(new Error('the store is full'));

  await expect.poll(lockedCount).toBe(1);
  await expect.element(hide(one)).toBeVisible();
  await expect.element(hide(two)).toBeVisible();
  await expect
    .element(
      page.getByText(`${ one.name } and 1 more: the store is full`, {
        exact: false,
      }),
    )
    .toBeVisible();
});

test('nothing can be hidden in bulk until a filter names it', async () => {
  appRender('/console', signedIn({}));
  await expect.element(hide(one)).toBeVisible();

  const all = page.getByRole('button', {
    name:  'hide all matching',
    exact: true,
  });
  const none = page.getByRole('button', { name: 'unhide all matching' });
  await expect.element(all).toBeDisabled();
  await expect.element(none).toBeDisabled();

  await page.getByPlaceholder('filter by name…').fill('number 1');
  await expect.element(all).toBeEnabled();
  await expect.element(none).toBeEnabled();
});

test('the list tells loading, refused and filtered to nothing apart', async () => {
  const slow = Promise.withResolvers<unknown>();
  const answers = signedIn({ 'GET /games?all=1': () => slow.promise });
  appRender('/console', answers);

  await expect.element(page.getByText('reading the library…')).toBeVisible();
  expect(document.body.textContent).toMatch(
    /games · --.*matching--hidden--total--.*showing -- of --/u,
  );

  slow.reject(new Error('psn is out'));
  await expect
    .element(page.getByText('could not read the library'))
    .toBeVisible();

  answers[ 'GET /games?all=1' ] = () => [ one ];
  await page.getByRole('button', { name: 'try again' }).click();
  await expect.element(hide(one)).toBeVisible();

  await page.getByPlaceholder('filter by name…').fill('zzz');
  await expect
    .element(page.getByText('no title matches', { exact: false }))
    .toBeVisible();
});
