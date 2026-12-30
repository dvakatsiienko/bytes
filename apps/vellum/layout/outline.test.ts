import { expect, it } from 'vitest';

import type { BlueprintPart } from '../wire/index.ts';
import { outlineOf } from './index.ts';

const file = new Map<string, BlueprintPart>([
  [ 'b1', { at: [ 0, 0 ], size: [ 160, 60 ], text: 'beside it' }],
  [ 's1', { at: [ 400, 300 ], level: true, size: [ 160, 60 ], text: 'a level' }],
  [ 'b2', { at: [ 20, 40 ], in: 's1', size: [ 160, 60 ], text: 'in it' }],
  [
    's2',
    { at: [ 300, 40 ], in: 's1', level: true, size: [ 160, 60 ], text: 'deeper' },
  ],
  [ 'b3', { at: [ 20, 40 ], in: 's2', size: [ 160, 60 ], text: 'in that' }],
  [ 'a1', { from: 'b1', to: 'b2' }],
  [ 'a2', { from: 'b2', to: 's2' }],
]);

it('draws what one level holds, from where it is held, with a level in it closed and no arrow from outside', () => {
  const { shapes, ways } = outlineOf(file, 's1');
  expect(
    shapes
      .map(({ at, kind }) => [ kind, at[ 0 ], at[ 1 ] ] as const)
      .toSorted((one, other) => one[ 1 ] - other[ 1 ]),
  ).toEqual([
    [ 'box', 20, 40 ],
    [ 'box', 300, 40 ],
  ]);
  expect(ways).toHaveLength(1);
  expect(outlineOf(file).shapes).toHaveLength(2);
});
