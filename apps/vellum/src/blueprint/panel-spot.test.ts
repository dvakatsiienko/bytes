import { expect, it } from 'vitest';

import { panelSpot } from '@/blueprint/panel-spot.ts';
import type { Rect } from '@/geometry';

const SIZE = { h: 44, w: 184 };
const FREE: Rect = { h: 700, w: 1400, x: 12, y: 72 };
const isOver = (one: Rect, other: Rect) =>
  one.x < other.x + other.w &&
  one.x + one.w > other.x &&
  one.y < other.y + other.h &&
  one.y + one.h > other.y;

it.each<[string, Rect, readonly Rect[]]>([
  [ 'in the middle', { h: 60, w: 120, x: 600, y: 400 }, []],
  [ 'at the lower right', { h: 60, w: 120, x: 1290, y: 710 }, []],
  [ 'at the upper left', { h: 60, w: 120, x: 12, y: 72 }, []],
  [
    'with marks round it',
    { h: 60, w: 120, x: 600, y: 400 },
    [
      { h: 24, w: 200, x: 560, y: 480 },
      { h: 24, w: 200, x: 560, y: 360 },
    ],
  ],
])(
  'stands beside a part %s, whole in the window and over none of it',
  (_, anchor, marks) => {
    const at = panelSpot(SIZE, {
      anchor,
      free:   FREE,
      never:  [ anchor, ...marks ],
      others: [],
    });
    const panel = { ...at, ...SIZE };
    expect([ anchor, ...marks ].filter((one) => isOver(panel, one))).toEqual([]);
    expect(at.x).toBeGreaterThanOrEqual(FREE.x);
    expect(at.y).toBeGreaterThanOrEqual(FREE.y);
    expect(at.x + SIZE.w).toBeLessThanOrEqual(FREE.x + FREE.w);
    expect(at.y + SIZE.h).toBeLessThanOrEqual(FREE.y + FREE.h);
    // near enough to be seen as its own
    expect(Math.abs(at.y - anchor.y)).toBeLessThan(200);
  },
);

/** an arrow as the window has it: pieces a few px wide */
const lineDown = (x: number): Rect => ({ h: 700, w: 4, x, y: 72 });
it('stands beside an arrow that leaves the part, and still near the part where arrows run everywhere', () => {
  const anchor = { h: 60, w: 120, x: 600, y: 400 };
  const spotWith = (lines: readonly Rect[]) =>
    panelSpot(SIZE, { anchor, free: FREE, lines, never: [ anchor ], others: [] });
  const leaving = { ...lineDown(658), h: 240, y: 460 };
  const at = spotWith([ leaving ]);
  expect(isOver({ ...at, ...SIZE }, leaving)).toBe(false);
  expect(Math.abs(at.y - anchor.y)).toBeLessThan(200);

  const amid = spotWith(
    Array.from({ length: 28 }, (_, index) => lineDown(20 + index * 50)),
  );
  expect(amid.isClear).toBe(true);
  expect(Math.hypot(amid.x - anchor.x, amid.y - anchor.y)).toBeLessThan(200);
});

it('finds the room beside a part that is nearly as large as the window, and says when there is none', () => {
  const large = { h: 560, w: 1400, x: 12, y: 72 };
  const spotFor = (anchor: Rect) =>
    panelSpot(SIZE, { anchor, free: FREE, never: [ anchor ], others: [] });
  const at = spotFor(large);
  expect(at.isClear).toBe(true);
  expect(isOver({ ...at, ...SIZE }, large)).toBe(false);
  expect(spotFor(FREE).isClear).toBe(false);
  // the card and the bars leave a strip that is lower than itself
  const low = { ...FREE, h: SIZE.h - 1 };
  expect(
    panelSpot(SIZE, { anchor: low, free: low, never: [], others: [] }).isClear,
  ).toBe(false);
});

it('goes over another part only where nothing else is near', () => {
  const anchor = { h: 60, w: 120, x: 600, y: 400 };
  const below = { h: 80, w: 400, x: 460, y: 464 };
  const at = panelSpot(SIZE, {
    anchor,
    free:   FREE,
    never:  [ anchor ],
    others: [ below ],
  });
  expect(isOver({ ...at, ...SIZE }, below)).toBe(false);
});
