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
    s2: box([ 0, 1200 ], { size: [ 900, 900 ], text: 'one with a level' }),
    s3: box([ 1200, 0 ], level),
    s4: box([ 400, 100 ], { ...level, in: 's2' }),
    s5: box([ 0, 3000 ], {
      size: [ 320, 240 ],
      text: 'a title that takes all of its width',
    }),
  }),
);
const OPEN = new Set([ 's3', 's4' ]);

describe.each([ 'b1', 'b4', 's2', 's5' ])('%s', (id) => {
  const drawn = drawnWith(FILE, OPEN);
  const rect = drawn.rects.get(id) as Rect;
  const heldAt = (side: Side, [ x, y ]: readonly [number, number]) =>
    heldIn(drawn, FILE, OPEN, {
      corner: {
        x: (side.includes('e') ? rect.x + rect.w : rect.x) + x,
        y: (side.includes('s') ? rect.y + rect.h : rect.y) + y,
      },
      drawing: 1,
      id,
      side,
    });

  it.each(SIDES)(
    'by %s: it is drawn as it will be, near his hand, and no leap in it',
    (side) => {
      expect(drawn.seen.times).toBeGreaterThan(1);
      let before = heldAt(side, [ 0, 0 ]);
      expect(before?.rect).toEqual(rect);
      expect(before?.isPut).toBe(false);

      for (let by = 0; by <= 600; by += 20) {
        const out = [
          side.includes('w') ? -by : by,
          side.includes('n') ? -by : by,
        ] as const;
        const held = heldAt(side, out);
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
          },
          {},
        );
        if ('refused' in made) throw new Error(made.refused);
        const { rects } = drawnWith(made.canvas, OPEN, held.hold);
        const is = rects.get(id) as Rect;
        expect([ is.w, is.h ], `${ by } out`).toEqual([ held.rect.w, held.rect.h ]);

        // and nothing else moves by it, nor gets larger
        for (const [ other, was ] of drawn.rects)
          if (other !== id)
            expect(rects.get(other), `${ other }, ${ by } out`).toEqual(was);

        for (const long of [ 'w', 'h' ] as const)
          expect(Math.abs(held.rect[ long ] - before.rect[ long ])).toBeLessThan(
            60,
          );
        before = held;
      }
    },
  );
});
