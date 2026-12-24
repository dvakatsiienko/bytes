import { describe, expect, it } from 'vitest';

import type { CanvasPart } from '../../wire/index.ts';
import { freeSpot, shapeIn } from '@/canvas/draw.ts';
import { drawnWith } from '@/canvas/view.ts';

const box = (
  at: [number, number],
  size: [number, number],
  more: object = {},
): CanvasPart => ({ at, size, text: 'a', ...more });
const file = new Map<string, CanvasPart>([
  [ 's1', box([ 0, 0 ], [ 400, 300 ]) ],
  [ 's2', box([ 600, 0 ], [ 240, 72 ], { level: true }) ],
  [ 'b1', box([ 40, 80 ], [ 120, 52 ], { in: 's2' }) ],
  [ 'b2', box([ 900, 0 ], [ 120, 52 ]) ],
]);
const NONE = new Set<string>();
const shapeOf = (
  id: string,
  from: [number, number],
  to?: [number, number],
  open = NONE,
) => {
  const at = ([ x, y ]: [number, number]) => ({ x, y });
  const drawn = drawnWith(file, open);

  return {
    drawn,
    shape: shapeIn(drawn, file, open, {
      from: at(from),
      id,
      to:   to && at(to),
    }),
  };
};

describe('a shape under his pen', () => {
  it.each([
    [ 'down and right', [ 100, 100 ], [ 220, 180 ]],
    [ 'up and left', [ 220, 180 ], [ 100, 100 ]],
    [ 'down and left', [ 220, 100 ], [ 100, 180 ]],
    [ 'up and right', [ 100, 180 ], [ 220, 100 ]],
  ] as const)(
    '%s is the same one, in the section he began in',
    (_, from, to) => {
      expect(shapeOf('b3', [ ...from ], [ ...to ]).shape).toMatchObject({
        at:   [ 100, 100 ],
        in:   's1',
        size: [ 120, 80 ],
      });
    },
  );

  it('is no smaller than a resize lets it be, on the side he drew to', () => {
    const { shape } = shapeOf('b3', [ 200, 200 ], [ 190, 190 ]);
    if (!shape || shape.closed !== undefined) throw new Error('no shape');
    const [ x, y ] = shape.at.map((at, axis) => at + (shape.size[ axis ] ?? 0));

    expect([ x, y ]).toEqual([ 200, 200 ]);
    expect(Math.min(...shape.size)).toBeGreaterThanOrEqual(20);
  });

  it('goes into no closed level, and into an open one', () => {
    expect(shapeOf('b3', [ 650, 30 ], [ 700, 60 ]).shape).toEqual({ closed: 's2' });

    const open = new Set([ 's2' ]);
    const { rects } = drawnWith(file, open);
    const { h = 0, x = 0, y = 0 } = rects.get('s2') ?? {};
    expect(
      shapeOf('b3', [ x + 8, y + h - 12 ], [ x + 90, y + h + 40 ], open).shape,
    ).toMatchObject({ in: 's2' });
  });

  it('beside an open level, is seen where it lands once it is in the file', () => {
    const open = new Set([ 's2' ]);
    const { shape } = shapeOf('b3', [ 900, 400 ], [ 1040, 480 ], open);
    if (!shape || shape.closed !== undefined) throw new Error('no shape');
    const then = new Map(file).set('b3', {
      at:   shape.at,
      pin:  true,
      size: shape.size,
      text: '',
    });
    expect(drawnWith(then, open, shape.hold).rects.get('b3')).toEqual(
      shape.landing,
    );
  });

  it.each([
    [ 'goes into the section he is at', [ 120, 52 ], true ],
    [ 'and beside it once it is full', [ 440, 180 ], false ],
  ] as const)('by keys %s', (_, size, isIn) => {
    const sheet = new Map<string, CanvasPart>([
      [ 's1', { at: [ 0, 0 ], size: [ 480, 240 ], text: 'page' }],
      [ 'b1', { at: [ 20, 48 ], in: 's1', size: [ ...size ], text: '' }],
    ]);
    const sight = { h: 900, w: 1440, x: 0, y: 0 };
    const { x, y } = freeSpot(drawnWith(sheet, NONE), 'b2', sight, 'b1');

    expect(x < 480 && y < 240).toBe(isIn);
  });

  it('by keys stands in sight on nothing, as near to the middle as there is room', () => {
    const drawn = drawnWith(file, NONE);
    const sight = { h: 600, w: 1000, x: 460, y: -274 };
    const { x, y } = freeSpot(drawn, 'b3', sight);
    const { shape } = shapeOf('b3', [ x, y ]);
    if (!shape || shape.closed !== undefined) throw new Error('no shape');
    const { rect } = shape;

    expect(
      [ ...drawn.rects.values() ].filter(
        (one) =>
          rect.x < one.x + one.w &&
          one.x < rect.x + rect.w &&
          rect.y < one.y + one.h &&
          one.y < rect.y + rect.h,
      ),
    ).toEqual([]);
    expect(shape.in).toBeUndefined();
  });
});
