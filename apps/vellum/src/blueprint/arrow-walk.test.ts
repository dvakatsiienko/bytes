import { expect, it } from 'vitest';

import type { BlueprintPart } from '../../wire/index.ts';
import { arrowAt, arrowBeside } from '@/blueprint/place.ts';
import { drawnWith } from '@/blueprint/view.ts';

const box = (x: number, y = 0): BlueprintPart => ({
  at:   [ x, y ],
  size: [ 100, 60 ],
  text: '',
});
const drawn = drawnWith(
  new Map<string, BlueprintPart>([
    [ 'b1', box(0) ],
    [ 'b2', box(200) ],
    [ 'b3', box(400) ],
    [ 'b4', box(200, 300) ],
    [ 'a1', { from: 'b1', fromAt: 'right 50', to: 'b2', toAt: 'left 50' }],
    [ 'a2', { from: 'b2', fromAt: 'left 50', to: 'b1', toAt: 'right 50' }],
    [ 'a3', { from: 'b2', to: 'b3' }],
    [ 'a4', { from: 'b2', to: 'b4' }],
  ]),
  new Set(),
);

const line = (x: number, y: number, long: number, tall = 0) => ({
  corners: [
    { x, y },
    { x: x + long, y: y + tall },
  ],
});
/** three in a row, the first two on one spot, and one that hangs under them */
const ROW = new Map([
  [ 'a1', line(100, 30, 100) ],
  [ 'a2', line(200, 30, -100) ],
  [ 'a3', line(300, 30, 100) ],
  [ 'a4', line(250, 60, 0, 240) ],
]);

it.each([
  [ 'a1', 'ArrowRight', 'a2' ],
  [ 'a2', 'ArrowRight', 'a3' ],
  [ 'a4', 'ArrowRight', 'a3' ],
  [ 'a3', 'ArrowLeft', 'a1' ],
  [ 'a2', 'ArrowLeft', 'a1' ],
  [ 'a1', 'ArrowLeft', undefined ],
  [ 'a3', 'ArrowDown', 'a4' ],
  [ 'a3', 'ArrowUp', undefined ],
] as const)('from the arrow %s %s leads to %s', (from, way, to) => {
  expect(arrowBeside(ROW, from, way)).toBe(to);
});

it('goes past an arrow with no number yet', () => {
  expect(arrowBeside(ROW, 'a1', 'ArrowRight', [ 'a2' ])).toBe('a3');
});

it('goes from a part to an arrow that leaves it, else to one that comes, never to one with no number yet', () => {
  expect(
    [ 'b2', 'b3', 'b4' ].map((id) => arrowAt(drawn.parts, drawn.near.routes, id)),
  ).toEqual([ 'a2', 'a3', 'a4' ]);
  expect(arrowAt(drawn.parts, drawn.near.routes, 'b2', [ 'a2' ])).toBe('a3');
  expect(arrowAt(drawn.parts, drawn.near.routes, 'b4', [ 'a4' ])).toBeUndefined();
});
