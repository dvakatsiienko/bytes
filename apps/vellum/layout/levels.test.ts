import { expect, it } from 'vitest';

import { textOf } from '../server/canvas/canvas-file.ts';
import { applyEdit, applyUndo } from '../server/canvas/edit.ts';
import { isPlaced } from '../wire/index.ts';
import type { CanvasPart } from '../wire/index.ts';
import { rectsOf } from './arrows.ts';
import { drawParts } from './draw-parts.ts';
import { faultsSeen, seenWith } from './levels.ts';

const NINE = `level one: first
level two: second
box three
next
box four
level five: fifth
box six
next
box seven
box eight
level nine: ninth
one -> two: asks
five -> six`;
const INSIDE = Array.from({ length: 9 }, (_, index) =>
  index % 3 === 0 && index > 0
    ? `next\nbox p${ index }: part ${ index }`
    : `box p${ index }: part ${ index }`,
).join('\n');

const drawn = (text: string) => {
  const made = drawParts(text);
  if ('refused' in made) throw new Error(made.refused);

  return made.canvas;
};
const highest = { arrow: 90, box: 90, section: 90 };
const dig = (canvas: Parts, part: string, draw: string) =>
  applyEdit(canvas, { does: 'dig', draw, id: 'dig', part }, highest);
const dug = (canvas: Parts, part: string, draw: string) => {
  const made = dig(canvas, part, draw);
  if ('refused' in made) throw new Error(made.refused);

  return made;
};
const filled = () => {
  let canvas = drawn(NINE);
  let from = 0;

  for (const id of [ 's1', 's2', 's3', 's4' ]) {
    from += 10;
    const made = applyEdit(
      canvas,
      {
        does: 'dig',
        draw: `${ INSIDE }\np0 -> p1\np3 -> b1: tells`,
        id,
        part: id,
      },
      { arrow: from * 2, box: from },
    );
    if ('refused' in made) throw new Error(made.refused);
    ({ canvas } = made);
  }

  return canvas;
};

it('moves what stands beside an open level aside, lays nothing on another, and gives every place back', () => {
  const canvas = filled();
  const closed = seenWith(canvas, new Set());
  expect([ ...closed.parts.values() ].filter(isPlaced)).toHaveLength(9);
  expect(faultsSeen(canvas)).toEqual([]);

  for (const open of [[ 's1' ], [ 's1', 's3' ], [ 's1', 's2', 's3', 's4' ]]) {
    const { parts } = seenWith(canvas, new Set(open));
    const rects = [ ...rectsOf(parts) ].filter(
      ([ id ]) => (parts.get(id) as { in?: string }).in === undefined,
    );

    for (const [ index, [ , a ]] of rects.entries())
      for (const [ , b ] of rects.slice(index + 1))
        expect(
          a.x + a.w <= b.x ||
            b.x + b.w <= a.x ||
            a.y + a.h <= b.y ||
            b.y + b.h <= a.y,
        ).toBe(true);
  }
});

it('finds the way back from a spot he sees to its place in the file, and shows it where he pressed', () => {
  const canvas = filled();
  const { fileAt, seenAt } = seenWith(canvas, new Set([ 's1', 's3' ]));

  for (let x = -40; x < 900; x += 37)
    for (let y = -40; y < 700; y += 41) {
      const seen = seenAt(undefined, [ x, y ]);
      expect(fileAt(undefined, seen)).toEqual([ x, y ]);
    }
});

it('refuses a place that lays a part on another, by both names', () => {
  expect(
    applyEdit(
      filled(),
      { at: [ 0, 0 ], does: 'move', id: 'on', part: 'b1' },
      highest,
    ),
  ).toEqual({ refused: 'there b1 lies on s1 and is not in it' });
});

it('ends an arrow into a closed level on it, and draws those that run alike as one with their number', () => {
  const canvas = filled();
  const { bundles, parts } = seenWith(canvas, new Set());
  // each of the four levels tells box three
  expect(
    [ ...parts.values() ].filter((part) => 'to' in part && part.to === 'b1'),
  ).toHaveLength(4);
  const more = dug(canvas, 's1', 'b11 -> b1: again').canvas;
  const again = seenWith(more, new Set());
  expect(bundles.size).toBe(0);
  expect([ ...again.bundles.values() ].map((ids) => ids.length)).toEqual([ 2 ]);
  expect(seenWith(more, new Set([ 's1' ])).bundles.size).toBe(0);
});

it('digs a level again and keeps each id and place: only the changed words differ', () => {
  const first = dug(drawn(NINE), 's1', INSIDE).canvas;
  const inside = [ ...first ].flatMap(([ id, part ]) =>
    isPlaced(part) && part.in === 's1' ? [{ id, text: part.text }] : [],
  );
  const again = dug(
    first,
    's1',
    inside
      .slice(1)
      .map(({ id, text }, index) => `box ${ id }: ${ index < 2 ? 'other' : text }`)
      .join('\n'),
  );
  const lines = textOf(first).split('\n');
  expect(
    textOf(again.canvas)
      .split('\n')
      .filter((line, index) => line !== lines[ index ]),
  ).toHaveLength(2);
  expect(applyUndo(again.canvas, 's1', again.changes)).toMatchObject({
    canvas: first,
  });
});

it('refuses the tenth part of a level by name, and swaps one for one in one edit', () => {
  const full = dug(drawn(NINE), 's1', INSIDE).canvas;
  const [ old = '' ] = [ ...full ].flatMap(([ id, part ]) =>
    isPlaced(part) && part.in === 's1' ? [ id ] : [],
  );
  expect(dig(full, 's1', 'box more')).toMatchObject({
    refused: expect.stringContaining('would hold 10 parts') as string,
  });
  expect(drawParts(`${ NINE }\nbox ten`)).toMatchObject({
    refused: expect.stringContaining('the top view would hold 10') as string,
  });
  const swapped = dug(full, 's1', `gone ${ old }\nbox more`).canvas;
  expect(swapped.has(old)).toBe(false);
  expect(swapped.size).toBe(full.size);
});

type Parts = ReadonlyMap<string, CanvasPart>;
