import { expect, it } from 'vitest';

import { readCanvas, textOf } from '../server/canvas/canvas-file.ts';
import type { CanvasPart } from '../wire/index.ts';
import { drawParts } from './draw-parts.ts';
import { applyEdit, applyUndo } from './edit.ts';
import type { NewWork } from './edit.ts';
import { seenWith } from './levels.ts';
import { partLine } from './part-line.ts';

const FILE = `level store: the store
box shop.ts: the shop
box list: the list
shop.ts.right25 -> list.top: asks
list -> shop.ts.centre
store.bottom0 -- list`;

const drawn = (text: string) => {
  const made = drawParts(text);
  if ('refused' in made) throw new Error(made.refused);

  return made.canvas;
};
const highest = { arrow: 90, box: 90, section: 90 };
const edited = (canvas: Parts, edit: object) => {
  const made = applyEdit(canvas, { id: 'one', ...edit } as NewWork, highest);
  if ('refused' in made) throw new Error(made.refused);

  return made;
};
/** where each arrow ends, as an agent reads it */
const endsIn = (canvas: Parts) =>
  [ ...canvas.keys() ]
    .filter((id) => id.startsWith('a'))
    .map((id) => partLine(canvas, id).replace(/^\S+ /u, ''));

it('draws, keeps and prints the places of a parts file, and writes nothing where none is given', () => {
  const canvas = drawn(FILE);
  expect(endsIn(canvas)).toEqual([
    'b1.right25 → b2.top "asks"',
    'b2 → b1.centre',
    's1.bottom0 → b2 plain',
  ]);
  const read = readCanvas(textOf(canvas));
  expect(read.is === 'good' && read.canvas).toEqual(canvas);
  expect(textOf(canvas)).toContain('"fromAt":"right 25"');
  expect(textOf(drawn('box a\nbox b\na -> b'))).toMatch(
    /"a1": \{"from":"b1","to":"b2"\},[^]*"version": 1/u,
  );
});

it.each([ 'middle', 'right140', 'top07', 'centre5', '25' ])(
  'refuses the place «%s» by its line, with the words that work',
  (place) => {
    const made = drawParts(`box a\nbox b\na.${ place } -> b`);
    expect('refused' in made && made.refused).toMatch(
      /^line 3, .*a\.right25 or a\.top, or on a\.centre$/u,
    );
  },
);

it('keeps the places through words, a move, a tidy and a dig, and frees one arrow alone', () => {
  const canvas = drawn(FILE);
  const all = endsIn(canvas);
  let now = canvas;

  for (const edit of [
    { does: 'change', part: 'a1', set: { text: 'asks' } },
    { at: [ 900, 500 ], does: 'move', part: 'b1' },
    { at: [ 100, 900 ], does: 'move', part: 'b2' },
    { does: 'tidy' },
    { does: 'free', part: 'a2' },
  ])
    now = edited(now, edit).canvas;
  expect(endsIn(now)).toEqual(all.with(1, 'b2 → b1'));
  const { canvas: free, changes } = edited(canvas, {
    does: 'free',
    part: 'a1',
  });
  expect(endsIn(free)[ 0 ]).toBe('b1 → b2 "asks"');
  const back = applyUndo(free, 'a1', changes);
  expect('canvas' in back && back.canvas).toEqual(canvas);

  // the same arrow said again in a dig, with other words and with another end
  const inside = edited(canvas, {
    does: 'dig',
    draw: 'box in\nbox by\nin.left -> by.right',
    part: 's1',
  }).canvas;
  const [ , , , own = '' ] = endsIn(inside);
  const [ , from = '', to = '' ] =
    /^(b\d+)\.left → (b\d+)\.right$/u.exec(own) ?? [];
  const again = (line: string) =>
    endsIn(edited(inside, { does: 'dig', draw: line, part: 's1' }).canvas)[ 3 ];
  expect(again(`${ from } -> ${ to }: tells`)).toBe(`${ own } "tells"`);
  expect(again(`${ from }.bottom -> ${ to }`)).toBe(`${ from }.bottom → ${ to }.right`);
  // while the level is closed its tile has no such place, and one drawn for several says only what all of them say
  const join = (drawing: Parts, set: object) =>
    edited(drawing, {
      does: 'add',
      kind: 'arrow',
      part: { from, fromAt: 'left 10', to: 'b1', ...set },
    });
  const seenIn = ({ canvas: file, part = '' }: ReturnType<typeof join>) => {
    const seen = seenWith(file, new Set());

    return seen.parts.get(seen.drawnAs(part));
  };
  const led = join(inside, { toAt: 'top 20' });
  expect(seenIn(led)).toEqual({ from: 's1', to: 'b1', toAt: 'top 20' });
  expect(seenIn(join(led.canvas, { toAt: 'top 20' }))).toMatchObject({
    toAt: 'top 20',
  });
  expect(seenIn(join(led.canvas, {}))).not.toHaveProperty('toAt');
});

it('leaves the place of an end behind with its part', () => {
  const canvas = drawn(FILE);
  const to = (set: object) =>
    endsIn(edited(canvas, { does: 'change', part: 'a1', set }).canvas)[ 0 ];
  expect(to({ to: 's1' })).toBe('b1.right25 → s1 "asks"');
  expect(to({ to: 's1', toAt: 'left 5' })).toBe('b1.right25 → s1.left5 "asks"');
  expect(to({ to: 'b2' })).toBe('b1.right25 → b2.top "asks"');
});

type Parts = ReadonlyMap<string, CanvasPart>;
