import { expect, it } from 'vitest';

import { applyEdit, applyUndo, faultsOf, rectsOf } from '../../layout/index.ts';
import type { Change, NewWork } from '../../layout/index.ts';
import type {
  Blueprint,
  BlueprintEdit,
  BlueprintPart as Part,
} from '../../wire/index.ts';
import { placeOf } from '../../wire/index.ts';
import { readBlueprint, textOf } from './blueprint-file.ts';

type Asked = BlueprintEdit extends infer E
  ? E extends { does: 'redo' | 'undo' }
    ? never
    : E extends BlueprintEdit
      ? Omit<E, 'id'>
      : never
  : never;

const edit = (blueprint: Blueprint, asked: Asked, highest = {}) => {
  const applied = applyEdit(
    blueprint,
    { ...asked, id: 'e' } as NewWork,
    highest,
  );
  if ('refused' in applied) throw new Error(applied.refused);

  return applied;
};
const drawn = (...lines: string[]) => {
  const read = readBlueprint([ '{', ...lines, '"version": 1', '}' ].join('\n'));
  if (read.is !== 'good') throw new Error(JSON.stringify(read));

  return read.blueprint;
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
const undone = (blueprint: Blueprint, taken: readonly Change[]) =>
  applyUndo(blueprint, 's1', taken);

it('gives back a delete whole: what sat in it, its arrows, their ids and places', () => {
  const before = nested();
  const { blueprint, changes } = edit(before, { does: 'delete', part: 's1' });
  expect([ ...blueprint.keys() ]).toEqual([ 'b2' ]);
  const back = undone(blueprint, changes);
  expect('blueprint' in back && textOf(back.blueprint)).toBe(textOf(before));
});

it('gives back nothing of a delete when a part of it has nowhere to go', () => {
  const { blueprint, changes } = edit(nested(), { does: 'delete', part: 's1' });
  const { blueprint: less } = edit(blueprint, { does: 'delete', part: 'b2' });
  expect(undone(less, changes)).toEqual({
    refused: 'b2 is gone, and a1 needs it',
  });
  // a checkout brought another b1 meanwhile
  expect(undone(new Map([ ...blueprint, ...drawn(box('b1')) ]), changes)).toEqual(
    {
      refused: 'b1 is there already',
    },
  );
});

it('says what is wrong with a file in one line, whatever a key of it holds', () => {
  for (const slip of [ '"b1\\nb2": 1,', '"b1": {"at": [0, 0], "x\\ny": 1},' ]) {
    const read = readBlueprint([ '{', slip, '"version": 1', '}' ].join('\n'));
    expect(read.is === 'broken' && read.why).toMatch(/^line 2: .+$/u);
  }
});

// a branch can bring any file, and all drawings are read for each list
it.each([
  [
    'many keys, one of them twice',
    `{\n${ Array.from({ length: 40_000 }, (_, index) => `"${ index.toString(36) }":1,`).join('\n') }\n"7":1,\n"version": 1\n}`,
    '"7" stands twice, on lines 9 and 40002',
  ],
  [
    'many lists that never end',
    `{\n${ '"fields":[a'.repeat(30_000) } canvas`,
    'line 2 is no json',
  ],
  [
    'a string of escaped quotes that never ends',
    `{\n"canvas": "${ '\\"'.repeat(165_000) }`,
    'line 2 is no json',
  ],
  [
    'a key of spaces',
    `{\n"${ ' '.repeat(330_000) }x": 1,\n"version": 1\n}`,
    'line 2: "x" is no part id, like b4',
  ],
])('names a broken file of 330 kB at once: %s', (_what, text, why) => {
  const from = performance.now();
  const read = readBlueprint(text);
  const took = performance.now() - from;
  expect(read).toEqual({ is: 'broken', why });
  expect(took).toBeLessThan(400);
});

// a pattern runs out of stack on these, and one such file took the whole list of blueprints away
it.each([
  [ 'letters', 'a'.repeat(9_000_000) ],
  [ 'letters and an old name', `canvas${ 'a'.repeat(9_000_000) }` ],
  [ 'escapes and an old name', `canvas${ '\\"'.repeat(4_500_000) }` ],
])('names a file with one text of 9 MB, of %s', (_what, text) => {
  const read = readBlueprint(
    `{\n"b1": ${ BOX.replace('""', `"${ text }"`) },\n"version": 1\n}`,
  );
  expect(read.is === 'broken' && read.why).toMatch(
    /^line 2: b1 text: Too big/u,
  );
});
const BOX = '{"at": [0, 0], "size": [100, 60], "text": ""}';

it.each([
  [ 'cut after a whole part', '{\n"b1": {"at": [0, 0]},\n', 'line 2 is no json' ],
  [ 'a sign behind its end', '{\n"version": 1\n}\n}', 'line 4 is no json' ],
])('has no words of the engine for a file %s', (_what, text, why) => {
  expect(readBlueprint(text)).toEqual({ is: 'broken', why });
});

it('changes one line of the file for any part that comes or goes', () => {
  const twelve = drawn(
    ...Array.from({ length: 12 }, (_, index) => box(`b${ index + 1 }`)),
  );
  const lines = (blueprint: Blueprint) => textOf(blueprint).split('\n');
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
    const next = lines(edit(twelve, asked as Asked).blueprint);
    expect([ odd(next, lines(twelve)), odd(lines(twelve), next) ]).toEqual([
      came,
      went,
    ]);
  }
});

it('leaves the file of a drawing byte for byte the same without a colour, and an older vellum the rest', () => {
  const before = nested();
  const dress = (
    blueprint: Blueprint,
    part: string,
    set: Record<string, string | null>,
  ) => edit(blueprint, { does: 'change', part, set }).blueprint;
  const worn = dress(dress(before, 'b1', { colour: 'green' }), 'a1', {
    colour: 'red',
  });
  expect(textOf(worn)).toContain('"version": 4');
  expect(readBlueprint(textOf(worn))).toEqual({ blueprint: worn, is: 'good' });
  const bare = dress(dress(worn, 'b1', { colour: null }), 'a1', {
    colour: null,
  });
  expect(textOf(bare)).toBe(textOf(before));
});

it('never gives a number again, of a part that is gone or that only an arrow still names', () => {
  const add = (blueprint: Blueprint, highest = {}) =>
    edit(
      blueprint,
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
  const blueprint = drawn(box('b1'), arrow('a1', 'b1', 'b9'));
  const next = edit(blueprint, {
    does: 'change',
    part: 'b1',
    set:  { text: 'new' },
  });
  expect(next.blueprint.get('a1')).toEqual({ from: 'b1', to: 'b9' });
  const { blueprint: tidy, changes } = edit(
    drawn(box('b1'), box('b2'), arrow('a1', 'b1', 'b9')),
    { does: 'tidy' },
  );
  expect(changes.length).toBeGreaterThan(0);
  expect(tidy.get('a1')).toEqual({ from: 'b1', to: 'b9' });
});

it('keeps a part where it is in the window when it goes into another section', () => {
  const blueprint = nested();
  const out = edit(blueprint, { does: 'move', in: null, part: 'b1' }).blueprint;
  expect(placeOf(out, 'b1')).toEqual(placeOf(blueprint, 'b1'));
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
  const read = readBlueprint([ '{', ...lines, '"version": 1', '}' ].join('\n'));
  expect(read).toMatchObject({ is: 'broken' });
  expect(read.is === 'broken' && read.why).toContain(why);
});

/** a row of three and a section under it, with a part put on another by hand, words that grew and a part nobody placed */
const untidy = () => {
  let { blueprint } = edit(new Map(), {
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
    ({ blueprint } = edit(blueprint, asked));

  return blueprint;
};
const places = (blueprint: Blueprint) => [ ...rectsOf(blueprint).values() ];

it('lays a drawing out round what a hand put in its place, and gives the old places back', () => {
  const before = untidy();
  expect(faultsOf(before)).not.toEqual([]);
  const { blueprint, changes } = edit(before, { does: 'tidy' });
  expect(faultsOf(blueprint)).toEqual([]);
  expect(blueprint.get('b3')).toMatchObject({ at: [ 200, 12 ], pin: true });
  expect([ ...blueprint ].map(([ id, { text }]) => [ id, text ])).toEqual(
    [ ...before ].map(([ id, { text }]) => [ id, text ]),
  );
  expect(edit(blueprint, { does: 'tidy' }).changes).toEqual([]);
  const back = applyUndo(blueprint, undefined, changes);
  expect('blueprint' in back && textOf(back.blueprint)).toBe(textOf(before));

  const { blueprint: since } = edit(blueprint, {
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
  const free = edit(inside.blueprint, { does: 'free', part: 'b4' });
  const { blueprint } = edit(free.blueprint, { does: 'tidy', part: 's1' });
  expect(blueprint.get('b4')).toMatchObject({ at: [ 36, 56 ] });
  expect(places(blueprint).slice(0, 3)).toEqual(places(before).slice(0, 3));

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
  expect(
    faultsOf(edit(crossed, { does: 'tidy', part: 's1' }).blueprint),
  ).toEqual([]);
});

it('changes nothing when two parts a hand placed lie on each other, until one is free', () => {
  const { blueprint } = edit(untidy(), {
    does: 'move',
    at:   [ 190, 0 ],
    part: 'b2',
  });
  expect(() => edit(blueprint, { does: 'tidy' })).toThrow(
    'b2 and b3 lie on each other, and what a hand put in its place stays there',
  );
  const { blueprint: free } = edit(blueprint, { does: 'free' });
  expect(faultsOf(edit(free, { does: 'tidy' }).blueprint)).toEqual([]);

  // a section stays for what is pinned in it: that one is named, and free it lets the same tidy pass
  const { blueprint: put } = edit(untidy(), {
    does: 'move',
    at:   [ 40, 60 ],
    part: 'b4',
  });
  const corner = placeOf(put, 's1');
  const { blueprint: under } = edit(put, {
    does: 'move',
    at:   corner,
    part: 'b2',
  });
  expect(() => edit(under, { does: 'tidy' })).toThrow(
    'move one of them, or free b2, or b4 in s1',
  );

  for (const part of [ 'b2', 'b4' ]) {
    const { blueprint: freed } = edit(under, { does: 'free', part });
    expect(faultsOf(edit(freed, { does: 'tidy' }).blueprint)).toEqual([]);
  }
});
