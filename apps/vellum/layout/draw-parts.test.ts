import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';

import { isPlaced } from '../wire/index.ts';
import type { BlueprintPart } from '../wire/index.ts';
import { drawParts, rectsOf, routesOf, tidyParts } from './index.ts';
import { placeParts } from './place-parts.ts';
import type { Group, Pair, Part } from './place-parts.ts';
import { randomFrom } from './random.ts';

const samples = join(import.meta.dirname, 'samples');
const drawn = (text: string) => {
  const read = drawParts(text);
  if ('refused' in read) throw new Error(read.refused);

  return read;
};

/** the parts of one section, or of none, that stand on each other or nearer than the least gap */
const crowded = (
  blueprint: ReadonlyMap<string, BlueprintPart>,
  gap: number,
) => {
  const rects = [ ...rectsOf(blueprint) ];
  const inside = (id: string) => {
    const part = blueprint.get(id);

    return isPlaced(part) ? part.in : undefined;
  };

  return rects.flatMap(([ id, a ], index) =>
    rects
      .slice(index + 1)
      .filter(
        ([ other, b ]) =>
          inside(id) === inside(other) &&
          a.x < b.x + b.w + gap &&
          b.x < a.x + a.w + gap &&
          a.y < b.y + b.h + gap &&
          b.y < a.y + a.h + gap,
      )
      .map(([ other ]) => `${ id } ${ other }`),
  );
};

it.each(readdirSync(samples))(
  'lays out %s on the grid, twice the same',
  (name) => {
    const text = readFileSync(join(samples, name), 'utf8');
    const { blueprint } = drawn(text);
    expect([ ...drawn(text).blueprint ]).toEqual([ ...blueprint ]);
    const placed = [ ...blueprint.values() ].filter(isPlaced);
    expect(
      placed
        .flatMap(({ at, size }) => [ ...at, ...size ])
        .filter((one) => one % 4 !== 0),
    ).toEqual([]);
    expect(crowded(blueprint, 60)).toEqual([]);

    // what is typed beside the parts' own words stays short
    for (const line of text.split('\n'))
      expect(line.split(': ')[ 0 ]?.length).toBeLessThanOrEqual(40);
  },
);

it('goes on in the next row past 1,400, and turns round with one word', () => {
  const boxes = Array.from({ length: 9 }, (_, index) => `box n${ index }`);
  const across = rectsOf(drawn(boxes.join('\n')).blueprint);
  expect(new Set([ ...across.values() ].map(({ y }) => y)).size).toBe(2);
  expect(
    Math.max(...[ ...across.values() ].map(({ w, x }) => x + w)),
  ).toBeLessThanOrEqual(1400);

  const down = rectsOf(
    drawn([ 'down', ...boxes.slice(0, 5) ].join('\n')).blueprint,
  );
  expect(new Set([ ...down.values() ].map(({ x }) => x)).size).toBe(1);
});

it.each([
  [ 'boks a: b', 'line 1, «boks a: b»: no part' ],
  [ 'box a\nbox a', 'line 2, «box a»: line 1 has the name a already' ],
  [ 'box a\n  box b', 'line 2, «box b»: it stands as far in as no line above' ],
  [
    'section s\n    box a\n  box b',
    'line 3, «box b»: it stands as far in as no line above',
  ],
  [ 'box a\na -> b', 'line 2, «a -> b»: no part has the name b' ],
  [ 'box a\na -> a', 'line 2, «a -> a»: an arrow to its own part' ],
  [ 'box a\nbox b\na => b', 'line 3, «a => b»: no part and no arrow' ],
  [ 'box a down', 'line 1, «box a down»: only a section goes down' ],
  [ 'screen a: b', 'line 1, «screen a: b»: a screen says which one' ],
  [ 'box a x/y.dc.html', 'line 1, «box a x/y.dc.html»: a box shows no screen' ],
  [ `box a: ${ 'many words '.repeat(40) }`, 'line 1: the words of a take' ],
  [ 'box a green pink: b', '«pink» says nothing of a box' ],
  [ 'box a green red', '«red» says nothing of a box' ],
  [ 'screen a green: b', 'a screen says which one' ],
  [ 'screen a green design/x.dc.html: b', 'a screen says which one' ],
  [ 'box a\nbox b\na -> b large', '«large» is no colour: blue' ],
  [ 'constructor a: b', 'line 1, «constructor a: b»: no part' ],
  [ `text a: ${ 'x'.repeat(4001) }`, 'its words are 4001 letters' ],
  [ 'box a\ndown', 'line 2, «down»: no part' ],
  [ '\n', 'it holds no part' ],
])('names the first wrong line of %j', (text, why) => {
  expect(drawParts(text)).toEqual({
    refused: expect.stringContaining(why) as string,
  });
});

it('holds the words of a full card in small letters too', () => {
  const words =
    'same things is long of until read and gets follow is word the then the of types however more line to kept it them it every reaches and in full he agent some same things is long of until read and gets follow is word the then the of types however more line to kept it';
  expect(drawParts(`card a: ${ words }`)).toHaveProperty('blueprint');
  expect(drawParts(`card a small: ${ words }`)).toHaveProperty('blueprint');
});

it('takes a colour and letters behind a name, in any order', () => {
  const { blueprint } = drawn(
    [
      'section s down red small: the shop',
      '  pill green: a part that is called green',
      '  text t large yellow',
      'green -> t blue: go',
    ].join('\n'),
  );
  expect(blueprint.get('s1')).toMatchObject({
    colour:  'red',
    letters: 'small',
  });
  expect(blueprint.get('b1')).not.toHaveProperty('colour');
  expect(blueprint.get('t1')).toMatchObject({
    colour:  'yellow',
    letters: 'large',
  });
  expect(blueprint.get('a1')).toMatchObject({ colour: 'blue', text: 'go' });
});

it('gives the parts of a row one height, and an arrow room for its words', () => {
  const { blueprint } = drawn(
    'box a: the page\nbox b: the server\\nand its log\na -> b: when all of them are ticked',
  );
  const [ a, b ] = [ ...rectsOf(blueprint).values() ];
  expect(a?.h).toBe(b?.h);
  // straight, and not round the part it goes to
  expect(routesOf(blueprint).get('a1')?.corners).toHaveLength(2);
});

it('gives a design’s screen its page’s own shape, whatever stands beside it, and keeps it once the page is gone', () => {
  const shapes = new Map([
    [ 'app/wide', [ 1440, 900 ]],
    [ 'app/high', [ 900, 1200 ]],
    [ 'app/low', [ 1440, 420 ]],
  ] as const);
  const made = drawParts(
    'screen a app/wide: one\nscreen b app/high: two\nscreen d app/low: low\nbox c: three',
    {},
    shapes,
  );
  if ('refused' in made) throw new Error(made.refused);
  const sizes = (blueprint: ReadonlyMap<string, BlueprintPart>) =>
    [ ...blueprint.values() ].map((part) => ('size' in part ? part.size : []));
  const own = [
    [ 320, 240 ],
    [ 320, 468 ],
    [ 320, 136 ],
    [ 120, 52 ],
  ];
  expect(sizes(made.blueprint)).toEqual(own);
  const tidied = tidyParts(made.blueprint);
  expect('blueprint' in tidied && sizes(tidied.blueprint)).toEqual(own);
});

it('goes round what stands where a hand put it', () => {
  // the same numbers on every run
  const random = randomFrom(63);

  for (let run = 0; run < 400; run += 1) {
    let count = 0;
    const part = (depth: number): Part => {
      count += 1;
      const id = `n${ count }`;

      return depth < 2 && random(5) === 0
        ? { id, inner: group(depth + 1), size: [ 120, 0 ] }
        : { id, size: [ 120 + 4 * random(50), 52 + 20 * random(5) ] };
    };
    const group = (depth: number): Group => ({
      flow:   random(2) === 0 ? 'across' : 'down',
      // far enough from each other that the rest is what has to give way
      pinned: Array.from({ length: random(3) }, (_, index) => ({
        ...part(3),
        at: [ 40 + 4 * random(40), 60 + index * 400 + 4 * random(40) ] as Pair,
      })),
      rows: Array.from({ length: 1 + random(3) }, () =>
        Array.from({ length: 1 + random(6) }, () => part(depth)),
      ),
    });
    const all = group(0);
    const places = placeParts(all, [ 64, 64 ]);
    const blueprint = new Map<string, BlueprintPart>();
    const put = ({ pinned, rows }: Group, section?: string) => {
      for (const one of [ ...pinned, ...rows.flat() ]) {
        const place = places.get(one.id);
        if (!place) throw new Error(`${ one.id } has no place`);
        blueprint.set(one.id, {
          ...place,
          text: '',
          ...(section ? { in: section } : {}),
        });
        if (one.inner) put(one.inner, one.id);
      }

      for (const { at, id } of pinned) expect(places.get(id)?.at).toEqual(at);
    };
    put(all);
    expect([ run, crowded(blueprint, 0) ]).toEqual([ run, []]);
  }
});

it('makes the words over a drawing as wide as it is, and a tidy leaves them so', () => {
  const sizeOf = (text: string) => {
    const { blueprint } = drawn(text);
    expect(tidyParts(blueprint)).toEqual({ blueprint });
    const title = blueprint.get('t1');

    return isPlaced(title) ? title.size : [];
  };
  const title = 'text title: how a line on your screen is read aloud\n';
  const row = 'box a: one\nbox b: two\nbox c: three\n';
  const [ wide = 0, lines ] = sizeOf(`${ title }next\n${ row }`);
  expect([ wide > 240, wide <= 3 * 120 + 2 * 64, lines ]).toEqual([
    true,
    true,
    40,
  ]);
  // rows of one part each look like a column, and a high one goes on in a second
  const section = (name: string, rows: number) =>
    `section ${ name }: the server\n${ Array.from({ length: rows }, (_, at) =>
      [ 'a', 'b', 'c' ].map((one) => `  box ${ name }${ one }${ at }: one\n`).join(''),
    ).join('  next\n') }`;

  for (const under of [
    section('s', 1),
    `${ section('s', 1) }next\n${ section('u', 1) }`,
    [ 's', 'u', 'v' ].map((name) => section(name, 3)).join('next\n'),
  ])
    expect(sizeOf(`${ title }next\n${ under }`)[ 1 ]).toBe(40);

  expect(sizeOf(`down\n${ title }${ section('s', 1) }`)[ 1 ]).toBe(40);
  // over one narrow part, or beside another, they stay as they were
  expect(sizeOf(`${ title }next\nbox a: one`)[ 1 ]).toBe(60);
  expect(sizeOf(`${ title }box z: beside\nnext\n${ row }`)[ 1 ]).toBe(60);
  expect(
    sizeOf(
      `text title: ${ 'many words '.repeat(60) }\nnext\n${ row.repeat(1) }box d: four\nbox e: five\nbox f: six\n`,
    )[ 0 ],
  ).toBeLessThanOrEqual(720);
});
