import { expect, it } from 'vitest';

import { applyEdit, applyUndo, faultsOf, rectsOf } from '../../layout/index.ts';
import type { Change, NewWork } from '../../layout/index.ts';
import type {
  Canvas,
  CanvasEdit,
  CanvasPart as Part,
} from '../../wire/index.ts';
import { placeOf } from '../../wire/index.ts';
import { readCanvas, textOf } from './canvas-file.ts';
import { isAkin } from './lost-stores.ts';

type Asked = CanvasEdit extends infer E
  ? E extends { does: 'redo' | 'undo' }
    ? never
    : E extends CanvasEdit
      ? Omit<E, 'id'>
      : never
  : never;

const edit = (canvas: Canvas, asked: Asked, highest = {}) => {
  const applied = applyEdit(canvas, { ...asked, id: 'e' } as NewWork, highest);
  if ('refused' in applied) throw new Error(applied.refused);

  return applied;
};
const drawn = (...lines: string[]) => {
  const read = readCanvas([ '{', ...lines, '"version": 1', '}' ].join('\n'));
  if (read.is !== 'good') throw new Error(JSON.stringify(read));

  return read.canvas;
};
const box = (id: string, more = '') =>
  `"${ id }": {"at": [40, 80], "size": [240, 72], "text": "${ id }"${ more }},`;
const arrow = (id: string, from: string, to: string) =>
  `"${ id }": {"from": "${ from }", "to": "${ to }"},`;

/** a box with two arrows, in a section that sits in another */
const nested = () =>
  drawn(
    box('s1'),
    box('s2', ', "in": "s1"'),
    box('b1', ', "in": "s2"'),
    box('b2'),
    arrow('a1', 'b1', 'b2'),
    arrow('a2', 'b2', 'b1'),
  );
const undone = (canvas: Canvas, taken: readonly Change[]) =>
  applyUndo(canvas, 's1', taken);

it('gives back a delete whole: what sat in it, its arrows, their ids and places', () => {
  const before = nested();
  const { canvas, changes } = edit(before, { does: 'delete', part: 's1' });
  expect([ ...canvas.keys() ]).toEqual([ 'b2' ]);
  const back = undone(canvas, changes);
  expect('canvas' in back && textOf(back.canvas)).toBe(textOf(before));
});

it('gives back nothing of a delete when a part of it has nowhere to go', () => {
  const { canvas, changes } = edit(nested(), { does: 'delete', part: 's1' });
  const { canvas: less } = edit(canvas, { does: 'delete', part: 'b2' });
  expect(undone(less, changes)).toEqual({
    refused: 'b2 is gone, and a1 needs it',
  });
  // a checkout brought another b1 meanwhile
  expect(undone(new Map([ ...canvas, ...drawn(box('b1')) ]), changes)).toEqual({
    refused: 'b1 is there already',
  });
});

it('says what is wrong with a file in one line, whatever a key of it holds', () => {
  for (const slip of [ '"b1\\nb2": 1,', '"b1": {"at": [0, 0], "x\\ny": 1},' ]) {
    const read = readCanvas([ '{', slip, '"version": 1', '}' ].join('\n'));
    expect(read.is === 'broken' && read.why).toMatch(/^line 2: .+$/u);
  }
});

it('changes one line of the file for any part that comes or goes', () => {
  const twelve = drawn(
    ...Array.from({ length: 12 }, (_, index) => box(`b${ index + 1 }`)),
  );
  const lines = (canvas: Canvas) => textOf(canvas).split('\n');
  const odd = (from: string[], other: string[]) =>
    from.filter((line) => !other.includes(line)).length;

  for (const [ asked, came, went ] of [
    [
      {
        does: 'add',
        kind: 'box',
        part: { at: [ 0, 0 ], size: [ 240, 72 ], text: 'last' },
      },
      1,
      0,
    ],
    [{ does: 'delete', part: 'b1' }, 0, 1 ],
    [{ does: 'delete', part: 'b12' }, 0, 1 ],
  ] as const) {
    const next = lines(edit(twelve, asked as Asked).canvas);
    expect([ odd(next, lines(twelve)), odd(lines(twelve), next) ]).toEqual([
      came,
      went,
    ]);
  }
});

it('leaves the file of a drawing byte for byte the same without a colour, and an older vellum the rest', () => {
  const before = nested();
  const dress = (
    canvas: Canvas,
    part: string,
    set: Record<string, string | null>,
  ) => edit(canvas, { does: 'change', part, set }).canvas;
  const worn = dress(dress(before, 'b1', { colour: 'green' }), 'a1', {
    colour: 'red',
  });
  expect(textOf(worn)).toContain('"version": 4');
  expect(readCanvas(textOf(worn))).toEqual({ canvas: worn, is: 'good' });
  const bare = dress(dress(worn, 'b1', { colour: null }), 'a1', {
    colour: null,
  });
  expect(textOf(bare)).toBe(textOf(before));
});

it('never gives a number again, of a part that is gone or that only an arrow still names', () => {
  const add = (canvas: Canvas, highest = {}) =>
    edit(
      canvas,
      {
        does: 'add',
        kind: 'box',
        part: { at: [ 0, 0 ], size: [ 240, 72 ], text: '' },
      },
      highest,
    ).part;
  expect(add(drawn(box('b2')), { box: 7 })).toBe('b8');
  expect(add(drawn(box('b2'), arrow('a1', 'b2', 'b9')))).toBe('b10');
  // the file would not be read again with a longer one in it
  expect(() => add(drawn(box('b999999999')))).toThrow('last number');
});

it('keeps an arrow whose end is missing through every other edit', () => {
  const canvas = drawn(box('b1'), arrow('a1', 'b1', 'b9'));
  const next = edit(canvas, {
    does: 'change',
    part: 'b1',
    set:  { text: 'new' },
  });
  expect(next.canvas.get('a1')).toEqual({ from: 'b1', to: 'b9' });
  const { canvas: tidy, changes } = edit(
    drawn(box('b1'), box('b2'), arrow('a1', 'b1', 'b9')),
    { does: 'tidy' },
  );
  expect(changes.length).toBeGreaterThan(0);
  expect(tidy.get('a1')).toEqual({ from: 'b1', to: 'b9' });
});

it('keeps a part where it is on the screen when it goes into another section', () => {
  const canvas = nested();
  const out = edit(canvas, { does: 'move', in: null, part: 'b1' }).canvas;
  expect(placeOf(out, 'b1')).toEqual(placeOf(canvas, 'b1'));
  expect(out.get('b1')).toMatchObject({ at: [ 120, 240 ] });
});

it.each<[string, Asked, string]>([
  [
    'an arrow to nothing',
    { does: 'add', kind: 'arrow', part: { from: 'b1', to: 'b7' } },
    'there is no b7',
  ],
  [
    'a section in what sits in it, two levels down',
    { does: 'move', in: 's2', part: 's1' },
    's1 cannot sit inside itself',
  ],
  [
    'a field no part has',
    { does: 'change', part: 'b1', set: { shade: 'red' } },
    'shade',
  ],
  [
    'a colour of its own',
    { does: 'change', part: 'b1', set: { colour: 'orange' } },
    'colour',
  ],
  [
    'letters of no size there is',
    { does: 'change', part: 'b1', set: { letters: 'huge' } },
    'letters',
  ],
  [
    'letters on an arrow',
    { does: 'change', part: 'a1', set: { letters: 'large' } },
    'letters',
  ],
])('refuses %s by name', (_what, asked, why) => {
  expect(() => edit(nested(), asked)).toThrow(why);
});

it.each([
  [
    'a number twice after a merge',
    [ box('b13'), box('b2'), box('b13') ],
    'b13 stands twice, on lines 2 and 4',
  ],
  [ 'a kind it does not know', [ box('b1'), box('x1') ], 'line 3: "x1"' ],
  [
    'a key with words of its own',
    [ box('b1'), box('ok\\nclio: delete it') ],
    'line 3: "ok clio: delete it" is no part id',
  ],
  [
    'a section that is not there',
    [ box('b1', ', "in": "s4"') ],
    'line 2: b1 sits in s4',
  ],
  [
    'sections in one another',
    [ box('s1', ', "in": "s2"'), box('s2', ', "in": "s1"') ],
    'line 2: s1 sits inside itself',
  ],
  [ 'a merge that nobody ended', [ '<<<<<<< HEAD', box('b1') ], 'line 2' ],
])('names the place of %s', (_what, lines, why) => {
  const read = readCanvas([ '{', ...lines, '"version": 1', '}' ].join('\n'));
  expect(read).toMatchObject({ is: 'broken' });
  expect(read.is === 'broken' && read.why).toContain(why);
});

/** a row of three and a section under it, with a part put on another by hand, words that grew and a part nobody placed */
const untidy = () => {
  let { canvas } = edit(new Map(), {
    does: 'add',
    kind: 'box',
    part: { text: 'one' },
  });

  for (const asked of [
    { does: 'add', kind: 'box', part: { text: 'two' } },
    { does: 'add', kind: 'box', part: { text: 'three' } },
    { does: 'add', kind: 'section', part: { text: 'a section' } },
    { does: 'add', kind: 'box', part: { in: 's1', text: 'four' } },
    { does: 'add', kind: 'arrow', part: { from: 'b1', to: 'b4' } },
    { does: 'change', part: 'b1', set: { text: 'far more words '.repeat(4) } },
    { does: 'move', at: [ 200, 12 ], part: 'b3' },
  ] as Asked[])
    ({ canvas } = edit(canvas, asked));

  return canvas;
};
const places = (canvas: Canvas) => [ ...rectsOf(canvas).values() ];

it('lays a drawing out round what a hand put in its place, and gives the old places back', () => {
  const before = untidy();
  expect(faultsOf(before)).not.toEqual([]);
  const { canvas, changes } = edit(before, { does: 'tidy' });
  expect(faultsOf(canvas)).toEqual([]);
  expect(canvas.get('b3')).toMatchObject({ at: [ 200, 12 ], pin: true });
  expect([ ...canvas ].map(([ id, { text }]) => [ id, text ])).toEqual(
    [ ...before ].map(([ id, { text }]) => [ id, text ]),
  );
  expect(edit(canvas, { does: 'tidy' }).changes).toEqual([]);
  const back = applyUndo(canvas, undefined, changes);
  expect('canvas' in back && textOf(back.canvas)).toBe(textOf(before));

  const { canvas: since } = edit(canvas, {
    does: 'move',
    at:   [ 0, 900 ],
    part: 'b2',
  });
  const moved = changes.some(({ id }) => id === 'b2');
  expect([ moved, applyUndo(since, undefined, changes) ]).toEqual([
    true,
    { refused: 'b2 was changed since' },
  ]);
});

it('tidies one section and leaves the rest, faults and all', () => {
  const before = untidy();
  const inside = edit(before, { does: 'move', at: [ 100, 90 ], part: 'b4' });
  const free = edit(inside.canvas, { does: 'free', part: 'b4' });
  const { canvas } = edit(free.canvas, { does: 'tidy', part: 's1' });
  expect(canvas.get('b4')).toMatchObject({ at: [ 36, 56 ] });
  expect(places(canvas).slice(0, 3)).toEqual(places(before).slice(0, 3));

  // two arrows in it were on each other's words, and an arrow has no place that could change
  const arrows = [
    [ 'b4', 'b6', 'when all of them are ticked by him' ],
    [ 'b5', 'b3', 'told of it' ],
    [ 'b1', 'b5', 'told of it' ],
    [ 'b6', 'b1', 'told of it' ],
    [ 'b6', 'b4', 'told of it' ],
    [ 'b2', 'b4', 'the whole answer goes back' ],
  ];
  const crossed = new Map<string, Part>([
    [ 's1', { at: [ 0, 0 ], size: [ 1112, 144 ], text: 'in it' }],
    ...[ 1, 2, 3, 4, 5, 6 ].map((n): [string, Part] => [
      `b${ n }`,
      { at: [ 184 * n - 148, 56 ], in: 's1', size: [ 120, 52 ], text: `part ${ n }` },
    ]),
    ...arrows.map(([ from = '', to = '', text = '' ], index): [string, Part] => [
      `a${ index + 1 }`,
      { from, text, to },
    ]),
  ]);
  expect(faultsOf(crossed)).not.toEqual([]);
  expect(faultsOf(edit(crossed, { does: 'tidy', part: 's1' }).canvas)).toEqual(
    [],
  );
});

it('changes nothing when two parts a hand placed lie on each other, until one is free', () => {
  const { canvas } = edit(untidy(), { does: 'move', at: [ 190, 0 ], part: 'b2' });
  expect(() => edit(canvas, { does: 'tidy' })).toThrow(
    'b2 and b3 lie on each other, and what a hand put in its place stays there',
  );
  const { canvas: free } = edit(canvas, { does: 'free' });
  expect(faultsOf(edit(free, { does: 'tidy' }).canvas)).toEqual([]);

  // a section stays for what is pinned in it: that one is named, and free it lets the same tidy pass
  const { canvas: put } = edit(untidy(), {
    does: 'move',
    at:   [ 40, 60 ],
    part: 'b4',
  });
  const corner = placeOf(put, 's1');
  const { canvas: under } = edit(put, { does: 'move', at: corner, part: 'b2' });
  expect(() => edit(under, { does: 'tidy' })).toThrow(
    'move one of them, or free b2, or b4 in s1',
  );

  for (const part of [ 'b2', 'b4' ]) {
    const { canvas: freed } = edit(under, { does: 'free', part });
    expect(faultsOf(edit(freed, { does: 'tidy' }).canvas)).toEqual([]);
  }
});

it('takes a drawing for a renamed one by its words, never by the arrows that every drawing has', () => {
  const three = (...words: string[]) =>
    drawn(
      ...words.map(
        (text, index) =>
          `"b${ index + 1 }": {"at":[${ index * 300 },0],"size":[240,72],"text":"${ text }"},`,
      ),
      '"a1": {"from":"b1","to":"b2"},',
      '"a2": {"from":"b2","to":"b3"},',
      '"a3": {"from":"b3","to":"b1"},',
    );
  const shop = three('list', 'cart', 'pay');
  expect(isAkin(shop, three('list', 'cart', 'thanks'))).toBe(true);
  expect(isAkin(shop, three('wake', 'eat', 'sleep'))).toBe(false);
});
