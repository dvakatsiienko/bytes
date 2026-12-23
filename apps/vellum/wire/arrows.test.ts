import { getSmoothStepPath, Position } from '@xyflow/react';
import { expect, it } from 'vitest';

import { cornersOf, tanglesOf } from './arrows.ts';
import type { ArrowEnds } from './arrows.ts';
import type { Part } from './canvas.ts';

const box = (x: number, y: number, more = {}): Part => ({
  at:   [ x, y ],
  size: [ 100, 40 ],
  text: '',
  ...more,
});
const tangles = (parts: Record<string, Part>) =>
  Object.fromEntries(tanglesOf(new Map(Object.entries(parts))));

it('an arrow is told of when it runs behind a part, and not when it only comes near one', () => {
  const row = { a1: { from: 'b1', to: 'b2' }, b1: box(0, 0), b2: box(400, 0) };

  expect(tangles({ ...row, b3: box(200, 0) })).toEqual({
    a1: { along: [], behind: [ 'b3' ] },
  });
  // its edge on the line, a section around it, and one of its own ends in a section
  expect(tangles({ ...row, b3: box(200, 20) })).toEqual({});
  expect(tangles({ ...row, s1: box(150, -50, { size: [ 200, 200 ] }) })).toEqual(
    {},
  );
  expect(
    tangles({
      ...row,
      b1: box(50, 50, { in: 's1' }),
      s1: box(-50, -50, { size: [ 200, 200 ] }),
    }),
  ).toEqual({});
});

it('two arrows on one stretch are told of, a fork and a crossing are not', () => {
  const parts = { b1: box(0, 0), b2: box(400, 0), b3: box(800, 0) };

  // the way back runs over the way there
  expect(
    tangles({
      ...parts,
      a1: { from: 'b1', to: 'b2' },
      a2: { from: 'b3', to: 'b1' },
    }),
  ).toEqual({
    a1: { along: [ 'a2' ], behind: [] },
    a2: { along: [ 'a1' ], behind: [ 'b2' ] },
  });
  expect(
    tangles({
      ...parts,
      a1: { from: 'b1', to: 'b2' },
      a2: { from: 'b1', to: 'b4' },
      a3: { from: 'b5', to: 'b6' },
      b4: box(400, 200),
      b5: box(200, -200),
      b6: box(200, 300),
    }).a1,
  ).toBeUndefined();
});

it('the line is measured where the library draws it, with room for a bend and without', () => {
  const ends: ArrowEnds[] = [
    {
      from: { side: 'right', x: 0, y: 0 },
      to:   { side: 'left', x: 200, y: 90 },
    },
    {
      from: { side: 'left', x: 0, y: 0 },
      to:   { side: 'right', x: -30, y: 90 },
    },
    { from: { side: 'bottom', x: 0, y: 0 }, to: { side: 'top', x: 70, y: 40 } },
    {
      from: { side: 'top', x: 0, y: 0 },
      to:   { side: 'bottom', x: 70, y: -90 },
    },
  ];

  for (const one of ends) {
    const [ path ] = getSmoothStepPath({
      borderRadius:   0,
      sourcePosition: Position[ SIDES[ one.from.side ] ],
      sourceX:        one.from.x,
      sourceY:        one.from.y,
      targetPosition: Position[ SIDES[ one.to.side ] ],
      targetX:        one.to.x,
      targetY:        one.to.y,
    });
    const drawn = [ ...path.matchAll(/(?<x>-?[\d.]+)[ ,](?<y>-?[\d.]+)/gu) ].map(
      ({ groups }) => `${ Number(groups?.x) },${ Number(groups?.y) }`,
    );
    const ours = cornersOf(one).map(({ x, y }) => `${ x + 0 },${ y + 0 }`);
    // it leaves out a corner that lies on a straight piece
    expect(ours).toEqual(expect.arrayContaining(drawn));
    expect(drawn.length).toBeGreaterThanOrEqual(4);
  }
});
const SIDES = {
  bottom: 'Bottom',
  left:   'Left',
  right:  'Right',
  top:    'Top',
} as const;
