import { expect, test } from 'vitest';

import { countNow, KYIV } from '../src/lib/years';
import { behindOf } from './paper-words';

const PLACE = { city: 'Kyiv', country: 'Ukraine', mode: 'remote' };

const at = (moment: string, since = '2018-05-16') => {
  const { place, years } = countNow(
    { place: PLACE, years: [{ name: 'Next.js', since }] },
    Temporal.Instant.from(moment).toZonedDateTimeISO(KYIV),
  );

  return [ years[ 0 ]?.count, /UTC(\S+),/.exec(place)?.[ 1 ] ];
};

// the moments are in UTC: Kyiv's midnight comes two hours before it in winter, three in summer
test.each([
  [ 'the last second before the year is full', '2027-05-15T20:59:59Z', 8, '+3' ],
  [ 'the first second it is full, by Kyiv', '2027-05-15T21:00:00Z', 9, '+3' ],
  [ 'the end of a December', '2026-12-31T21:59:59Z', 8, '+2' ],
  [ 'a new year alone adds none', '2026-12-31T22:00:00Z', 8, '+2' ],
  [ 'the last second of winter time', '2027-03-28T00:59:59Z', 8, '+2' ],
  [ 'the first of summer time', '2027-03-28T01:00:00Z', 8, '+3' ],
  [ 'the last second of summer time', '2027-10-31T00:59:59Z', 9, '+3' ],
  [ 'the first of winter time', '2027-10-31T01:00:00Z', 9, '+2' ],
])('%s', (_, moment, years, offset) => {
  expect(at(moment)).toEqual([ years, offset ]);
});

test('a tool since the first of a month is a year older on that day, not in the month before', () => {
  expect(at('2027-04-30T20:59:59Z', '2023-05-01')[ 0 ]).toBe(3);
  expect(at('2027-04-30T21:00:00Z', '2023-05-01')[ 0 ]).toBe(4);
});

test('the pdf behind the page is told line by line, and one that says the same is not', () => {
  const printed = {
    place: 'Kyiv, UTC+2',
    years: [
      { count: 3, name: 'Tailwind' },
      { count: 8, name: 'Next.js' },
    ],
  };

  expect(behindOf(printed, printed)).toEqual([]);
  expect(
    behindOf(printed, {
      place: 'Kyiv, UTC+3',
      years: [
        { count: 4, name: 'Tailwind' },
        { count: 8, name: 'Next.js' },
        { count: 1, name: 'Bun' },
      ],
    }),
  ).toEqual([
    'the pdf says «Kyiv, UTC+2», the page «Kyiv, UTC+3»',
    'the pdf says «Tailwind 3 years», the page «Tailwind 4 years»',
    'the pdf says «», the page «Bun 1 years»',
  ]);
});
