import { expect, it } from 'vitest';

import { sizeFor } from './index.ts';

const lines = (count: number) =>
  Array.from({ length: count }, (_, index) => `line ${ index }`).join('\n');

it('gives a part the width its words read well in, and no more', () => {
  const size = (text: string, look?: string) =>
    sizeFor('box', { text, ...(look ? { look } : {}) });

  expect(size('ok')).toEqual({ size: [ 120, 52 ] });
  expect(size('')).toEqual({ size: [ 120, 52 ] });
  // a long word is not broken while a wider part holds it
  expect(size('Donaudampfschifffahrtsgesell')).toMatchObject({
    size: [ expect.any(Number), 52 ],
  });
  // one no part holds goes on in the next line
  expect(size('W'.repeat(40))).toMatchObject({ size: [ 308, 72 ] });
  expect(size(lines(6))).toMatchObject({ size: [ 120, 152 ] });
  expect(size(lines(7))).toEqual({ lines: 7 });
  expect(sizeFor('text', { text: lines(7) })).toEqual({ size: [ 120, 160 ] });
});
