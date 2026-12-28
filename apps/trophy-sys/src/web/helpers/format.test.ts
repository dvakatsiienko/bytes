import { expect, test } from 'vitest';

import { barRender, hoursFormat, playtimeFormat } from './format.ts';

test('a playtime near the full hour never reads sixty minutes', () => {
  expect(playtimeFormat(7170)).toBe('2h 0m');
  expect(playtimeFormat(3590)).toBe('1h 0m');
  expect(playtimeFormat(5400)).toBe('1h 30m');
  expect(hoursFormat(0.995)).toBe('1h');
  expect(hoursFormat(0.5)).toBe('30m');
});

// 10 a game and a group, 12 a trophy, 16 the level, 18 the open game.
test.each([ 10, 12, 16, 18 ])(
  'a bar of %i blocks is full at 100 and never before',
  (width) => {
    const emptyOf = (percent: number) =>
      barRender(percent, width).replaceAll('█', '').length;

    for (const percent of [ 0, 1, 95, 97, 99, 99.9 ])
      expect(emptyOf(percent), `${ percent } %`).toBeGreaterThan(0);
    expect(emptyOf(100)).toBe(0);
    expect(emptyOf(0)).toBe(width);
    expect(barRender(97, width)).toHaveLength(width);
  },
);
