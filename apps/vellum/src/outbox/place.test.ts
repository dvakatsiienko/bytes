import { expect, it } from 'vitest';

import { placeAfter } from './place.ts';

it('stands after the presses before it when the clock went back in between', () => {
  const first = placeAfter(undefined, 2000, 'c');
  const second = placeAfter(first, 2000, 'b');
  const third = placeAfter(second, 1000, 'a');
  const fourth = placeAfter(third, 2001, '0');
  const all = [ first, second, third, fourth ];
  expect(all.toSorted((a, b) => (a < b ? -1 : 1))).toEqual(all);
});
