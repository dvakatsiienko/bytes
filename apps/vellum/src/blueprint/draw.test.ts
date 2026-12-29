import { describe, expect, it } from 'vitest';

import type { BlueprintPart } from '../../wire/index.ts';
import { freeSpot, shapeIn } from '@/blueprint/draw.ts';
import { drawnWith } from '@/blueprint/view.ts';

const box = (
  at: [number, number],
  size: [number, number],
  more: object = {},
): BlueprintPart => ({ at, size, text: 'a', ...more });
const file = new Map<string, BlueprintPart>([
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

  it.each([
    [ 'b3', [ 101, 203 ], [ 91, 197 ]],
    [ 's3', [ 101, 103 ], [ 131, 122 ]],
    [ 'c3', [ 101, 103 ], [ 102, 104 ]],
  ] as const)(
    '%s begins right where he pressed and ends right under his mouse, however small',
    (id, from, to) => {
      const { shape } = shapeOf(id, [ ...from ], [ ...to ]);
      if (!shape || shape.closed !== undefined) throw new Error('no shape');
      const size = from.map((at, axis) =>
        Math.max(4, Math.abs(at - (to[ axis ] ?? 0))),
      );

      expect(shape).toMatchObject({
        at: from.map((at, axis) => {
          const is = to[ axis ] ?? 0;

          return is < at ? at - (size[ axis ] ?? 0) : at;
        }),
        size,
      });
    },
  );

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
    const sheet = new Map<string, BlueprintPart>([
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

  it('with a level open, by keys it goes into that one and stands on nothing in it', () => {
    const large = new Map(file)
      .set('b1', box([ 40, 80 ], [ 2400, 1600 ], { in: 's2' }))
      .set('b2', box([ 900, 0 ], [ 120, 52 ]))
      .set('b5', box([ 0, 700 ], [ 240, 120 ]))
      .set('b6', box([ 0, 1100 ], [ 240, 120 ]));
    const open = new Set([ 's2' ]);
    const drawn = drawnWith(large, open);
    const under = drawn.rects.get('b6') ?? { h: 0, w: 0, x: 0, y: 0 };
    const sight = {
      h: 1200,
      w: 1600,
      x: under.x + under.w / 2 - 800,
      y: under.y + under.h / 2 - 600,
    };

    for (const id of [ 'b7', 't1', 'c1' ]) {
      const from = freeSpot(drawn, id, sight);
      const shape = shapeIn(drawn, large, open, { from, id });
      if (!shape || shape.closed !== undefined) throw new Error('no shape');
      const { rect } = shape;
      expect(shape.in).toBe('s2');
      expect(
        [ ...drawn.near.rects ].flatMap(([ one, on ]) =>
          one !== 's2' &&
          rect.x < on.x + on.w &&
          on.x < rect.x + rect.w &&
          rect.y < on.y + on.h &&
          on.y < rect.y + rect.h
            ? [ one ]
            : [],
        ),
      ).toEqual([]);
    }
  });
});
