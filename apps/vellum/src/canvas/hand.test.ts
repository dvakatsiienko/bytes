import { describe, expect, it } from 'vitest';

import { applyEdit } from '../../layout/index.ts';
import { SIDES } from '../../wire/index.ts';
import type { CanvasPart, Side } from '../../wire/index.ts';
import { heldIn } from '@/canvas/hand.ts';
import { drawnWith } from '@/canvas/view.ts';
import type { Rect } from '@/geometry';

const box = (at: [number, number], more = {}): CanvasPart => ({
  at,
  size: [ 240, 100 ],
  text: 'some words',
  ...more,
});
const level = { level: true, size: [ 240, 72 ] };
/** its two levels open, the top view is drawn larger, and one of them stands in a plain section */
const FILE = new Map<string, CanvasPart>(
  Object.entries({
    b1: box([ 0, 0 ]),
    b2: box([ 20, 60 ], { in: 's3' }),
    b3: box([ 1400, 900 ], { in: 's3' }),
    b4: box([ 40, 700 ], { in: 's2' }),
    b5: box([ 20, 60 ], { in: 's4' }),
    b6: box([ 700, 60 ], { in: 's4' }),
    b7: box([ 40, 80 ], { in: 's5' }),
    b8: box([ 100, 700 ]),
    s2: box([ 0, 1200 ], { size: [ 900, 900 ], text: 'one with a level' }),
    s3: box([ 1200, 0 ], level),
    s4: box([ 400, 100 ], { ...level, in: 's2' }),
    s5: box([ 0, 2600 ], {
      size: [ 320, 240 ],
      text: 'a title that takes all of its width',
    }),
  }),
);
const OPEN = new Set([ 's3', 's4' ]);

describe.each([ 'b1', 'b4', 'b8', 's2', 's5' ])('%s', (id) => {
  const drawn = drawnWith(FILE, OPEN);
  const rect = drawn.rects.get(id) as Rect;
  const heldAt = (
    side: Side,
    [ x, y ]: readonly [number, number],
    isEven = false,
  ) =>
    heldIn(drawn, FILE, OPEN, {
      corner: {
        x: (side.includes('e') ? rect.x + rect.w : rect.x) + x,
        y: (side.includes('s') ? rect.y + rect.h : rect.y) + y,
      },
      drawing: 1,
      id,
      isEven,
      side,
    });

  it.each([
    ...SIDES.map((side) => [ side, false ] as const),
    ...SIDES.map((side) => [ side, true ] as const),
  ])(
    'by %s, in its shape %s: it is drawn as it will be, near his hand, and no leap in it',
    (side, isEven) => {
      expect(drawn.seen.times).toBeGreaterThan(1);
      let before = heldAt(side, [ 0, 0 ], isEven);
      // the other length goes along on the grid, up to a few px off
      if (!isEven) {
        expect(before?.rect).toEqual(rect);
        expect(before?.isPut).toBe(false);
      }

      for (let by = 0; by <= 600; by += 20) {
        const out = [
          side.includes('w') ? -by : by,
          side.includes('n') ? -by : by,
        ] as const;
        const held = heldAt(side, out, isEven);
        if (!held?.resize || !before) throw new Error('not held');
        const made = applyEdit(
          FILE,
          {
            by:   'dima',
            does: 'resize',
            id:   'x',
            part: id,
            side,
            size: held.resize.size,
            ...(isEven && { isEven }),
          },
          {},
        );
        if ('refused' in made) throw new Error(made.refused);
        const { rects } = drawnWith(made.canvas, OPEN, held.hold);
        const is = rects.get(id) as Rect;
        expect(is, `${ by } out`).toEqual(held.rect);

        // and nothing else moves by it, nor gets larger
        for (const [ other, was ] of drawn.rects)
          if (other !== id)
            expect(rects.get(other), `${ other }, ${ by } out`).toEqual(was);

        // a section takes the width of its title with its first step, and in its shape a height to match
        if (!isEven || id !== 's5')
          for (const long of [ 'w', 'h' ] as const)
            expect(Math.abs(held.rect[ long ] - before.rect[ long ])).toBeLessThan(
              isEven ? 130 : 60,
            );
        before = held;
      }
    },
  );
});

it('leaves one he made larger by its top side where he sees it, while he moves another and takes that back', () => {
  const drawn = drawnWith(FILE, OPEN);
  const rect = drawn.rects.get('b8') as Rect;
  const larger = heldIn(drawn, FILE, OPEN, {
    corner:  { x: rect.x, y: rect.y - 160 },
    drawing: 1,
    id:      'b8',
    side:    'n',
  });
  if (!larger?.resize) throw new Error('not held');
  const his = { by: 'dima', id: 'x' } as const;
  const { side, size } = larger.resize;
  const made = applyEdit(
    FILE,
    { ...his, does: 'resize', part: 'b8', side, size },
    {},
  );
  if ('refused' in made) throw new Error(made.refused);
  const then = drawnWith(made.canvas, OPEN, larger.hold);
  const at = then.rects.get('b1') as Rect;
  const other = heldIn(then, made.canvas, OPEN, {
    corner:  { x: at.x - 400, y: at.y },
    drawing: 1,
    id:      'b1',
  });
  if (!other) throw new Error('not held');
  const moved = applyEdit(
    made.canvas,
    { ...his, at: other.at, does: 'move', in: null, part: 'b1' },
    {},
  );
  if ('refused' in moved) throw new Error(moved.refused);

  for (const file of [ moved.canvas, made.canvas ])
    expect(drawnWith(file, OPEN, other.hold).rects.get('b8')).toEqual(
      larger.rect,
    );
  expect(drawnWith(made.canvas, OPEN).rects.get('b8')).not.toEqual(larger.rect);
});
