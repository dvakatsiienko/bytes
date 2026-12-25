import { expect, it } from 'vitest';

import { textOf } from '../server/canvas/canvas-file.ts';
import { isPlaced } from '../wire/index.ts';
import type { CanvasEdit, CanvasPart, Placed } from '../wire/index.ts';
import { rectsOf } from './arrows.ts';
import { faultsOf } from './check.ts';
import { drawParts } from './draw-parts.ts';
import { applyEdit, applyUndo } from './edit.ts';
import type { NewWork } from './edit.ts';
import { faultsSeen, seenWith } from './levels.ts';
import { readOrder } from './reading-order.ts';
import { spotOf } from './tidy.ts';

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
const made = (canvas: Parts, edit: object) => {
  const after = applyEdit(canvas, { id: 'one', ...edit } as NewWork, highest);
  if ('refused' in after) throw new Error(after.refused);

  return after;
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

it('gives what stands beside many open levels room for letters he can read, all of it in his window', () => {
  const canvas = filled();
  const open = new Set([ 's1', 's2', 's3', 's4' ]);
  const { parts } = seenWith(canvas, open);
  const top = [ ...parts ].flatMap(([ id, part ]) =>
    isPlaced(part) && part.in === undefined ? [ [ id, part ] as const ] : [],
  );
  const zoom = Math.min(
    ...(
      [
        [ 0, 1344 ],
        [ 1, 748 ],
      ] as const
    ).map(
      ([ axis, room ]) =>
        room /
        (Math.max(...top.map(([ , { at, size }]) => at[ axis ] + size[ axis ])) -
          Math.min(...top.map(([ , { at }]) => at[ axis ]))),
    ),
  );

  for (const [ id, { size }] of top.filter(([ one ]) => !open.has(one)))
    for (const axis of [ 0, 1 ] as const)
      expect(
        (size[ axis ] / (canvas.get(id) as (typeof top)[ 0 ][ 1 ]).size[ axis ]) *
          14 *
          zoom,
      ).toBeGreaterThanOrEqual(11);
});

it('puts a mark where he pressed beside parts that are drawn larger, and draws none larger for where the drawing lies', () => {
  const canvas = filled();
  const { fileAt, seenAt } = seenWith(
    canvas,
    new Set([ 's1', 's2', 's3', 's4' ]),
  );

  for (let x = 0; x < 3000; x += 37) {
    const [ back ] = seenAt(undefined, fileAt(undefined, [ x, 0 ]));
    const [ again ] = seenAt(undefined, fileAt(undefined, [ back, 0 ]));
    expect(again).toBeCloseTo(back);
  }
  const far = (from: number): Parts =>
    new Map([
      [ 's1', { at: [ from, 0 ], level: true, size: [ 240, 72 ], text: 'a' }],
      [ 'b1', { at: [ from + 400, 0 ], size: [ 200, 60 ], text: 'b' }],
    ]);
  const widthOf = (from: number) =>
    (seenWith(far(from), new Set([ 's1' ])).parts.get('b1') as { size: number[] })
      .size[ 0 ];
  expect([ widthOf(0), widthOf(-3000), widthOf(9000) ]).toEqual([ 200, 200, 200 ]);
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

it('lays no new level on a part, and leaves a section that is none already as large as it is', () => {
  const canvas = drawn(NINE);
  const { at } = canvas.get('b1') as { at: [number, number] };
  const on = (level: boolean) =>
    applyEdit(
      canvas,
      {
        does: 'add',
        id:   'on',
        kind: 'section',
        part: {
          at:   [ at[ 0 ] + 8, at[ 1 ] ],
          text: 'store',
          ...(level ? { level } : {}),
        },
      },
      highest,
    );
  const alone: Parts = new Map([
    [ 'b1', { at: [ 0, 0 ], size: [ 200, 60 ], text: 'alone' }],
  ]);
  expect(
    applyEdit(
      alone,
      {
        does: 'add',
        id:   'first',
        kind: 'section',
        part: { at: [ 0, 0 ], level: true, text: 'a' },
      },
      highest,
    ),
  ).toMatchObject({ refused: expect.stringContaining('b1') as string });
  expect(on(true)).toMatchObject({
    refused: expect.stringContaining('b1') as string,
  });
  const made = on(false);
  if ('refused' in made) throw new Error(made.refused);
  expect(
    applyEdit(
      made.canvas,
      { does: 'change', id: 'none', part: 's91', set: { level: null } },
      highest,
    ),
  ).toMatchObject({ changes: [{ after: made.canvas.get('s91') }] });
});

it('gives a level room for its whole title beside its sign, and names one that has too little', () => {
  const canvas = drawn(
    'level board: the board: what waits for him\nbox b: other',
  );
  const [ w ] = (canvas.get('s1') as { size: [number, number] }).size;
  expect(faultsSeen(canvas)).toEqual([]);
  const narrow = new Map([
    ...canvas,
    [ 's1', { ...canvas.get('s1'), size: [ w - 40, 72 ] } as CanvasPart ],
  ]);
  expect(faultsSeen(narrow)).toMatchObject([
    { is: 'words cut', parts: [ 's1' ] },
  ]);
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

it('leads no arrow over a closed level', () => {
  const row = (at: [number, number], more = {}): CanvasPart => ({
    at,
    size: [ 240, 72 ],
    text: 'words',
    ...more,
  });
  const parts = new Map<string, CanvasPart>([
    [ 'b1', row([ 0, 0 ]) ],
    [ 's1', row([ 340, 0 ], { level: true }) ],
    [ 'b2', row([ 680, 0 ]) ],
    [ 'b3', row([ 36, 56 ], { in: 's1' }) ],
    [ 'a1', { from: 'b1', to: 'b2' }],
  ]);
  const closed = seenWith(parts, new Set()).parts;
  expect(faultsOf(closed)).toEqual([]);
  // told a way straight through, the check says so
  const through = new Map([
    [
      'a1',
      {
        corners: [
          { x: 240, y: 36 },
          { x: 680, y: 36 },
        ],
      },
    ],
  ]);
  expect(faultsOf(closed, through)).toEqual([
    { is: 'behind a part', parts: [ 'a1', 's1' ] },
  ]);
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

  for (const [ by, is ] of [
    [
      'clio',
      { refused: expect.stringContaining('s1 would hold 10') as string },
    ],
    // his own hand may
    [ 'dima', { part: expect.any(String) as string }],
  ] as const)
    for (const edit of [
      { does: 'add', kind: 'box', part: { in: 's1', text: 'more' } },
      { does: 'move', in: 's1', part: 'b1' },
      { at: [ 40, 900 ], does: 'move', in: 's1', part: 'b1' },
    ])
      expect(
        applyEdit(full, { ...edit, by, id: 'ten' } as NewWork, highest),
      ).toMatchObject(is);
  // nor is a section that holds ten made a level
  const ten = applyEdit(
    full,
    { by: 'dima', does: 'move', id: 'x', in: 's1', part: 'b1' },
    highest,
  );
  if ('refused' in ten) throw new Error(ten.refused);
  const open = applyEdit(
    ten.canvas,
    { does: 'change', id: 'y', part: 's1', set: { level: null } } as NewWork,
    highest,
  );
  if ('refused' in open) throw new Error(open.refused);
  expect(
    applyEdit(
      open.canvas,
      { by: 'clio', does: 'change', id: 'z', part: 's1', set: { level: true } },
      highest,
    ),
  ).toMatchObject({
    refused: expect.stringContaining('would hold 10') as string,
  });
  // one that is in there already moves as it did
  expect(
    applyEdit(
      full,
      { at: [ 40, 900 ], by: 'clio', does: 'move', id: 'own', part: old },
      highest,
    ),
  ).toMatchObject({ part: old });
  const swapped = dug(full, 's1', `gone ${ old }\nbox more`).canvas;
  expect(swapped.has(old)).toBe(false);
  expect(swapped.size).toBe(full.size);
});

it.each([
  [ 'an arrow to an arrow', 'b11 -> a1', 'no part a1' ],
  [ 'an arrow to one that goes', 'gone b11\nb12 -> b11', 'no part b11' ],
  [ 'one that goes and is drawn', 'gone b11\nbox b11: anew', 'goes by this' ],
  [ 'more of a part, with no words', 'about b11:', 'says nothing about it' ],
  [ 'a wrap of one that is there', 'section w: wrap\n  box b11', '--in puts it' ],
  [ 'a level said as a section', 'section s11: other', 's11 is a level' ],
  [ 'a section said as a level', 'level s12: other', 's12 is a section' ],
  [
    'a board with too long a name',
    `board d ${ 'j'.repeat(395) }/a.html`,
    'at most 400',
  ],
])('refuses in a dig, and saves nothing of it: %s', (_what, draw, why) => {
  const canvas = nested();
  expect(dig(canvas, 's1', draw)).toMatchObject({
    refused: expect.stringContaining(why) as string,
  });
});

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
  'keeps the width he gave a design board under a longer title, %s',
  (_what, shape, [ w, h ], times) => {
    const shapes = shape && new Map([[ 'j/a.dc.html', shape ]]);
    const canvas = new Map<string, CanvasPart>([
      ...TILE,
      [
        'd1',
        {
          at:    [ 36, 56 ],
          board: 'j/a.dc.html',
          in:    's1',
          pin:   true,
          size:  [ w, h ],
          text:  'a',
        },
      ],
    ]);
    const draw = `board d1 j/a.dc.html: ${ 'some more words '.repeat(times) }`;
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

it('keeps two arrows of one dig that run the same way, and one said alone in other words is a new one, the others named', () => {
  const canvas = dug(nested(), 's1', 'b11 -> b12: one\nb11 -> b12: two').canvas;
  const wordsIn = (parts: Parts) =>
    [ ...parts.values() ].flatMap((part) =>
      'to' in part && part.from === 'b11' ? [ part.text ] : [],
    );
  expect(wordsIn(canvas)).toEqual([ 'one', 'two' ]);
  const { canvas: more, dug: told } = dug(canvas, 's1', 'b11 -> b12: anew');
  expect(wordsIn(more)).toEqual([ 'one', 'two', 'anew' ]);
  expect(told?.left).toEqual(
    expect.arrayContaining(
      [ ...canvas ].flatMap(([ id, part ]) =>
        'to' in part && part.from === 'b11' ? [ id ] : [],
      ),
    ),
  );
  // each one it names can be taken away by the same file, and nothing moves for it
  const twin = [ ...canvas.keys() ].find((id) => canvas.get(id)?.text === 'one');
  const { canvas: fewer } = dug(
    canvas,
    's1',
    `gone ${ twin ?? '' }\nb11 -> b12: anew\nb11 -> b12: two`,
  );
  expect(wordsIn(fewer)).toEqual([ 'two', 'anew' ]);
  expect(fewer.get('b12')).toEqual(canvas.get('b12'));
  // one line beside one that goes says nothing of the other that stays
  expect(
    wordsIn(dug(canvas, 's1', `gone ${ twin ?? '' }\nb11 -> b12: anew`).canvas),
  ).toEqual([ 'two', 'anew' ]);
  expect(dig(canvas, 's1', 'gone a99')).toMatchObject({
    refused: 'line 1: there is no a99 in s1',
  });
});

it('takes no dig back while a later part sits in it or ends on it', () => {
  const made = dug(drawn(NINE), 's1', 'section g: group\n  box c: gamma');
  const later = (edit: CanvasEdit) => {
    const added = applyEdit(made.canvas, edit as NewWork, highest);
    if ('refused' in added) throw new Error(added.refused);

    return applyUndo(added.canvas, 's1', made.changes);
  };
  expect(
    later({
      does: 'add',
      id:   'in',
      kind: 'box',
      part: { in: 's91', text: 'l' },
    }),
  ).toEqual({ refused: 'b92 sits in s91, which would go: delete b92 first' });
  expect(
    later({
      does: 'add',
      id:   'on',
      kind: 'arrow',
      part: { from: 'b1', to: 'b91' },
    }),
  ).toEqual({ refused: 'a91 ends on b91, which would go: delete a91 first' });
});

it('lays nothing on another when a part leaves a level, or a level stops being one', () => {
  const canvas = filled();
  const crowd = (parts: Parts) =>
    faultsSeen(parts).filter(({ is }) => is.startsWith('on '));
  const edited = (edit: object) => {
    const made = applyEdit(canvas, { id: 'one', ...edit } as NewWork, highest);
    if ('refused' in made) throw new Error(made.refused);

    return made.canvas;
  };
  expect(crowd(edited({ does: 'move', in: null, part: 'b11' }))).toEqual([]);
  expect(
    crowd(edited({ does: 'change', part: 's1', set: { level: null } })),
  ).toEqual([]);
  // two of them are named together, so he frees both at once
  const both = new Map(canvas);
  const by = canvas.get('s1');
  if (isPlaced(by))
    for (const [ id, down ] of [
      [ 'b98', 0 ],
      [ 'b99', 60 ],
    ] as const)
      both.set(id, {
        at:   [ by.at[ 0 ] + by.size[ 0 ] + 40, by.at[ 1 ] + down ],
        pin:  true,
        size: [ 120, 52 ],
        text: id,
      });
  expect(
    applyEdit(
      both,
      {
        does: 'change',
        id:   'p',
        part: 's1',
        set:  { level: null },
      } as NewWork,
      highest,
    ),
  ).toMatchObject({
    refused: expect.stringMatching(
      /b98.*b99.*free (?:both|them|b98)/u,
    ) as string,
  });
  // a hand put one beside the tile: its place wins, and with the pin off the same edit is done
  const plain = { does: 'change', part: 's1', set: { level: null } };
  const tile = canvas.get('s1');
  if (!isPlaced(tile)) throw new Error('no s1');
  const beside: [number, number] = [ tile.at[ 0 ] + tile.size[ 0 ] + 40, tile.at[ 1 ] ];
  const [ , far ] = tile.at;

  for (const [ at, isIn ] of [
    [ beside, true ],
    // so far off that nothing comes there, it stands still and stops nothing
    [ [ 9_000, far ] as [number, number], false ],
  ] as const) {
    const held = new Map(canvas).set('b99', {
      at,
      pin:  true,
      size: [ 120, 52 ],
      text: 'his',
    });
    const made = applyEdit(held, { id: 'p', ...plain } as NewWork, highest);
    if (isIn)
      expect(made).toEqual({
        refused:
          's1 needs the room where b99 stands, and what a hand put in its place stays there: move b99, or free it',
      });
    else
      expect('canvas' in made && made.canvas.get('b99')).toEqual(
        held.get('b99'),
      );
  }
  // into one from beside it, where the kept place would be outside of it
  const inside = edited({
    by:   'dima',
    does: 'move',
    in:   's1',
    part: 'b1',
  }).get('b1');
  expect(inside).toMatchObject({ in: 's1' });
  expect(isPlaced(inside) && Math.min(...inside.at)).toBeGreaterThanOrEqual(0);
  // and one that holds nothing yet
  expect(
    applyEdit(
      drawn(NINE),
      { does: 'change', id: 'no', part: 's1', set: { level: null } },
      highest,
    ),
  ).toMatchObject({ part: 's1' });
});

it.each([
  [ 'a section with one', 'section s: steps\n  box a: a' ],
  [ 'a row', 'section s: steps\n  box a: a\n  box b: b' ],
  [ 'a column', 'section s: steps\n  box a: a\n  next\n  box b: b' ],
  [
    'two rows of two',
    'section s: steps\n  box a: a\n  box b: b\n  next\n  box x: x\n  box y: y',
  ],
  [ 'an empty section', 'section s: steps' ],
])(
  'reads boxes in the order they came, by an add and by a dig: %s',
  (_what, inner) => {
    const around = drawn(`level l: all\n  ${ inner.replaceAll('\n', '\n  ') }`);
    const [ section = '' ] =
      [ ...around ].find(([ , part ]) => isPlaced(part) && part.text === 'steps') ??
      [];
    const read = (canvas: Parts) =>
      rowsIn(canvas, section)
        .flat()
        .map((id) => canvas.get(id)?.text);
    const there = read(around);

    // three rows of two would look like two columns of three
    for (const late of [ 'c d', 'c d e f g', 'c d e f', 'c some_words e' ]) {
      const texts = late.split(' ');
      let added = around;

      for (const [ index, text ] of texts.entries()) {
        const made = applyEdit(
          added,
          { does: 'add', id: text, kind: 'box', part: { in: section, text } },
          { box: 20 + index },
        );
        if ('refused' in made) throw new Error(made.refused);
        added = made.canvas;
      }
      expect(read(added)).toEqual([ ...there, ...texts ]);
      const lines = texts.map((text) => `  box ${ text }: ${ text }`);

      for (const between of [ '\n', '\n  next\n' ])
        expect(
          read(
            dug(
              around,
              's1',
              `section ${ section }: steps\n${ lines.join(between) }`,
            ).canvas,
          ),
        ).toEqual([ ...there, ...texts ]);
    }
  },
);

it('reads boxes of one and two lines in the order they came, however full the section is', () => {
  let canvas = drawn(
    'section s: steps\n  box a: one\n  box b: one\n  box c: one',
  );
  const came = [ 'one', 'one', 'one' ];

  for (const [ index, text ] of [ 'c', 'd', 'x\ny', 'e' ].entries()) {
    const made = applyEdit(
      canvas,
      { does: 'add', id: text, kind: 'box', part: { in: 's1', text } },
      { box: 9 + index },
    );
    if ('refused' in made) throw new Error(made.refused);
    ({ canvas } = made);
    came.push(text);
    expect(
      rowsIn(canvas, 's1')
        .flat()
        .map((id) => canvas.get(id)?.text),
    ).toEqual(came);
  }
});

it.each([
  // with three no way reads right that moves none of them
  [ 'two', 2, 2 ],
  [ 'three', 1, 0 ],
])(
  'leaves the rows of a level as they are when a section of %s rows of two gets %i more, and reads that one in order',
  (rows, more, still) => {
    const pairs = [
      'a: a\n    box b: b',
      'c: c\n    box d: d',
      'e: e\n    box f: f',
    ]
      .slice(0, rows === 'two' ? 2 : 3)
      .join('\n    next\n    box ');
    const canvas = drawn(
      `level l: all\n  section one: 1\n    box ${ pairs }\n  section two: 2\n    box p: p\n    box q: q\n  next\n  section three: 3\n    box r: r\n  section four: 4\n    box t: t`,
    );
    const late = [ 'x', 'y' ].slice(0, more);
    const next = dug(
      canvas,
      's1',
      `section s2: 1\n${ late.map((one) => `  box ${ one }: ${ one }`).join('\n') }`,
    ).canvas;
    expect(rowsIn(next, 's1')).toEqual(rowsIn(canvas, 's1'));
    expect(rowsIn(next, 's2').slice(0, still)).toEqual(
      rowsIn(canvas, 's2').slice(0, still),
    );
    expect(
      rowsIn(next, 's2')
        .flat()
        .map((id) => next.get(id)?.text),
    ).toEqual([
      ...rowsIn(canvas, 's2')
        .flat()
        .map((id) => canvas.get(id)?.text),
      ...late,
    ]);
  },
);

it('puts a wide part under a narrow one inside its section, not out at its left', () => {
  const canvas = drawn(
    'section s: a title so long that two boxes fit next to each other\n  box a: a\nsection t: t\n  box z: z\nnext\nbox k: k',
  );
  const made = applyEdit(
    canvas,
    {
      does: 'add',
      id:   'wide',
      kind: 'box',
      part: {
        in:   's1',
        text: 'some longer words that wrap over more than one line of a box, surely they do',
      },
    },
    { box: 9 },
  );
  if ('refused' in made) throw new Error(made.refused);
  const [ one, wide ] = [ 'b1', 'b10' ].map((id) => made.canvas.get(id));
  expect(isPlaced(wide) && isPlaced(one) && wide.at[ 0 ] >= one.at[ 0 ]).toBe(true);
});

it('puts a new part beside a column that has the room, not on the section under it', () => {
  const canvas = drawn(
    'section s: a title so long that two boxes fit next to each other\n  box a: a\n  next\n  box b: b\nnext\nsection t: other\n  box z: z',
  );
  const made = applyEdit(
    canvas,
    { does: 'add', id: 'late', kind: 'box', part: { in: 's1', text: 'c' } },
    { box: 9 },
  );
  if ('refused' in made) throw new Error(made.refused);
  expect(faultsSeen(made.canvas)).toEqual(faultsSeen(canvas));
});

it('goes on in the column it began beside a drawing wider than one row may be', () => {
  let canvas = drawn(
    Array.from({ length: 5 }, (_, row) =>
      Array.from({ length: 10 }, (_one, at) => `box p${ row }${ at }: one`).join(
        '\n',
      ),
    ).join('\nnext\n'),
  );
  const at: number[] = [];

  for (const box of [ 60, 61, 62 ]) {
    const made = applyEdit(
      canvas,
      { does: 'add', id: `${ box }`, kind: 'box', part: { text: 'late' } },
      { box },
    );
    if ('refused' in made) throw new Error(made.refused);
    ({ canvas } = made);
    const part = canvas.get(`b${ box + 1 }`);
    if (isPlaced(part)) at.push(part.at[ 0 ]);
  }
  expect(new Set(at).size).toBe(1);
});

const LONG = 'w'.repeat(40);

it('judges a dig as it does a new drawing, and by nothing that stood there before', () => {
  const canvas = nested();
  const [ one = '', two = '' ] = [ ...canvas ].flatMap(([ id, part ]) =>
    isPlaced(part) && part.in === 's1' && id.startsWith('b') ? [ id ] : [],
  );
  const cut = {
    refused: expect.stringMatching(/^s1 can't be laid out well: .+/u) as string,
  };
  // arrows alone, in it and out of it
  expect(dig(canvas, 's1', `${ one } -> ${ two }: ${ LONG }`)).toMatchObject(cut);
  expect(dig(canvas, 's1', `${ one } -> b1: ${ LONG }`)).toMatchObject(cut);

  // that same arrow, there before: a dig beside it goes in, and one that says it anew does not
  const old = new Map(canvas).set('a99', { from: one, text: LONG, to: 'b1' });
  const more = dug(old, 's1', 'box more').canvas;
  expect([ more.size, more.get('a99') ]).toEqual([ old.size + 1, old.get('a99') ]);
  expect(dig(old, 's1', `${ one } -> b1: ${ LONG }x`)).toMatchObject(cut);

  // a box whose words a hand made too long stays as it is
  const tall = old.get(two);
  if (!isPlaced(tall)) throw new Error('no box');
  const full = new Map(old).set(two, { ...tall, text: 'a\n'.repeat(8) });
  expect(dug(full, 's1', 'box more').canvas.get(two)).toMatchObject({
    size: tall.size,
  });
});

it('makes a section wider for a longer title that a dig gives it', () => {
  const title = 'a title that is a good deal longer than it was';
  const made = dug(nested(), 's1', `section s12: ${ title }`).canvas;
  expect(made.get('s12')).toMatchObject({ text: title });
  expect(faultsSeen(made)).toEqual([]);
});

it('refuses a title too long for its section with the limit, and leaves one that stands so', () => {
  const long = 'how the store keeps every word he writes and gives it back';
  const why = { refused: expect.stringContaining('one holds 360') as string };
  expect(drawParts(`level l: ${ long }`)).toMatchObject(why);
  const canvas = new Map(nested());
  const change = (part: string, set: object) =>
    applyEdit(
      canvas,
      { by: 'clio', does: 'change', id: 'c', part, set } as NewWork,
      highest,
    );
  expect(change('s2', { text: long })).toMatchObject(why);
  expect(dig(canvas, 's1', `section s12: ${ long }`)).toMatchObject(why);
  expect(
    applyEdit(
      canvas,
      { does: 'add', id: 'a', kind: 'section', part: { text: long } },
      highest,
    ),
  ).toMatchObject(why);

  const inner = canvas.get('s12');
  const tile = canvas.get('s2');
  if (!isPlaced(inner) || !isPlaced(tile)) throw new Error('no section');
  canvas.set('s12', { ...inner, text: long });
  canvas.set('s2', { ...tile, text: long });
  expect(change('s2', { description: 'more' })).toMatchObject({ part: 's2' });
  expect(change('s2', { level: null })).toMatchObject({ part: 's2' });
  expect(
    dug(canvas, 's1', `section s12: ${ long }\n  box more`).canvas.get('s12'),
  ).toMatchObject({ text: long });
});

it.each([
  [ 'by a parts file', () => drawn('section s: later\nbox one') ],
  [
    'by a tidy',
    () => {
      const small = new Map(drawn('section s: later\nbox one'));
      small.set('s1', { at: [ 0, 0 ], size: [ 60, 40 ], text: 'later' });
      const made = applyEdit(small, { does: 'tidy', id: 't' }, highest);
      if ('refused' in made) throw new Error(made.refused);

      return made.canvas;
    },
  ],
  [
    'by a hand, smaller than any part, with one beside it',
    () =>
      new Map<string, CanvasPart>([
        [ 's1', { at: [ 0, 0 ], pin: true, size: [ 60, 40 ], text: 'later' }],
        [ 'b1', { at: [ 80, 0 ], size: [ 120, 52 ], text: 'one' }],
      ]),
  ],
])('has room for the first box of an empty section made %s', (_how, make) => {
  for (const text of [ 'a', 'some words that fill a few lines, '.repeat(6) ]) {
    const canvas = make();
    const made = applyEdit(
      canvas,
      { does: 'add', id: 'a', kind: 'box', part: { in: 's1', text } },
      highest,
    );
    if ('refused' in made) throw new Error(made.refused);
    expect(faultsOf(made.canvas)).toEqual([]);
    const back = applyUndo(made.canvas, made.part, made.changes);
    expect('canvas' in back && back.canvas).toEqual(canvas);
  }
});

it.each([
  [
    'another box came into it',
    { does: 'add', kind: 'box', part: { at: [ 60, 80 ], in: 's1', text: 'his' } },
  ],
  [
    'another one stands where one beside it goes back to',
    { does: 'add', kind: 'box', part: { at: [ 404, 0 ], text: 'his' } },
  ],
  [ 'one beside it was moved', { at: [ 1000, 0 ], does: 'move', part: 'b1' }],
])('takes the first box back alone once %s', (_what, edit) => {
  const small = new Map<string, CanvasPart>([
    [ 's1', { at: [ 0, 0 ], size: [ 60, 40 ], text: 'later' }],
    [ 'b1', { at: [ 80, 0 ], size: [ 120, 52 ], text: 'one' }],
    [ 'b2', { at: [ 400, 0 ], size: [ 120, 52 ], text: 'two' }],
  ]);
  const first = made(small, {
    does: 'add',
    kind: 'box',
    part: { in: 's1', text: 'the first' },
  });
  const later = made(first.canvas, { by: 'dima', ...edit });
  const back = applyUndo(
    later.canvas,
    first.part,
    first.changes,
    new Map([[ later.part ?? '', undefined ]]),
  );
  const left = new Map(later.canvas);
  left.delete(first.part ?? '');
  expect('canvas' in back && back.canvas).toEqual(left);
  expect(faultsOf(left)).toEqual([]);
});

it('takes a first box in from beside an empty section, and lets it out again', () => {
  const canvas = new Map<string, CanvasPart>([
    [ 's1', { at: [ 0, 0 ], size: [ 60, 40 ], text: 'later' }],
    [ 'b1', { at: [ 80, 0 ], size: [ 120, 52 ], text: 'one' }],
    [ 'b2', { at: [ 240, 0 ], size: [ 120, 52 ], text: 'two' }],
  ]);
  const {
    canvas: moved,
    changes,
    part,
  } = made(canvas, {
    does: 'move',
    in:   's1',
    part: 'b1',
  });
  expect(moved.get('b1')).toMatchObject({ in: 's1' });
  expect(faultsOf(moved)).toEqual([]);
  const back = applyUndo(moved, part, changes);
  expect('canvas' in back && back.canvas).toEqual(canvas);
});

it('leaves an empty section as small as a hand made it', () => {
  const canvas = new Map<string, CanvasPart>([
    [ 's1', { at: [ 0, 0 ], pin: true, size: [ 121, 101 ], text: 'later' }],
    [ 'b1', { at: [ 200, 0 ], pin: true, size: [ 120, 52 ], text: 'one' }],
  ]);
  expect(made(canvas, { does: 'tidy' }).canvas).toEqual(canvas);
});

/** a level that holds one part, and grows to 372 by 164 as a plain section */
const TILE: readonly (readonly [string, CanvasPart])[] = [
  [ 's1', { at: [ 0, 0 ], level: true, size: [ 240, 72 ], text: 'level' }],
  [ 'b1', { at: [ 36, 56 ], in: 's1', size: [ 300, 72 ], text: 'in it' }],
];
it.each<[string, Record<string, CanvasPart>]>([
  [
    'lies on another',
    {
      b2: { at: [ 600, -200 ], size: [ 400, 200 ], text: 'ground' },
      b3: { at: [ 640, -100 ], pin: true, size: [ 120, 52 ], text: 'his' },
    },
  ],
  [
    'stands behind one that need not move',
    {
      b2: { at: [ 700, 0 ], size: [ 120, 52 ], text: 'between' },
      b3: { at: [ 880, 0 ], pin: true, size: [ 120, 52 ], text: 'his' },
    },
  ],
])('grows a section beside a pinned part that %s', (_what, beside) => {
  const canvas = new Map([ ...TILE, ...Object.entries(beside) ]);
  const { canvas: plain } = made(canvas, {
    does: 'change',
    part: 's1',
    set:  { level: null },
  });
  expect(plain.get('s1')).toMatchObject({ size: [ 372, 164 ] });

  for (const [ id, part ] of Object.entries(beside))
    expect(plain.get(id)).toEqual(part);
});

it('says that each of two pinned parts has to go, when each is in the way by itself', () => {
  const his = { pin: true, size: [ 60, 52 ], text: 'his' } as const;
  const plain = { does: 'change', id: 'c', part: 's1', set: { level: null } };
  const both = new Map<string, CanvasPart>([
    ...TILE,
    [ 'b8', { at: [ 280, 0 ], ...his, size: [ 60, 52 ] }],
    [ 'b9', { at: [ 280, 80 ], ...his, size: [ 60, 52 ] }],
  ]);
  expect(applyEdit(both, plain as NewWork, highest)).toEqual({
    refused:
      's1 needs the room where b8, b9 stand, and what a hand put in its place stays there: move them all, or free b8, and b9',
  });
});

it('grows no section that hangs out of its own onto a part a hand put beside that one', () => {
  const canvas = new Map<string, CanvasPart>([
    [ 's9', { at: [ 0, 0 ], size: [ 300, 100 ], text: 'around' }],
    ...TILE,
    [
      's1',
      { at: [ 100, 60 ], in: 's9', level: true, size: [ 240, 72 ], text: 'level' },
    ],
    [ 'b9', { at: [ 150, 150 ], pin: true, size: [ 120, 52 ], text: 'his' }],
  ]);
  expect(
    applyEdit(
      canvas,
      { does: 'change', id: 'c', part: 's1', set: { level: null } },
      highest,
    ),
  ).toEqual({
    refused:
      's1 needs the room where b9 stands, and what a hand put in its place stays there: move b9, or free it',
  });
});

it.each([
  [ 'its name alone', 'box b1', 12, { pin: true }],
  [ 'its own words', 'box b1: WORDS', 12, { pin: true }],
  [ 'its own words, that fit a larger one', 'box b1: WORDS', 4, { pin: true }],
  [ 'its own words, and nobody pinned it', 'box b1: WORDS', 4, {}],
] as const)(
  'leaves a part with too many words as large as it is when a dig says %s',
  (_what, line, times, pin) => {
    const text = 'a long line of words that he wrote. '.repeat(times).trim();
    const his = {
      at:   [ 36, 56 ],
      in:   's1',
      ...pin,
      size: [ 280, 72 ],
      text,
    } as const;
    const canvas = new Map<string, CanvasPart>([
      ...TILE,
      [ 'b1', { ...his, at: [ ...his.at ], size: [ ...his.size ] }],
    ]);
    const after = dug(
      canvas,
      's1',
      `${ line.replace('WORDS', text) }\nbox new: more`,
    ).canvas;
    expect(after.get('b1')).toEqual(his);
    expect(after.size).toBe(3);
  },
);

it('refuses a word no arrow has room for with the limit, and leaves one that stands so', () => {
  const canvas = drawn('box one\nbox two\none -> two: asks');
  const [ arrow = '' ] = [ ...canvas.keys() ].filter((id) => id.startsWith('a'));
  const edited = (edit: object) =>
    applyEdit(canvas, { by: 'clio', id: 'a', ...edit } as NewWork, highest);
  const long = `see ${ LONG }`;
  const why = { refused: expect.stringContaining('at most 160 px') as string };
  expect(
    edited({
      does: 'add',
      kind: 'arrow',
      part: { from: 'b2', to: 'b1', text: long },
    }),
  ).toMatchObject(why);
  const say = { does: 'change', part: arrow, set: { text: long } };
  expect(edited(say)).toMatchObject(why);
  expect(edited({ ...say, by: 'dima' })).toMatchObject({ part: arrow });
});

it('digs into a level while the top view holds too much already', () => {
  const canvas = new Map(drawn(NINE));
  canvas.set('b80', { at: [ 0, 2000 ], size: [ 240, 72 ], text: 'the tenth' });
  expect(dug(canvas, 's1', 'box one').canvas.size).toBe(canvas.size + 1);
});

/** a level that holds b11, b12, a level s11 and a section s12 with a part in each */
const nested = () => {
  const made = applyEdit(
    drawn(NINE),
    {
      does: 'dig',
      draw: 'box one: 1\nbox two: 2\nnext\nlevel in: 3\n  box three: 4\nsection open: 5\n  box four: 6',
      id:   'nested',
      part: 's1',
    },
    { arrow: 10, box: 10, section: 10 },
  );
  if ('refused' in made) throw new Error(made.refused);

  return made.canvas;
};

/** how the parts of a section are read */
const rowsIn = (canvas: Parts, section: string) =>
  readOrder(
    [ ...canvas ].flatMap(([ id, part ]) =>
      isPlaced(part) && part.in === section ? [ spotOf([ id, part ]) ] : [],
    ),
  ).rows;

type Parts = ReadonlyMap<string, CanvasPart>;

it('takes the same words under another look as they fit, as a new drawing does', () => {
  for (const words of [
    'jam the warm all have',
    'the a window summer have may some jam',
  ]) {
    const drawn = drawParts(`level lev: a level\n  box one: ${ words }`, {});
    if ('refused' in drawn) throw new Error(drawn.refused);
    expect(
      applyEdit(
        drawn.canvas,
        {
          does: 'dig',
          draw: `card b1: ${ words }`,
          id:   'dug',
          part: 's1',
        } as NewWork,
        {},
      ),
    ).toHaveProperty('canvas');
  }
});

it('gives a low wide board the room of its whole title', () => {
  const text = 'the page header with its nav and the long search';

  for (const high of [ 48, 72, 900 ])
    expect(
      drawParts(
        `board nav j/a.html: ${ text }`,
        {},
        new Map([[ 'j/a.html', [ 1440, high ]]]),
      ),
    ).toHaveProperty('canvas');
});
