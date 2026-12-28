import { expect, it } from 'vitest';

import { nameOf, previewLockOf, restOf } from './src/facts.ts';

const NOW = new Date('2026-12-01T19:02:00');

it.each([
  [
    'an hour bench, 38 min left',
    'kokoro',
    'benched',
    38 * 60_000,
    'in 38 min',
    0.37,
  ],
  [ 'a bench, 61 s left', 'kokoro', 'benched', 61_000, 'in 1 min', 0.983 ],
  [ 'a bench, 59 s left', 'kokoro', 'benched', 59_000, 'in 1 min', 0.984 ],
  [
    'elevenlabs out of quota, 13 days left',
    'elevenlabs',
    'no quota',
    13 * 86_400_000,
    'in 13 days',
    0.57,
  ],
  [
    'elevenlabs out of quota, 10 h left',
    'elevenlabs',
    'no quota',
    10 * 3_600_000,
    'in 10 h',
    0.986,
  ],
  [
    'fish out of quota, 20 min left',
    'fish',
    'no quota',
    20 * 60_000,
    'in 20 min',
    0.667,
  ],
] as const)(
  'a resting engine reads %s',
  (_, engine, state, left, span, done) => {
    const until = new Date(NOW.getTime() + left).toISOString();
    const rest = restOf(engine, { state, until }, NOW);

    expect(rest?.in).toBe(span);
    expect(rest?.done).toBeCloseTo(done, 2);
  },
);

it('says the day for a long wait and the time for a short one', () => {
  const at = (ms: number) =>
    restOf(
      'elevenlabs',
      {
        state: 'no quota',
        until: new Date(NOW.getTime() + ms).toISOString(),
      },
      NOW,
    )?.back;

  expect([ at(13 * 86_400_000), at(38 * 60_000) ]).toEqual([
    'back dec 14',
    'back at 19:40',
  ]);
});

it('says why a voice can’t be previewed, the daemon down before all else', () => {
  expect([
    previewLockOf(true, { state: 'live' }),
    previewLockOf(false, { state: 'no key' }),
    previewLockOf(false, { state: 'no quota' }),
    previewLockOf(false, { state: 'benched' }),
    previewLockOf(false, { state: 'live' }),
    previewLockOf(false),
  ]).toEqual([
    "x-speak isn't running",
    'no api key: nothing to preview',
    'out of quota: nothing to preview',
    'resting: nothing to preview',
    undefined,
    undefined,
  ]);
});

it('names a card by its id when the label only dresses it up', () => {
  const entry = (id: string, label: string) => ({
    id,
    label,
    languages: [],
    voices:    [],
  });

  expect([
    nameOf(entry('kokoro', 'Kokoro (local)')),
    nameOf(entry('system', 'macOS voice')),
  ]).toEqual([ 'kokoro', 'macOS voice' ]);
});
