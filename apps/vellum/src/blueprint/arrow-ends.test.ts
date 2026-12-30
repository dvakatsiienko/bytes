import { expect, it } from 'vitest';

import type { Arrow, BlueprintPart } from '../../wire/index.ts';
import { heldEnd, setFor } from '@/blueprint/arrow-ends.ts';
import type { EndInHand } from '@/blueprint/arrow-ends.ts';
import { drawnWith } from '@/blueprint/view.ts';

const at = (
  x: number,
  y: number,
  w: number,
  h: number,
  more: object = {},
): BlueprintPart => ({ at: [ x, y ], size: [ w, h ], text: '', ...more });
const ARROW: Arrow = {
  from: 'b1',
  line: 'dashed',
  text: 'asks',
  to:   'b2',
  toAt: 'left 20',
};
const FILE = new Map<string, BlueprintPart>([
  [ 'a1', ARROW ],
  [ 'b1', at(0, 0, 200, 100) ],
  [ 'b2', at(400, 0, 200, 100) ],
  [ 'b3', at(400, 300, 200, 100) ],
  [ 's1', at(0, 300, 200, 72, { level: true, text: 'closed' }) ],
  [ 'b4', at(20, 40, 100, 52, { in: 's1' }) ],
]);
const drawn = drawnWith(FILE, new Set());
const hold = (x: number, y: number, more: Partial<EndInHand> = {}) => {
  const held = heldEnd(drawn, {
    at:       { x, y },
    end:      'to',
    id:       'a1',
    isSticky: false,
    px:       1,
    ...more,
  });
  if (!held) throw new Error('nothing in his hand');

  return { held, set: setFor(ARROW, drawn, held) };
};

it.each([
  [ 'along the same part', [ 600, 25 ], {}, { to: 'b2', toAt: 'right 25' }],
  [ 'where it was', [ 402, 20 ], {}, undefined ],
  [ 'further inside the same part', [ 500, 50 ], {}, { to: 'b2', toAt: null }],
  [ 'on the edge of another', [ 450, 303 ], {}, { to: 'b3', toAt: 'top 25' }],
  [ 'inside another', [ 500, 350 ], {}, { to: 'b3', toAt: null }],
  [
    'with ⇧ in the middle',
    [ 505, 345 ],
    { isSticky: true },
    { to: 'b3', toAt: 'centre' },
  ],
  [
    'with ⇧ near a side',
    [ 520, 385 ],
    { isSticky: true },
    { to: 'b3', toAt: 'bottom 50' },
  ],
  [ 'on a closed level', [ 100, 299 ], {}, { to: 's1', toAt: 'top 50' }],
  [ 'over the desk', [ 300, 200 ], {}, undefined ],
  [ 'on its other part', [ 100, 50 ], {}, undefined ],
] as const)(
  'an end let go %s changes just that, and a place always says its part',
  (_, [ x, y ], more, set) => {
    expect(hold(x, y, more).set).toEqual(set);
  },
);

it('goes with his mouse, says why it goes back, and shows five points while ⇧ is down', () => {
  const far = hold(300, 200).held;
  expect(far.why).toBe('no part there');
  expect(far.moved.routes.get('a1')?.corners.at(-1)).toEqual({
    x: 300,
    y: 200.5,
  });
  const own = hold(100, 50).held;
  expect(own.why).toBe('that is its own part');
  expect(own.moved.routes.get('a1')).toEqual(drawn.routes.get('a1'));
  const near = hold(450, 303).held;
  expect(near.points).toEqual({ all: [], at: { x: 450, y: 300 } });
  expect(near.moved.routes.get('a1')?.corners.at(-1)).toEqual({
    x: 450,
    y: 300,
  });
  expect(hold(450, 303, { isSticky: true }).held.points.all).toEqual([
    { x: 500, y: 300 },
    { x: 600, y: 350 },
    { x: 500, y: 400 },
    { x: 400, y: 350 },
    { x: 500, y: 350 },
  ]);
});

it('an end in a closed level stays on its part there, with its place, whatever he does to it on the level', () => {
  const inside: Arrow = { from: 'b1', to: 'b4', toAt: 'left 20' };
  const closed = drawnWith(new Map(FILE).set('a1', inside), new Set());
  const put = (x: number, y: number) => {
    const held = heldEnd(closed, {
      at:       { x, y },
      end:      'to',
      id:       'a1',
      isSticky: false,
      px:       1,
    });

    return held && [ held.taken, setFor(inside, closed, held) ];
  };
  expect(put(100, 336)).toEqual([ 's1', undefined ]);
  expect(put(100, 299)).toEqual([ 's1', undefined ]);
  expect(put(450, 303)).toEqual([ 'b3', { to: 'b3', toAt: 'top 25' }]);
});

it('takes the other end alike, and nothing once the arrow is gone', () => {
  const { held } = hold(103, 310, { end: 'from' });
  expect(setFor(ARROW, drawn, held)).toEqual({ from: 's1', fromAt: null });
  const without = drawnWith(
    new Map([ ...FILE ].filter(([ id ]) => id !== 'a1')),
    new Set(),
  );
  expect(
    heldEnd(without, {
      at:       { x: 0, y: 0 },
      end:      'to',
      id:       'a1',
      isSticky: false,
      px:       1,
    }),
  ).toBeUndefined();
});

it('an end that goes nowhere yet goes where he lets go, and joins a part', () => {
  const stray: Arrow = { from: 'b1', to: '300,200' };
  const all = drawnWith(new Map(FILE).set('a1', stray), new Set());
  const put = (x: number, y: number) => {
    const held = heldEnd(all, {
      at:       { x, y },
      end:      'to',
      id:       'a1',
      isSticky: false,
      px:       1,
    });

    return held && { set: setFor(stray, all, held), why: held.why };
  };
  expect(put(320, 240)).toEqual({
    set: { to: '320,240', toAt: null },
    why: undefined,
  });
  expect(put(300, 200)).toEqual({ set: undefined, why: undefined });
  expect(put(500, 350)?.set).toEqual({ to: 'b3', toAt: null });
  // over its other part it stays as it was
  expect(put(100, 50)).toEqual({ set: undefined, why: 'that is its own part' });
});
