import { expect, it } from 'vitest';

import { EDGES } from '../wire/index.ts';
import type { BlueprintPart, Edge } from '../wire/index.ts';
import { outlineAt, placeNear } from './arrow-places.ts';
import { faultsOf, rectsOf, routesAfter, routesOf, sayFault } from './index.ts';

const SIZE = [ 120, 60 ] as [number, number];
const drawn = (
  at: [number, number],
  ends: { fromAt?: string; toAt?: string },
  [ one, two ] = [ 'b1', 'b2' ],
) =>
  new Map<string, BlueprintPart>([
    [ one, { at: [ 0, 0 ], size: SIZE, text: 'one' }],
    [ two, { at, size: SIZE, text: 'two' }],
    [ 'a1', { from: one, to: two, ...ends } as BlueprintPart ],
  ]);
const wayIn = (
  blueprint: ReadonlyMap<string, BlueprintPart>,
  isDirect = false,
) => routesOf(blueprint, rectsOf(blueprint), isDirect).get('a1')?.corners ?? [];
/** the side its last piece comes to */
const cameTo = (way: readonly { x: number; y: number }[]): Edge => {
  const [ before, at ] = way.slice(-2);
  if (!before || !at) throw new Error('no way');
  if (before.x === at.x) return before.y < at.y ? 'top' : 'bottom';

  return before.x < at.x ? 'left' : 'right';
};

it.each([
  [ 'beside each other', [ 300, 0 ]],
  [ 'one under the other', [ 0, 200 ]],
  [ 'slanting', [ -300, -200 ]],
  [ 'near, corner to corner', [ 140, -100 ]],
] as [string, [number, number]][])(
  'runs from each side to each side, square, through neither part, in as few turns as that takes: %s',
  (_where, at) => {
    for (const from of EDGES)
      for (const to of EDGES)
        for (const share of [ 0, 20, 50 ])
          for (const isDirect of [ false, true ]) {
            const blueprint = drawn(at, {
              fromAt: `${ from } ${ share }`,
              toAt:   `${ to } ${ share }`,
            });
            const way = wayIn(blueprint, isDirect);
            const [ one, two ] = [ ...rectsOf(blueprint).values() ];
            if (!one || !two) throw new Error('two parts');
            const told = [ from, to, share, isDirect, way ];
            // there where a hand put them
            expect([ ...told, way[ 0 ] ]).toEqual([
              ...told,
              outlineAt(one, 14, { edge: from, share }),
            ]);
            expect([ ...told, way.at(-1) ]).toEqual([
              ...told,
              outlineAt(two, 14, { edge: to, share }),
            ]);
            expect([ ...told, cameTo(way) ]).toEqual([ ...told, to ]);
            // round both of them takes four
            expect(way.length).toBeLessThanOrEqual(6);

            for (const [ index, b ] of way.slice(1).entries()) {
              const a = way[ index ] ?? b;
              expect(a.x === b.x || a.y === b.y).toBe(true);
              const inner = [
                ...(index === 0 ? [] : [ one ]),
                ...(index === way.length - 2 ? [] : [ two ]),
              ];

              for (const { h, w, x, y } of inner)
                expect([
                  ...told,
                  Math.max(a.x, b.x) <= x ||
                    Math.min(a.x, b.x) >= x + w ||
                    Math.max(a.y, b.y) <= y ||
                    Math.min(a.y, b.y) >= y + h,
                ]).toEqual([ ...told, true ]);
            }
          }
  },
);

it('ends on the outline as it is drawn: the straight of a side, a round corner, a circle', () => {
  const rect = { h: 60, w: 120, x: 0, y: 0 };
  expect(outlineAt(rect, 14, { edge: 'right', share: 50 })).toEqual({
    x: 120,
    y: 30,
  });
  const onCorner = outlineAt(rect, 14, { edge: 'top', share: 100 });
  expect(Math.hypot(onCorner.x - 106, onCorner.y - 14)).toBeCloseTo(14);
  const onCircle = outlineAt(rect, 'ellipse', { edge: 'left', share: 10 });
  expect(
    ((onCircle.x - 60) / 60) ** 2 + ((onCircle.y - 30) / 30) ** 2,
  ).toBeCloseTo(1);
  // a line from the middle through both
  expect((onCircle.y - 30) / (onCircle.x - 60)).toBeCloseTo(24 / 60);
});

it('goes round what stands between, and keeps its ends', () => {
  const blueprint = drawn([ 400, 0 ], { fromAt: 'right 50', toAt: 'left 50' });
  expect(wayIn(blueprint)).toEqual([
    { x: 120, y: 30 },
    { x: 400, y: 30 },
  ]);
  blueprint.set('b3', { at: [ 200, 0 ], size: SIZE, text: 'between' });
  const way = wayIn(blueprint);
  expect(way.length).toBeGreaterThan(2);
  expect([ way[ 0 ], way.at(-1) ]).toEqual([
    { x: 120, y: 30 },
    { x: 400, y: 30 },
  ]);
});

it.each([
  [ 'round one corner', [ 160, 30 ], 'right 20', 'top 20', 3 ],
  [ 'round the other', [ 140, 66 ], 'bottom 0', 'left 20', 3 ],
] as [string, [number, number], string, string, number][])(
  'turns no more than it needs where two parts stand near: %s',
  (_, at, fromAt, toAt, corners) => {
    expect(wayIn(drawn(at, { fromAt, toAt }))).toHaveLength(corners);
  },
);

it.each([ undefined, 'asks' ])(
  'goes from a section to a part right behind its edge as straight as in his hand, with the words «%s»',
  (text) => {
    for (const x of [ 20, 24, 30 ]) {
      const blueprint = new Map<string, BlueprintPart>([
        [ 's1', { at: [ 0, 0 ], size: [ 300, 200 ], text: 'all' }],
        [ 'b1', { at: [ x, 60 ], in: 's1', size: SIZE, text: 'one' }],
        [
          'a1',
          {
            from:   's1',
            fromAt: 'left 50',
            to:     'b1',
            toAt:   'left 50',
            ...(text && { text }),
          },
        ],
      ]);
      expect(wayIn(blueprint)).toEqual(wayIn(blueprint, true));
    }
  },
);

it('says so when no way out of a place is left', () => {
  const blueprint = drawn([ 120, 0 ], { fromAt: 'right 50', toAt: 'left 50' });
  expect(faultsOf(blueprint).map((one) => sayFault(one))).toEqual([
    'a1 runs behind b1',
    'a1 runs behind b2',
  ]);
});

it('aims at the true middle from whichever side it comes, and changes that side once a border while its part is dragged', () => {
  let blueprint = drawn([ 300, 0 ], { toAt: 'centre' });
  let rects = rectsOf(blueprint);
  let was = { parts: blueprint, rects, routes: routesOf(blueprint, rects) };
  const dragTo = (x: number, y: number) => {
    blueprint = drawn([ x, y ], { toAt: 'centre' });
    rects = rectsOf(blueprint);
    const routes = routesAfter(was, blueprint, rects, true);
    was = { parts: blueprint, rects, routes };
    const way = routes.get('a1')?.corners ?? [];
    const { x: endX = 0, y: endY = 0 } = way.at(-1) ?? {};
    const side = cameTo(way);
    expect(side === 'top' || side === 'bottom' ? endX - x : endY - y).toBe(
      side === 'top' || side === 'bottom' ? 60 : 30,
    );

    return side;
  };
  const sides: Edge[] = [];

  for (let step = 0; step <= 720; step += 1) {
    const turn = (step / 360) * Math.PI;

    // a hand is never still, at a border least of all
    for (const by of [ 0, 3, -3, 0 ]) {
      const side = dragTo(
        Math.round(300 * Math.cos(turn)) + by,
        Math.round(260 * Math.sin(turn)) - by,
      );
      if (sides.at(-1) !== side) sides.push(side);
    }
  }
  expect(sides).toHaveLength(5);
  expect(new Set(sides).size).toBe(4);
});

it('takes the place on the outline that is under his mouse, on every form of a part', () => {
  for (const roundness of [ 0, 8, 14, 22, Infinity, 'ellipse' ] as const)
    for (const [ w, h ] of [
      [ 120, 60 ],
      [ 40, 40 ],
      [ 640, 90 ],
      [ 60, 700 ],
    ] as const)
      for (const edge of EDGES)
        for (const share of [ 0, 3, 25, 50, 77, 100 ]) {
          const rect = { h, w, x: 12, y: -40 };
          const spot = outlineAt(rect, roundness, { edge, share });
          const { at, far, place } = placeNear(rect, roundness, spot);
          expect([ roundness, w, edge, share, far < 1e-6 ]).toEqual([
            roundness,
            w,
            edge,
            share,
            true,
          ]);
          expect(at.x).toBeCloseTo(spot.x);
          expect(at.y).toBeCloseTo(spot.y);
          // a corner is on two sides
          if (share > 0 && share < 100) expect(place).toBe(`${ edge } ${ share }`);
        }
});

it.each([
  [ 'two boxes', [ 'b1', 'b2' ], {}],
  [ 'a box and a circle', [ 'b1', 'c2' ], {}],
  [ 'two circles', [ 'c1', 'c2' ], {}],
  [ 'two texts', [ 't1', 't2' ], {}],
  [
    'ends a hand put there',
    [ 'b1', 'b2' ],
    { fromAt: 'right 46', toAt: 'left 52' },
  ],
  [ 'one end a hand put there', [ 'b1', 'c2' ], { fromAt: 'right 50' }],
] as [string, [string, string], { fromAt?: string; toAt?: string }][])(
  'runs straight between two parts that are almost level, or almost under one another, well inside their corners: %s',
  (_, ids, ends) => {
    for (const isUnder of [ false, true ])
      for (const off of [ -16, -10, -2, 2, 10, 16 ])
        for (const isDirect of [ false, true ]) {
          const down = { fromAt: 'bottom 46', toAt: 'top 52' };
          const way = wayIn(
            drawn(
              isUnder ? [ off, 200 ] : [ 300, off ],
              isUnder
                ? Object.fromEntries(
                    Object.keys(ends).map((end) => [
                      end,
                      down[ end as keyof typeof down ],
                    ]),
                  )
                : ends,
              ids,
            ),
            isDirect,
          );
          const told = [ isUnder, off, isDirect, way ];
          expect([ ...told, way.length ]).toEqual([ ...told, 2 ]);

          for (const [ index, id ] of ids.entries()) {
            const { x = 0, y = 0 } = way[ index ] ?? {};
            const start = index === 0 ? 0 : off;
            const [ at, long ] = isUnder ? [ x, 120 ] : [ y, 60 ];
            // a round corner of 14, or the flatter third of a circle
            const free = id.startsWith('c') ? long / 3 : 14;
            expect([
              ...told,
              at >= start + free,
              at <= start + long - free,
            ]).toEqual([ ...told, true, true ]);
          }
        }
  },
);

it('turns where the step between two parts is a long one', () => {
  expect(wayIn(drawn([ 300, 28 ], {}))).toHaveLength(4);
});

it.each([ 'b1', 'b2' ])(
  'two arrows between two parts almost level run straight beside each other, never on one line: the second from %s',
  (from) => {
    for (const isUnder of [ false, true ])
      for (const off of [ -16, -14, -6, 2, 10, 16 ])
        for (const isDirect of [ false, true ]) {
          const pair = drawn(isUnder ? [ off, 200 ] : [ 300, off ], {});
          pair.set('a2', { from, to: from === 'b1' ? 'b2' : 'b1' });
          const routes = routesOf(pair, rectsOf(pair), isDirect);
          const [ one = [], other = [] ] = [ 'a1', 'a2' ].map(
            (id) =>
              routes.get(id)?.corners.map(({ x, y }) => (isUnder ? x : y)) ??
              [],
          );
          const told = [ isUnder, off, isDirect, one, other ];
          expect([ ...told, one.length, other.length ]).toEqual([ ...told, 2, 2 ]);
          expect([ ...told, (other[ 0 ] ?? 0) - (one[ 0 ] ?? 0) >= 8 ]).toEqual([
            ...told,
            true,
          ]);
        }
  },
);

it('keeps the steps of a pair where both have no room to run straight', () => {
  const pair = drawn([ 300, 20 ], {});
  pair.set('a2', { from: 'b2', to: 'b1' });
  const routes = routesOf(pair, rectsOf(pair));
  expect([ 'a1', 'a2' ].map((id) => routes.get(id)?.corners.length)).toEqual([
    4, 4,
  ]);
});

it('leaves the step in the arrows of a pair whose ends a hand crossed, for both would come to lie on one line', () => {
  const pair = drawn([ 300, 0 ], { fromAt: 'right 40', toAt: 'left 60' });
  pair.set('a2', { from: 'b1', fromAt: 'right 60', to: 'b2', toAt: 'left 40' });
  const routes = routesOf(pair, rectsOf(pair), true);
  expect([ 'a1', 'a2' ].map((id) => routes.get(id)?.corners.length)).toEqual([
    4, 4,
  ]);
  // one that goes round is not in its way
  pair.set('a2', { from: 'b1', fromAt: 'top 50', to: 'b2', toAt: 'top 48' });
  expect(wayIn(pair)).toHaveLength(2);
});
