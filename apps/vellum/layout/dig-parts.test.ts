import { expect, it } from 'vitest';

import type { BlueprintPart, Placed } from '../wire/index.ts';
import { drawParts } from './draw-parts.ts';
import { applyEdit } from './edit.ts';
import { faultsSeen } from './levels.ts';

/** what a dig keeps of a part and of an arrow it says again: `levels.test.ts` holds the rest of it */

type Parts = ReadonlyMap<string, BlueprintPart>;
const highest = { arrow: 90, box: 90, section: 90 };
const drawn = (text: string) => {
  const made = drawParts(text);
  if ('refused' in made) throw new Error(made.refused);

  return made.blueprint;
};
const dig = (blueprint: Parts, part: string, draw: string) =>
  applyEdit(blueprint, { does: 'dig', draw, id: 'dig', part }, highest);
const dug = (blueprint: Parts, part: string, draw: string) => {
  const made = dig(blueprint, part, draw);
  if ('refused' in made) throw new Error(made.refused);

  return made;
};
const TILE: readonly (readonly [string, BlueprintPart])[] = [
  [ 's1', { at: [ 0, 0 ], level: true, size: [ 240, 72 ], text: 'level' }],
];

it('keeps a colour and letters where a dig says none, and grows a part for new ones', () => {
  const blueprint = drawn(
    'level l: all\n  box one green: some words to read\n  box two\n  one -> two red',
  );
  const kept = dug(blueprint, 's1', 'box b1: other words\nb1 -> b2').blueprint;
  expect(kept.get('b1')).toMatchObject({
    colour: 'green',
    text:   'other words',
  });
  expect(kept.get('a1')).toMatchObject({ colour: 'red' });
  const large = dug(
    blueprint,
    's1',
    'box b1 blue large: some words to read',
  ).blueprint;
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
    const blueprint = new Map<string, BlueprintPart>([
      ...TILE,
      [ 'b1', { ...his, at: [ 36, 56 ], size: [ 520, 60 ] }],
    ]);
    const after = dug(blueprint, 's1', draw).blueprint;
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
    const blueprint = new Map<string, BlueprintPart>([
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
      blueprint,
      { does: 'dig', draw, id: 'dig', part: 's1' },
      highest,
      shapes,
    );
    const { size } = ('blueprint' in after &&
      after.blueprint.get('d1')) as Placed;
    expect(size[ 0 ]).toBe(w);
    expect(size[ 1 ]).toBeGreaterThan(h);
  },
);

it('grows a part he sized for a word that large letters would break', () => {
  const blueprint = new Map<string, BlueprintPart>([
    ...TILE,
    [ 'b1', { at: [ 36, 56 ], in: 's1', pin: true, size: [ 120, 200 ], text: 'is' }],
  ]);
  const { size } = dug(
    blueprint,
    's1',
    'box b1 large: internationalisation',
  ).blueprint.get('b1') as Placed;
  expect(size[ 0 ]).toBeGreaterThan(200);
  expect(size[ 1 ]).toBe(200);
});

it('writes no colour over where fewer arrows are said than there are, one with words among them', () => {
  const blueprint = drawn(
    'level l: all\n  box one\n  box two\n  one -> two blue\n  one -> two: yes',
  );
  const after = dug(blueprint, 's1', 'b1 -> b2 red').blueprint;
  expect(
    [ ...after.values() ].flatMap((part) => ('to' in part ? [ part.colour ] : [])),
  ).toEqual([ 'blue', undefined, 'red' ]);
});

it('measures new words of a part in the letters it has', () => {
  const blueprint = drawn('level l: all\n  box one small: few');
  const words = 'some short words '.repeat(16).trim();
  const [ named, bare ] = [ 'box b1 small', 'box b1' ].map((line) =>
    dug(blueprint, 's1', `${ line }: ${ words }`).blueprint.get('b1'),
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
    const blueprint = drawn(
      'level l: all\n  box one\n  box two\n  one -> two blue\n  one -> two red',
    );
    const after = dug(blueprint, 's1', draw).blueprint;
    expect(
      [ ...after.values() ].flatMap((part) =>
        'to' in part ? [ part.colour ] : [],
      ),
    ).toEqual(colours);
  },
);
