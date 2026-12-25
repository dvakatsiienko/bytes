import { expect, it } from 'vitest';

import { readCanvas, textOf } from '../server/canvas/canvas-file.ts';
import type { CanvasPart } from '../wire/index.ts';
import { roundnessOf } from './arrow-places.ts';
import { sayFault } from './check.ts';
import { drawParts } from './draw-parts.ts';
import { applyEdit, applyUndo } from './edit.ts';
import type { NewWork } from './edit.ts';
import { faultsSeen, seenWith } from './levels.ts';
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
  // an older vellum has to stop at it, or it would write the places away
  expect(textOf(canvas)).toContain('"version": 3');
  expect(textOf(drawn('box a\nbox b\na -> b'))).toMatch(
    /"a1": \{"from":"b1","to":"b2"\},[^]*"version": 1/u,
  );
});

it.each([ 'middle', 'right140', 'top07', 'centre5', '25', 'right12.5' ])(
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

it.each([ 'a.right 25 -> b', 'b ..> a.right 25%: asks' ])(
  'says how the place in «%s» is written',
  (line) => {
    expect(drawParts(`box a\nbox b\n${ line }`)).toMatchObject({
      refused: expect.stringMatching(
        /^line 3, .*: a place is one word with its part: a\.right25$/u,
      ) as string,
    });
  },
);

it.each([
  [
    'both, when it says as many as there are',
    'queries\nb91 -> b92: listens',
    [ 'queries', 'listens' ],
  ],
  [ 'none of two that say something else', 'pays', [ 'asks', 'hears', 'pays' ]],
  [
    'the other one, beside the one it names',
    'hears\nb91 -> b92: pays',
    [ 'pays', 'hears' ],
  ],
  [
    'both and one more',
    'queries\nb91 -> b92: listens\nb91 -> b92: pays',
    [ 'queries', 'listens', 'pays' ],
  ],
])('a dig says anew %s', (_, words, all) => {
  const { canvas } = edited(drawn('level l: all'), {
    does: 'dig',
    draw: 'box a\nbox b\na -> b: asks\na -> b: hears',
    part: 's1',
  });
  // his place on the first says nothing of the second
  const placed = edited(canvas, {
    does: 'change',
    part: 'a91',
    set:  { fromAt: 'right 25' },
  }).canvas;
  const dug = edited(placed, {
    does: 'dig',
    draw: `b91 -> b92: ${ words }`,
    part: 's1',
  }).canvas;
  expect(
    [ ...dug.values() ].flatMap((part) => ('from' in part ? [ part.text ] : [])),
  ).toEqual(all);
});

it('says of a place apart from its part that it is none, and reads a long line at once', () => {
  expect(drawParts('box a\nbox b\na.right 250 -> b')).toMatchObject({
    refused: expect.stringContaining('«right250» is no place on a') as string,
  });
  const since = performance.now();
  drawParts(`box a\nbox b\n${ 'a.right'.repeat(20_000) } -> b c`);
  expect(performance.now() - since).toBeLessThan(200);
});

it('looks for room beside a placed arrow in a large drawing too', () => {
  const many = Array.from(
    { length: 160 },
    (_, one) => `${ one % 16 === 0 ? 'next\n' : '' }box p${ one }: ${ one }`,
  );
  const arrows = many.flatMap((_, one) =>
    one % 16 === 15 ? [] : [ `p${ one } -> p${ one + 1 }` ],
  );
  const canvas = drawn(
    [
      ...many,
      ...arrows,
      ...arrows.slice(0, 20).map((arrow) => arrow.replace('->', '..>')),
      'next\nbox a\nbox b\na.right50 -> b.left50: asks for the whole list',
    ].join('\n'),
  );
  expect(
    faultsSeen(canvas).filter(({ is }) => is === 'words on another'),
  ).toEqual([]);
});

it('a dig takes the arrow of its own kind first', () => {
  const { canvas } = edited(drawn('level l: all'), {
    does: 'dig',
    draw: 'box a\nbox b\na -> b\na ..> b',
    part: 's1',
  });
  const dug = edited(canvas, {
    does: 'dig',
    draw: 'b91 ..> b92: asks',
    part: 's1',
  }).canvas;
  expect([ dug.get('a91'), dug.get('a92') ]).toEqual([
    canvas.get('a91'),
    { ...canvas.get('a92'), text: 'asks' },
  ]);
});

it.each([
  [
    'the one that ends there, by one end alone',
    'b91.right25 -> b92: pays',
    [ 'pays', 'hears' ],
  ],
  [
    'none of two with its words, for another place',
    'b91.top -> b92: asks',
    [ 'asks', 'asks', 'asks' ],
  ],
])('a dig that gives a place takes %s', (_, draw, all) => {
  const { canvas } = edited(drawn('level l: all'), {
    does: 'dig',
    draw: `box a\nbox b\na.right25 -> b.left25: asks\na.right75 -> b.left75: ${ all[ 1 ] ?? '' }`,
    part: 's1',
  });
  const dug = edited(canvas, { does: 'dig', draw, part: 's1' }).canvas;
  expect(
    [ ...dug.values() ].flatMap((part) => ('from' in part ? [ part.text ] : [])),
  ).toEqual(all);
  expect(
    endsIn(dug)
      .slice(0, 2)
      .map((one) => one.split(' "')[ 0 ]),
  ).toEqual(endsIn(canvas).map((one) => one.split(' "')[ 0 ]));
});

it('a dig that only adds a placed arrow makes room for its words, and moves nothing where no room helps', () => {
  const { canvas } = edited(drawn('level l: all'), {
    does: 'dig',
    draw: 'box a\nbox b',
    part: 's1',
  });
  const dig = (draw: string) =>
    edited(canvas, { does: 'dig', draw, part: 's1' }).canvas;
  expect(faultsSeen(dig('b91.right -> b92.left: authentication'))).toEqual([]);
  const twice = dig('b91.right -> b92.left\nb91.right ..> b92.left');
  expect(faultsSeen(twice)).toHaveLength(1);

  for (const id of [ 'b91', 'b92' ])
    expect(twice.get(id)).toEqual(canvas.get(id));
  // the second one stands where a hand put it: the first would have to go behind it
  const pinned = edited(canvas, {
    at:   [ 220, 56 ],
    does: 'move',
    part: 'b92',
  }).canvas;
  const beside = edited(pinned, {
    does: 'dig',
    draw: 'b91.right -> b92.left: authentication',
    part: 's1',
  }).canvas;
  expect(beside.get('b91')).toEqual(pinned.get('b91'));
});

it('one place an end was given stops no tidy and no drawing, and a free arrow goes round it', () => {
  const canvas = drawn(
    'box one\nbox two\nnext\nbox three\none -> two\nthree -> one',
  );
  const placed = edited(canvas, {
    does: 'change',
    part: 'a2',
    set:  { toAt: 'right 50' },
  }).canvas;
  expect(faultsSeen(edited(placed, { does: 'tidy' }).canvas)).toEqual([]);

  // no layout has room for these, so each is named and the drawing is there
  for (const [ text, fault ] of [
    [
      'section s\n  box a\n  card b\n  text c\n  box d: a word of it\nb -> s.top0',
      'a1 runs behind b1',
    ],
    [
      'down\ncircle z: one\nsection s: the list\n  circle a: store\nnext\ncard b: store\nbox c: a word of it\ntext d: the list\na.bottom -> s.top25',
      'a1 covers the title of s1',
    ],
  ] as const) {
    const made = drawn(text);
    expect(faultsSeen(made).map((one) => sayFault(one))).toContain(fault);
    expect(() => edited(made, { does: 'tidy' })).not.toThrow();
  }
});

it('names arrows that lie on each other from one given point, and lays them out all the same', () => {
  const canvas = drawn(`box one
next
box two
box three
box four
one -> two.left
three -> two.left
four ..> two.left`);
  const says = () => faultsSeen(canvas).map((one) => sayFault(one));
  expect(says()).toEqual([
    'a1 and a2 lie on each other, by the places their ends were given',
    'a1 and a3 lie on each other, by the places their ends were given',
  ]);
  expect(endsIn(edited(canvas, { does: 'tidy' }).canvas)).toEqual(
    endsIn(canvas),
  );
  // two lines so near only by the gap: a wider one keeps them apart
  expect(
    faultsSeen(
      drawn(`box a
box b
next
box c
box d
next
box e
a.right10 -> c
a.right90 -> e`),
    ),
  ).toEqual([]);
  // there and back between the same two points
  const both = drawn(
    'box one\nbox two\none.right -> two.left\ntwo.left -> one.right',
  );
  expect(endsIn(edited(both, { does: 'tidy' }).canvas)).toEqual(endsIn(both));
});

it('a dig that says one of two arrows between the same parts finds it by its places', () => {
  const canvas = drawn(`level store: the store
  box in
  box by
  in.top -> by.top: asks
  in.bottom -> by.bottom: hears`);
  const again = (draw: string) =>
    endsIn(edited(canvas, { does: 'dig', draw, part: 's1' }).canvas);
  expect(again('b1.bottom -> b2.bottom: hears it')).toEqual([
    'b1.top → b2.top "asks"',
    'b1.bottom → b2.bottom "hears it"',
  ]);
  expect(
    again('b1.bottom -> b2.bottom: hears\nb1.top -> b2.top: asks'),
  ).toEqual(endsIn(canvas));
  // the one that names its places is found first, wherever its line stands
  const half = drawn(`level store: the store
  box in
  box by
  in.right -> by.left: asks
  in -> by: hears`);
  expect(
    endsIn(
      edited(half, {
        does: 'dig',
        draw: 'b1.top -> b2: hears\nb1.right -> b2.left: asks',
        part: 's1',
      }).canvas,
    ),
  ).toEqual([ 'b1.right → b2.left "asks"', 'b1.top → b2 "hears"' ]);
  // the same two said again with no places, in any order
  expect(
    endsIn(
      edited(half, {
        does: 'dig',
        draw: 'b1 -> b2: hears\nb1 -> b2: asks',
        part: 's1',
      }).canvas,
    ),
  ).toEqual(endsIn(half));
});

it('meets the corner of a level as it is drawn: rounder once it is open', () => {
  const closed = drawn('level store: the store');
  const open = edited(closed, {
    does: 'dig',
    draw: 'box in',
    part: 's1',
  }).canvas;
  expect([ roundnessOf(closed, 's1'), roundnessOf(open, 's1') ]).toEqual([
    14, 22,
  ]);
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
