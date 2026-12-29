import { expect, it } from 'vitest';

import type { BlueprintPart } from '../wire/index.ts';
import { copyOf } from './copy.ts';
import { applyEdit } from './edit.ts';

const box = (at: [number, number], more = {}): BlueprintPart => ({
  at,
  size: [ 120, 52 ],
  text: 'words',
  ...more,
});
const FILE = new Map<string, BlueprintPart>(
  Object.entries({
    a1: { from: 'b1', text: 'asks', to: 'b2' },
    a2: { from: 'b2', text: '', to: 'b9' },
    b1: box([ 20, 60 ], { colour: 'green', in: 's1' }),
    b2: box([ 20, 60 ], { in: 's2' }),
    b9: box([ 900, 0 ]),
    s1: box([ 100, 100 ], { size: [ 600, 400 ] }),
    s2: box([ 300, 40 ], { in: 's1', size: [ 200, 200 ] }),
  }),
);
const copy = (parts = copyOf(FILE, [ 's1' ])) => ({
  by:    'dima',
  does:  'copy' as const,
  id:    'e1',
  parts,
  roots: [{ at: [ 120, 120 ] as [number, number], id: 's1', in: null }],
});

it('copies a section with all in it at any depth and the arrows between them, also once the first ones are gone', () => {
  const left = new Map([[ 'b9', box([ 900, 0 ]) ]]);
  const made = applyEdit(left, copy(), { arrow: 2, box: 9, section: 2 });
  if ('refused' in made) throw new Error(made.refused);
  expect(Object.fromEntries(made.blueprint)).toEqual({
    a3:  { from: 'b10', text: 'asks', to: 'b11' },
    b10: box([ 20, 60 ], { colour: 'green', in: 's3' }),
    b11: box([ 20, 60 ], { in: 's4' }),
    b9:  left.get('b9'),
    s3:  box([ 120, 120 ], { pin: true, size: [ 600, 400 ] }),
    s4:  box([ 300, 40 ], { in: 's3', size: [ 200, 200 ] }),
  });
  // the page picks these by their place in the list
  expect(made.changes[ 0 ]?.id).toBe('s3');
});

it('makes nothing of a copy that names a part it does not bring', () => {
  const { b1: _b1, ...rest } = copyOf(FILE, [ 's1' ]);
  expect(applyEdit(FILE, copy(rest), {})).toHaveProperty('refused');
  const { s2: _s2, a1: _a1, ...cut } = copyOf(FILE, [ 's1' ]);
  expect(applyEdit(FILE, copy(cut), {})).toHaveProperty('refused');
});
