import { expect, it } from 'vitest';

import { rectsOf, seenWith } from '../../layout/index.ts';
import type { CanvasPart } from '../../wire/index.ts';
import { holdOf } from './place.ts';

const box = (at: [number, number], more = {}): CanvasPart => ({
  at,
  size: [ 120, 52 ],
  text: 'words',
  ...more,
});
const seenAs = (file: Record<string, CanvasPart>) => {
  const parts = new Map(Object.entries(file));

  return {
    file:  parts,
    rects: rectsOf(seenWith(parts, new Set([ 's1' ])).parts),
  };
};
const level = box([ 0, 0 ], { level: true, size: [ 240, 72 ] });

it('holds what he looks at in an open level, never the neighbour that a dig moves aside', () => {
  const b1 = box([ 300, 0 ]);
  // near the right edge, so the neighbour is the nearest part
  const middle = { x: 230, y: 36 };
  const empty = seenAs({ b1, s1: level });
  const row = {
    b2: box([ 36, 56 ], { in: 's1' }),
    b3: box([ 200, 56 ], { in: 's1' }),
  };
  const filled = seenAs({ b1, s1: level, ...row });
  expect(holdOf(empty, filled, middle)).toBe('s1');

  // all of it laid out anew, then one alone moved
  const anew = seenAs({
    b1,
    b2: box([ 336, 56 ], { in: 's1' }),
    b3: box([ 500, 56 ], { in: 's1' }),
    s1: level,
  });
  expect(holdOf(filled, anew, middle)).toBe('b3');
  const one = seenAs({
    b1,
    b2: row.b2,
    b3: box([ 200, 300 ], { in: 's1' }),
    s1: level,
  });
  expect(holdOf(filled, one, middle)).toBe('b2');
});
