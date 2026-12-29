import { expect, it } from 'vitest';

import type { BlueprintPart } from '../../wire/index.ts';
import { setFor } from '@/blueprint/arrow-ends.ts';
import {
  endAfter,
  heldByKeys,
  placeBeside,
  saysEnd,
} from '@/blueprint/end-keys.ts';
import type { EndByKeys } from '@/blueprint/end-keys.ts';
import { drawnWith } from '@/blueprint/view.ts';
import type { EndMove, Way } from '@/keys';

const box = (x: number, y: number, text: string): BlueprintPart => ({
  at:   [ x, y ],
  size: [ 200, 100 ],
  text,
});
const ARROW = { from: 'b1', to: 'b2', toAt: 'left 20' } as const;
const drawn = drawnWith(
  new Map<string, BlueprintPart>([
    [ 'a1', ARROW ],
    [ 'b1', box(0, 0, 'one') ],
    [ 'b2', box(400, 0, 'two') ],
    [ 'b3', box(400, 300, 'three') ],
  ]),
  new Set(),
);
const START: EndByKeys = {
  end:      'to',
  id:       'a1',
  isSticky: false,
  place:    ARROW.toAt,
  taken:    'b2',
};
const WAYS = {
  '↑': 'ArrowUp',
  '→': 'ArrowRight',
  '↓': 'ArrowDown',
  '←': 'ArrowLeft',
} as const satisfies Record<string, Way>;
const MOVES = {
  '⌥':  'alongOutline',
  '⇧⌥': 'toMiddle',
} as const satisfies Record<string, EndMove>;
/** the end after these keys, `⌥↓ ⇧⌥→ ↓`, each worked out from what the one before left */
const after = (keys: string) => {
  let now = START;

  for (const key of keys.split(' ')) {
    const at = heldByKeys(drawn, now)?.moved.routes.get('a1')?.corners.at(-1);
    if (!at) throw new Error('the line goes nowhere');
    now =
      endAfter(
        drawn,
        now,
        at,
        MOVES[ key.slice(0, -1) as keyof typeof MOVES ] ?? 'toPart',
        WAYS[ key.slice(-1) as keyof typeof WAYS ],
      ) ?? now;
  }
  const held = heldByKeys(drawn, now);

  return held && setFor(ARROW, drawn, held);
};

it.each([
  [ '↓', { to: 'b3', toAt: null }],
  // its other part is no place for it
  [ '←', undefined ],
  [ '↓ ↑', undefined ],
  [ '⌥↓', { to: 'b2', toAt: 'left 28' }],
  [ '⌥↓ ⌥↑', undefined ],
  [ '⇧⌥↓', { to: 'b2', toAt: 'bottom 50' }],
  [ '⇧⌥→', { to: 'b2', toAt: 'centre' }],
  [ '⇧⌥→ ⇧⌥→', { to: 'b2', toAt: 'right 50' }],
  [ '↓ ⇧⌥↓', { to: 'b3', toAt: 'bottom 50' }],
  // where vellum put it is where his next step begins
  [ '↓ ⌥→', { to: 'b3', toAt: 'left 58' }],
])('%s from the left side of its part', (keys, set) => {
  expect(after(keys)).toEqual(set);
});

it('a held key goes on round a corner, and stops where it is furthest that way', () => {
  const size = { h: 100, w: 200 };
  const walk = (from: 'left 20' | 'top 30', way: Way) => {
    const seen: string[] = [ from ];
    let place: ReturnType<typeof placeBeside> = from;

    for (let step = 0; step < 90; step += 1) {
      place = placeBeside(size, place, way);
      if (place !== seen.at(-1)) seen.push(place);
    }

    return {
      last:  place,
      sides: [ ...new Set(seen.map((one) => one.split(' ')[ 0 ])) ],
    };
  };
  expect(walk('left 20', 'ArrowDown')).toEqual({
    last:  'left 100',
    sides: [ 'left' ],
  });
  expect(walk('left 20', 'ArrowRight')).toEqual({
    last:  'top 100',
    sides: [ 'left', 'top' ],
  });
  expect(walk('top 30', 'ArrowDown')).toEqual({
    last:  'left 100',
    sides: [ 'top', 'left' ],
  });
});

it('says which part and side an end is on', () => {
  const at = { x: 400, y: 20 };
  expect(saysEnd(drawn, START, at, false)).toBe(
    'end of a1, on b2, box: two, its left side, 20 percent from the top',
  );
  expect(saysEnd(drawn, { ...START, place: undefined }, at, true)).toContain(
    'vellum picks the place, the left side now. enter keeps it',
  );
});
