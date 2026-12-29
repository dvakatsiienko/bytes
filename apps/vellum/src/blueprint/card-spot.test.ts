import { expect, it } from 'vitest';

import {
  cardRect,
  cardSpot,
  isStillGood,
  peekSpot,
} from '@/blueprint/card-spot.ts';
import { overlap } from '@/blueprint/panel-spot.ts';
import type { Rect } from '@/geometry';

const ROOM = { h: 900, w: 1440 };
const CARD = { h: 200, w: 320 };
const around = (own: Rect, never: readonly Rect[] = []) => ({
  lines:  [],
  never,
  others: [],
  own,
  room:   ROOM,
});
const PART: Rect = { h: 60, w: 160, x: 600, y: 420 };

it.each<[string, Rect]>([
  [ 'in the middle', PART ],
  [ 'at the upper left', { ...PART, x: 12, y: 72 }],
  [ 'at the upper right', { ...PART, x: 1268, y: 72 }],
  [ 'at the lower left', { ...PART, x: 12, y: 760 }],
  [ 'at the lower right', { ...PART, x: 1268, y: 760 }],
])(
  'stands beside a part %s, over none of it and no mark, and its spot leads back to the same place',
  (_, own) => {
    const mark = { h: 24, w: 24, x: own.x + own.w - 12, y: own.y - 24 };
    const all = around(own, [ mark ]);
    const spot = cardSpot(CARD, all);
    if (!spot) throw new Error('no spot');
    const rect = cardRect(spot, own, CARD);
    expect(overlap(rect, own, 0) + overlap(rect, mark, 0)).toBe(0);
    expect(isStillGood(spot, CARD, all)).toBe(true);
  },
);

it('goes along with the part, is no good once it leaves the window, and there is none beside a part that fills it', () => {
  const spot = cardSpot(CARD, around(PART));
  if (!spot) throw new Error('no spot');
  const [ was, is ] = [ PART, { ...PART, x: PART.x + 50, y: PART.y - 30 }].map(
    (own) => cardRect(spot, own, CARD),
  );
  expect([ (is?.x ?? 0) - (was?.x ?? 0), (is?.y ?? 0) - (was?.y ?? 0) ]).toEqual([
    50, -30,
  ]);
  expect(isStillGood(spot, CARD, around({ ...PART, y: 830 }))).toBe(false);
  expect(
    cardSpot(CARD, around({ h: 700, w: 1300, x: 70, y: 80 })),
  ).toBeUndefined();
});

it('the picture of a closed level stands beside its tile and off the card, and goes with a tile that left the window', () => {
  const size = { h: 148, w: 232 };
  const card = { h: 200, w: 320, x: PART.x + PART.w + 20, y: 360 };
  const spotOf = (own: Rect, over?: Rect) =>
    peekSpot(size, {
      card:   over,
      foot:   76,
      // an open level round it, larger than the window
      others: [{ h: 3000, w: 4000, x: -1000, y: -1000 }],
      own,
      room:   ROOM,
    });
  const at = spotOf(PART, card);
  if (!at) throw new Error('no spot');
  expect(overlap({ ...size, ...at }, PART, 0)).toBe(0);
  expect(overlap({ ...size, ...at }, card, 0)).toBe(0);
  expect(spotOf({ ...PART, x: -300 })).toBeUndefined();
  expect(spotOf({ ...PART, y: 1200 })).toBeUndefined();
});
