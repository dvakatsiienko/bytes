import { expect, it } from 'vitest';

import type { CanvasPart } from '../../wire/index.ts';
import { endAt } from '@/canvas/draw-arrow.ts';
import { drawnWith } from '@/canvas/view.ts';

const at = (
  x: number,
  y: number,
  w: number,
  h: number,
  more: object = {},
): CanvasPart => ({
  at:   [ x, y ],
  size: [ w, h ],
  text: '',
  ...more,
});
const FILE = new Map<string, CanvasPart>([
  [ 'b2', at(0, 0, 640, 440, { text: 'page' }) ],
  [ 'b1', at(40, 80, 200, 300) ],
  [ 's1', at(800, 0, 400, 300, { text: 'a section' }) ],
  [ 'b3', at(16, 50, 100, 52, { in: 's1' }) ],
  [ 's2', at(800, 400, 240, 72, { level: true, text: 'closed' }) ],
  [ 'b4', at(1064, 400, 120, 72) ],
]);
const drawn = drawnWith(FILE, new Set());

it.each([
  [ 'a part on a page', [ 100, 200 ], 8, undefined, 'b1' ],
  [ '3 px beside that part', [ 37, 200 ], 8, undefined, 'b1' ],
  [ 'the room of the page', [ 400, 200 ], 8, undefined, 'b2' ],
  [ 'the room of the page, from a part on it', [ 400, 200 ], 8, 'b1', undefined ],
  [ 'the edge of the page, from a part on it', [ 636, 200 ], 8, 'b1', 'b2' ],
  [ 'the room of a section', [ 1100, 200 ], 8, 'b1', 's1' ],
  [ 'the room of a section, from a part in it', [ 1100, 200 ], 8, 'b3', undefined ],
  [ 'far out, a section’s title over a part', [ 830, 20 ], 40, undefined, 's1' ],
  [ 'far out, a closed level beside a part', [ 1030, 440 ], 40, undefined, 's2' ],
  [ 'the desk', [ 700, 700 ], 8, undefined, undefined ],
] as const)('an arrow let go over %s', (_, [ x, y ], slack, from, end) => {
  expect(endAt(drawn, { x, y }, slack, from)).toBe(end);
});
