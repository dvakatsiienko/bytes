import { expect, it } from 'vitest';

import { rectsOf, seenWith } from '../../layout/index.ts';
import type { BlueprintPart } from '../../wire/index.ts';
import { holdOf } from './place.ts';

const box = (at: [number, number], more = {}): BlueprintPart => ({
  at,
  size: [ 120, 52 ],
  text: 'words',
  ...more,
});
const seenAs = (file: Record<string, BlueprintPart>) => {
  const parts = new Map(Object.entries(file));

  return {
    file:  parts,
    rects: rectsOf(seenWith(parts, new Set([ 's1' ])).parts),
  };
};
const level = box([ 0, 0 ], { level: true, size: [ 240, 72 ] });

it('holds the part nearest to the middle of his window, and none that he does not see', () => {
  const file = (off: number) =>
    seenAs({
      b1: box([ off, 0 ]),
      b2: box([ off + 300, 0 ]),
      b3: box([ off + 1200, 0 ]),
    });
  const holdAt = (x: number, w: number) =>
    holdOf(file(0), file(0), { h: 400, w, x, y: -200 });
  expect(holdAt(-300, 800)).toBe('b1');
  expect(holdAt(0, 800)).toBe('b2');
  // b3 is nearer to the middle and out of the window
  expect(holdAt(410, 780)).toBe('b2');
});

it('holds what he looks at in an open level, never the neighbour that a dig moves aside', () => {
  const b1 = box([ 300, 0 ]);
  // near the right edge, so the neighbour is the nearest part
  const middle = { h: 0, w: 0, x: 230, y: 36 };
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

  // a section in it moved with all it holds is one that moved
  const withSection = (at: [number, number]) =>
    seenAs({
      b2: row.b2,
      b4: box([ 16, 56 ], { in: 's2' }),
      b5: box([ 16, 120 ], { in: 's2' }),
      s1: level,
      s2: box(at, { in: 's1', size: [ 200, 200 ] }),
    });
  expect(
    holdOf(withSection([ 200, 56 ]), withSection([ 200, 600 ]), {
      h: 0,
      w: 0,
      x: 260,
      y: 120,
    }),
  ).toBe('b2');
});
