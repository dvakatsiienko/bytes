import { expect, it } from 'vitest';

import type { BlueprintPart } from '../wire/index.ts';
import {
  faultsOf,
  groundsIn,
  rectsOf,
  routesAfter,
  routesOf,
} from './index.ts';

const at = (
  x: number,
  y: number,
  w: number,
  h: number,
  more: object = {},
): BlueprintPart => ({ at: [ x, y ], size: [ w, h ], text: '', ...more });
const PAGE = new Map<string, BlueprintPart>([
  [ 'b1', at(40, 80, 200, 300) ],
  [ 'b2', at(0, 0, 640, 440, { text: 'page' }) ],
  [ 'b3', at(360, 80, 240, 300) ],
  [ 'a1', { from: 'b1', to: 'b3' }],
]);

it('an arrow between two parts on a page runs straight over it, and nothing is wrong', () => {
  expect([ ...groundsIn(PAGE, rectsOf(PAGE)) ]).toEqual([ 'b2' ]);
  expect(routesOf(PAGE).get('a1')?.corners).toHaveLength(2);
  expect(faultsOf(PAGE)).toEqual([]);
});

it.each([
  [ 'half over it', { b1: at(-40, 80, 200, 300) }],
  [ 'as large as it', { b1: at(0, 0, 640, 440) }],
])('one that stands %s stands on no ground, and that is a fault', (_, more) => {
  const parts = new Map([ ...PAGE, ...Object.entries(more) ]);
  expect(faultsOf(parts).map(({ is }) => is)).toContain('on each other');
});

it('new words on the page send its arrows round them, as they would from the start', () => {
  const low = new Map(PAGE)
    .set('b1', at(40, 6, 200, 30))
    .set('b3', at(500, 6, 100, 30));
  const long = new Map(low).set(
    'b2',
    at(0, 0, 640, 440, {
      text: 'a page with quite a long title of its own over it all',
    }),
  );
  const was = { parts: low, rects: rectsOf(low), routes: routesOf(low) };

  expect(routesAfter(was, long, rectsOf(long), false)).toEqual(routesOf(long));
});
