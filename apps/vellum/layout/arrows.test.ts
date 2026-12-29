import { expect, it } from 'vitest';

import { isArrow, isPlaced } from '../wire/index.ts';
import type { BlueprintPart as Part } from '../wire/index.ts';
import { faultsOf, rectsOf, routesAfter, routesOf, sayFault } from './index.ts';
import { randomFrom } from './random.ts';

const box = (x: number, y: number, more = {}): Part => ({
  at:   [ x, y ],
  size: [ 100, 40 ],
  text: '',
  ...more,
});
const blueprintOf = (parts: Record<string, Part>) =>
  new Map(Object.entries(parts));
const wayOf = (parts: Record<string, Part>, id = 'a1') =>
  routesOf(blueprintOf(parts))
    .get(id)
    ?.corners.map(({ x, y }) => [ x, y ]);

it('an arrow runs straight with nothing on its way, and round what stands there', () => {
  const row = { a1: { from: 'b1', to: 'b2' }, b1: box(0, 0), b2: box(400, 0) };
  const straight = [
    [ 100, 20 ],
    [ 400, 20 ],
  ];

  expect(wayOf(row)).toEqual(straight);
  expect(wayOf({ ...row, b3: box(200, 30) })).toEqual(straight);
  // nearer to a section's edge than this it reads as part of it
  const beside = wayOf({ ...row, s1: box(150, 28, { size: [ 200, 200 ] }) });
  expect(beside).not.toEqual(straight);
  // a section around it is under it; its title is not
  expect(wayOf({ ...row, s1: box(150, -50, { size: [ 200, 200 ] }) })).toEqual(
    straight,
  );
  expect(
    wayOf({ ...row, s1: box(150, 0, { size: [ 200, 200 ], text: 'title' }) }),
  ).not.toEqual(straight);

  // no room for a straight piece on both sides: still no step back
  expect(wayOf({ ...row, b2: box(116, 30) })).toEqual([
    [ 100, 20 ],
    [ 108, 20 ],
    [ 108, 50 ],
    [ 116, 50 ],
  ]);

  const round = blueprintOf({ ...row, b3: box(200, 0) });
  expect(routesOf(round).get('a1')?.corners.length).toBeGreaterThan(2);
  expect(faultsOf(round)).toEqual([]);
  // walled in on all sides it runs behind, and is told of
  const walls = {
    b3: box(-60, -64, { size: [ 224, 24 ] }),
    b4: box(-60, 60, { size: [ 224, 24 ] }),
    b5: box(-60, -40, { size: [ 24, 100 ] }),
    b6: box(140, -40, { size: [ 24, 100 ] }),
  };
  expect(
    faultsOf(blueprintOf({ ...row, ...walls })).map((one) => sayFault(one)),
  ).toEqual([ 'a1 runs behind b6' ]);
});

it('there and back are two lines, and only a fork shares one', () => {
  const parts = { b1: box(0, 0), b2: box(400, 0), b3: box(400, 200) };
  const pair = {
    ...parts,
    a1: { from: 'b1', to: 'b2' },
    a2: { from: 'b2', to: 'b1' },
    a3: { from: 'b1', to: 'b2' },
  };
  expect(faultsOf(blueprintOf(pair))).toEqual([]);
  const ways = [ 'a1', 'a2', 'a3' ].map((id) =>
    JSON.stringify(wayOf(pair, id)?.toSorted()),
  );
  expect(new Set(ways).size).toBe(3);

  const fork = {
    ...parts,
    a1: { from: 'b1', to: 'b2' },
    a2: { from: 'b1', to: 'b3' },
  };
  expect(wayOf(fork, 'a2')?.[ 0 ]).toEqual(wayOf(fork)?.[ 0 ]);
  // a dashed line would not show on a whole one
  const mixed = {
    ...fork,
    a2: { from: 'b1', line: 'dashed', to: 'b3' } as const,
  };
  expect(wayOf(mixed, 'a2')?.[ 0 ]).not.toEqual(wayOf(mixed)?.[ 0 ]);
});

// the same drawings on every run
const random = randomFrom(64);

// ten at a time, each with a time limit of its own: a busy mac needs many times the usual second for all of them
it.each(Array.from({ length: 10 }, (_, index) => index * 10))(
  'goes round every part of 10 random drawings, twice the same, from drawing %i',
  (first) => {
    for (let run = first; run < first + 10; run += 1) {
      const parts = new Map<string, Part>();

      for (let tries = 0; tries < 24; tries += 1) {
        const part = box(4 * random(300), 4 * random(200), {
          size: [ 120 + 4 * random(50), 52 + 20 * random(6) ],
        });
        const id = `${ random(5) === 0 ? 'c' : 'b' }${ tries + 1 }`;
        const next = new Map([ ...parts, [ id, part ]]);
        const rects = [ ...rectsOf(next).values() ];
        const mine = rects.at(-1);
        const isFree = rects
          .slice(0, -1)
          .every(
            (one) =>
              mine &&
              (one.x + one.w + 32 <= mine.x ||
                mine.x + mine.w + 32 <= one.x ||
                one.y + one.h + 32 <= mine.y ||
                mine.y + mine.h + 32 <= one.y),
          );
        if (isFree) parts.set(id, part);
      }
      const ids = [ ...parts.keys() ];

      for (let index = 1; index <= 10; index += 1) {
        const [ from = '', to = '' ] = [
          ids[ random(ids.length) ],
          ids[ random(ids.length) ],
        ];
        if (from !== to) parts.set(`a${ index }`, { from, to });
      }
      expect([ run, faultsOf(parts) ]).toEqual([ run, []]);
      if (run % 10 === 0)
        expect([ ...routesOf(parts) ]).toEqual([ ...routesOf(new Map(parts)) ]);

      // after a change: the same ways as worked out anew, none at all for words that no way depends on, and in a drag
      // nothing goes another way but the arrows on that part
      const was = { parts, rects: rectsOf(parts), routes: routesOf(parts) };
      const [ first = '' ] = ids;
      const part = parts.get(first);
      if (!isPlaced(part)) throw new Error(first);
      const after = (more: Partial<typeof part>, isInHand: boolean) => {
        const next = new Map(parts).set(first, { ...part, ...more });

        return {
          next,
          routes: routesAfter(was, next, rectsOf(next), isInHand),
        };
      };
      expect(after({ description: 'more' }, false).routes).toBe(was.routes);
      const [ x, y ] = part.at;
      const { next, routes } = after({ at: [ x + 8, y + 4 ] }, false);
      expect([ ...routes ]).toEqual([ ...routesOf(next) ]);
      const held = after({ at: [ x + 8, y + 4 ] }, true).routes;

      for (const [ id, arrow ] of parts) {
        if (!isArrow(arrow)) continue;
        if (arrow.from !== first && arrow.to !== first)
          expect(held.get(id)).toBe(was.routes.get(id));
        else expect(held.get(id)).not.toEqual(was.routes.get(id));
      }
    }
  },
);
