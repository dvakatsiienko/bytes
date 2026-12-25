import { expect, test } from 'vitest';

import { hoursFormat, playtimeFormat } from './format.ts';

test('a playtime near the full hour never reads sixty minutes', () => {
  expect(playtimeFormat(7170)).toBe('2h 0m');
  expect(playtimeFormat(3590)).toBe('1h 0m');
  expect(playtimeFormat(5400)).toBe('1h 30m');
  expect(hoursFormat(0.995)).toBe('1h');
  expect(hoursFormat(0.5)).toBe('30m');
});
