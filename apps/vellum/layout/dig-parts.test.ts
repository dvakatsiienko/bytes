import { expect, it } from 'vitest';

import type { CanvasPart, Placed } from '../wire/index.ts';
import { drawParts } from './draw-parts.ts';
import { applyEdit } from './edit.ts';
import { faultsSeen } from './levels.ts';

/** what a dig keeps of a part and of an arrow it says again: `levels.test.ts` holds the rest of it */

type Parts = ReadonlyMap<string, CanvasPart>;
const highest = { arrow: 90, box: 90, section: 90 };
const drawn = (text: string) => {
  const made = drawParts(text);
  if ('refused' in made) throw new Error(made.refused);

  return made.canvas;
};
const dig = (canvas: Parts, part: string, draw: string) =>
  applyEdit(canvas, { does: 'dig', draw, id: 'dig', part }, highest);
const dug = (canvas: Parts, part: string, draw: string) => {
  const made = dig(canvas, part, draw);
  if ('refused' in made) throw new Error(made.refused);

  return made;
};
const TILE: readonly (readonly [string, CanvasPart])[] = [
  [ 's1', { at: [ 0, 0 ], level: true, size: [ 240, 72 ], text: 'level' }],
];

it('keeps a colour and letters where a dig says none, and grows a part for new ones', () => {
  const canvas = drawn(
    'level l: all\n  box one green: some words to read\n  box two\n  one -> two red',
  );
  const kept = dug(canvas, 's1', 'box b1: other words\nb1 -> b2').canvas;
  expect(kept.get('b1')).toMatchObject({
    colour: 'green',
    text:   'other words',
  });
  expect(kept.get('a1')).toMatchObject({ colour: 'red' });
  const large = dug(
    canvas,
    's1',
    'box b1 blue large: some words to read',
  ).canvas;
  expect(large.get('b1')).toMatchObject({ colour: 'blue', letters: 'large' });
  expect(faultsSeen(large)).toEqual([]);
});

it.each([
  [ 'large letters', 'box b1 large' ],
  [
    'them with its words',
    'box b1 large: the words he put on one line of this box, and it was as wide as they are',
  ],
  [ 'them with more words', `box b1 large: ${ 'some more words '.repeat(9) }` ],
  [ 'more words alone', `box b1: ${ 'some more words '.repeat(12) }` ],
  [ 'another look', `card b1 large: ${ 'some more words '.repeat(9) }` ],
])(
  'keeps the size he gave a part, or a larger one, in a dig that says %s',
  (_what, draw) => {
    const his = {
      at:   [ 36, 56 ],
      in:   's1',
      pin:  true,
      size: [ 520, 60 ],
      text: 'the words he put on one line of this box, and it was as wide as they are',
    } as const;
    const canvas = new Map<string, CanvasPart>([
      ...TILE,
      [ 'b1', { ...his, at: [ 36, 56 ], size: [ 520, 60 ] }],
    ]);
    const after = dug(canvas, 's1', draw).canvas;
    const [ w = 0, h = 0 ] = (after.get('b1') as Placed).size;
    expect(w).toBeGreaterThanOrEqual(520);
    expect(h).toBeGreaterThanOrEqual(60);
    expect((after.get('b1') as Placed).at).toEqual(his.at);
    expect(faultsSeen(after)).toEqual([]);
  },
);

it.each([
  [ 'with its page known', [ 1200, 100 ], [ 400, 76 ], 10 ],
  [ 'with no page', undefined, [ 400, 76 ], 10 ],
  [ 'narrow, its title past six lines', [ 1200, 100 ], [ 160, 140 ], 10 ],
  [ 'narrow, with no page', undefined, [ 160, 140 ], 10 ],
  [ 'narrow, its title of six lines', [ 1200, 900 ], [ 160, 140 ], 7 ],
] as const)(
  'keeps the width he gave a design’s screen under a longer title, %s',
  (_what, shape, [ w, h ], times) => {
    const shapes = shape && new Map([[ 'j/a.dc.html', shape ]]);
    const canvas = new Map<string, CanvasPart>([
      ...TILE,
      [
        'd1',
        {
          at:     [ 36, 56 ],
          screen: 'j/a.dc.html',
          in:     's1',
          pin:    true,
          size:   [ w, h ],
          text:   'a',
        },
      ],
    ]);
    const draw = `screen d1 j/a.dc.html: ${ 'some more words '.repeat(times) }`;
    const after = applyEdit(
      canvas,
      { does: 'dig', draw, id: 'dig', part: 's1' },
      highest,
      shapes,
    );
    const { size } = ('canvas' in after && after.canvas.get('d1')) as Placed;
    expect(size[ 0 ]).toBe(w);
    expect(size[ 1 ]).toBeGreaterThan(h);
  },
);

it('grows a part he sized for a word that large letters would break', () => {
  const canvas = new Map<string, CanvasPart>([
    ...TILE,
    [ 'b1', { at: [ 36, 56 ], in: 's1', pin: true, size: [ 120, 200 ], text: 'is' }],
  ]);
  const { size } = dug(
    canvas,
    's1',
    'box b1 large: internationalisation',
  ).canvas.get('b1') as Placed;
  expect(size[ 0 ]).toBeGreaterThan(200);
  expect(size[ 1 ]).toBe(200);
});

it('writes no colour over where fewer arrows are said than there are, one with words among them', () => {
  const canvas = drawn(
    'level l: all\n  box one\n  box two\n  one -> two blue\n  one -> two: yes',
  );
  const after = dug(canvas, 's1', 'b1 -> b2 red').canvas;
  expect(
    [ ...after.values() ].flatMap((part) => ('to' in part ? [ part.colour ] : [])),
  ).toEqual([ 'blue', undefined, 'red' ]);
});

it('measures new words of a part in the letters it has', () => {
  const canvas = drawn('level l: all\n  box one small: few');
  const words = 'some short words '.repeat(16).trim();
  const [ named, bare ] = [ 'box b1 small', 'box b1' ].map((line) =>
    dug(canvas, 's1', `${ line }: ${ words }`).canvas.get('b1'),
  );
  expect(
    dig(drawn('level l: all\n  box one: few'), 's1', `box b1: ${ words }`),
  ).toMatchObject({
    refused: expect.stringContaining('a box holds 6') as string,
  });
  expect(bare).toEqual(named);
});

it.each([
  [ 'its own', 'b1 -> b2 red', [ 'blue', 'red' ]],
  [ 'both, turned round', 'b1 -> b2 red\nb1 -> b2 blue', [ 'blue', 'red' ]],
  [ 'a third', 'b1 -> b2 green', [ 'blue', 'red', 'green' ]],
  [
    'two others, so all are meant',
    'b1 -> b2 green\nb1 -> b2 yellow',
    [ 'green', 'yellow' ],
  ],
  [ 'its own and a third', 'b1 -> b2 green\nb1 -> b2 red', [ 'green', 'red' ]],
  [
    'a third first, then none',
    'b1 -> b2 green\nb1 -> b2\nb1 -> b2 red',
    [ 'blue', 'red', 'green' ],
  ],
  [
    'none first, then a third',
    'b1 -> b2\nb1 -> b2 green\nb1 -> b2 red',
    [ 'blue', 'red', 'green' ],
  ],
])(
  'knows an arrow with no words by its colour, in a dig that says %s',
  (_what, draw, colours) => {
    const canvas = drawn(
      'level l: all\n  box one\n  box two\n  one -> two blue\n  one -> two red',
    );
    const after = dug(canvas, 's1', draw).canvas;
    expect(
      [ ...after.values() ].flatMap((part) =>
        'to' in part ? [ part.colour ] : [],
      ),
    ).toEqual(colours);
  },
);
