import { expect, it } from 'vitest';

import { nameOf, restOf } from './src/facts.ts';

const NOW = new Date('2026-12-01T19:02:00');

it.each([
  ['an hour bench, 38 min left', 'benched', 38 * 60_000, 'in 38 min', 0.37],
  ['a bench, 61 s left', 'benched', 61_000, 'in 1 min', 0.983],
  ['a bench, 59 s left', 'benched', 59_000, 'in 1 min', 0.984],
  ['no quota, 13 days left', 'no quota', 13 * 86_400_000, 'in 13 days', 0.57],
  ['no quota, 10 h left', 'no quota', 10 * 3_600_000, 'in 10 h', 0.986],
  ['no quota, 25 h left', 'no quota', 25 * 3_600_000, 'in 1 day', 0.965],
] as const)('a resting engine reads %s', (_, state, left, span, done) => {
  const until = new Date(NOW.getTime() + left).toISOString();
  const rest = restOf({ state, until }, NOW);

  expect(rest?.in).toBe(span);
  expect(rest?.done).toBeCloseTo(done, 2);
});

it('says the day for a long wait and the time for a short one', () => {
  const at = (ms: number) =>
    restOf(
      {
        state: 'no quota',
        until: new Date(NOW.getTime() + ms).toISOString(),
      },
      NOW,
    )?.back;

  expect([at(13 * 86_400_000), at(38 * 60_000)]).toEqual([
    'back dec 14',
    'back at 19:40',
  ]);
});

it('names a card by its id when the label only dresses it up', () => {
  const entry = (id: string, label: string) => ({
    id,
    label,
    languages: [],
    voices: [],
  });

  expect([
    nameOf(entry('kokoro', 'Kokoro (local)')),
    nameOf(entry('system', 'macOS voice')),
  ]).toEqual(['kokoro', 'macOS voice']);
});
