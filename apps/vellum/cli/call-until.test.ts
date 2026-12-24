import { afterEach, expect, it, vi } from 'vitest';

import { callUntil } from './client.ts';

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

/** nothing but a clock of its own, so no test waits */
it('gives each reason its own time and tells of it, and ends though they take turns', async () => {
  vi.useFakeTimers();
  vi.stubEnv('VELLUM_URL', 'http://localhost:1');
  const start = Date.now();
  const isHand = () => {
    const at = Date.now() - start;

    return at < 20_000 || (at >= 25_000 && Math.floor(at / 1000) % 2 === 0);
  };
  vi.stubGlobal('fetch', async () =>
    Response.json(
      isHand()
        ? { error: 'dima has b4', held: 'b4', is: 'not now' }
        : { error: 'its file is broken', is: 'not now' },
      { status: 503 },
    ),
  );
  const told: (string | undefined)[] = [];
  const ends = callUntil(
    '/api/x',
    {},
    ({ held }) => (held ? 60_000 : 10_000),
    ({ held }) => told.push(held),
  ).then(
    () => 'done',
    () => Date.now() - start,
  );
  await vi.advanceTimersByTimeAsync(200_000);
  const after = await ends;
  expect(told.slice(0, 3)).toEqual([ 'b4', undefined, 'b4' ]);
  expect(after).toBeGreaterThan(25_000);
  expect(after).toBeLessThan(121_000);
});
