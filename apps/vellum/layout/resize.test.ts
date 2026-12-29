import { describe, expect, it } from 'vitest';

import { kindOf, placeOf, SIDES } from '../wire/index.ts';
import type { Blueprint, BlueprintPart, Placed, Side } from '../wire/index.ts';
import { applyEdit, applyUndo } from './edit.ts';
import { isCutAt } from './part-size.ts';
import { resizeTo } from './resize.ts';
import { tidyParts } from './tidy.ts';

const LONG = 'the user opens shop page and pays';
const WORDS = 'some words that go on over a line or two';
const DRAWN: Blueprint = new Map<string, BlueprintPart>([
  [ 'b1', { at: [ 400, 400 ], size: [ 200, 100 ], text: WORDS }],
  [ 'c1', { at: [ 800, 400 ], size: [ 260, 160 ], text: WORDS }],
  [ 't1', { at: [ 1200, 400 ], size: [ 200, 60 ], text: WORDS }],
  [
    'd1',
    { at: [ 400, 800 ], screen: 'own/a.html', size: [ 320, 240 ], text: 'a page' },
  ],
  [ 's1', { at: [ 1000, 800 ], size: [ 400, 300 ], text: 'the shop' }],
  [ 'b2', { at: [ 60, 80 ], in: 's1', size: [ 120, 52 ], text: 'a list' }],
  [ 's2', { at: [ 200, 160 ], in: 's1', size: [ 160, 100 ], text: 'in' }],
  [ 'b3', { at: [ 16, 60 ], in: 's2', size: [ 40, 40 ], text: '' }],
  [ 'b4', { at: [ 1600, 600 ], size: [ 120, 52 ], text: 'one' }],
  [ 's3', { at: [ 1600, 400 ], size: [ 200, 100 ], text: 'a long title' }],
  [ 'a1', { from: 'b1', to: 'b2' }],
]);
const PAGES = new Map([[ 'own/a.html', [ 1440, 900 ] as const ]]);
const placed = (blueprint: Blueprint, id: string) =>
  blueprint.get(id) as Placed;
const resize = (
  id: string,
  side: Side,
  size: [number, number],
  blueprint = DRAWN,
) => {
  const made = applyEdit(
    blueprint,
    { by: 'dima', does: 'resize', id: 'x', part: id, side, size },
    {},
    PAGES,
  );
  if ('refused' in made) throw new Error(made.refused);

  return made;
};
/** by so much out of the part, on the sides he holds */
const byMore = (id: string, side: Side, more: number) => {
  const [ w, h ] = placed(DRAWN, id).size;

  return resize(id, side, [
    /[ew]/u.test(side) ? w + more : w,
    /[ns]/u.test(side) ? h + more : h,
  ]);
};
const edges = (blueprint: Blueprint, id: string) => {
  const [ x, y ] = placeOf(blueprint, id);
  const [ w, h ] = placed(blueprint, id).size;

  return { e: x + w, n: y, s: y + h, w: x };
};

describe.each([ 'b1', 'c1', 't1', 'd1', 's1' ])('%s', (id) => {
  it.each(SIDES)(
    'is resized by %s: that side goes, the other ones stay',
    (side) => {
      for (const more of [ 80, -40, -4000 ]) {
        const { blueprint, changes } = byMore(id, side, more);
        const [ was, is ] = [ edges(DRAWN, id), edges(blueprint, id) ];
        const part = placed(blueprint, id);
        const isShaped = id === 'd1' || (id === 't1' && /[ew]/u.test(side));

        for (const one of [ 'e', 'n', 's', 'w' ] as const) {
          if (side.includes(one)) continue;
          // the shape of a page, or the lines of a text, move the other axis at its far end
          if (isShaped && (one === 'e' || one === 's')) continue;
          expect(is[ one ]).toBe(was[ one ]);
        }
        expect(part.pin).toBe(true);
        expect(part.size.every((length) => length >= 40)).toBe(true);
        expect(isCutAt(kindOf(id), part, part.size)).toBe(false);
        if (more === 80 && !isShaped)
          expect(part.size).toEqual([
            placed(DRAWN, id).size[ 0 ] + (/[ew]/u.test(side) ? 80 : 0),
            placed(DRAWN, id).size[ 1 ] + (/[ns]/u.test(side) ? 80 : 0),
          ]);

        // all else is where it was, and what stands in it too
        for (const other of DRAWN.keys())
          if (other !== id && other !== 'a1')
            expect(placeOf(blueprint, other)).toEqual(placeOf(DRAWN, other));
        const back = applyUndo(blueprint, id, changes);
        expect('blueprint' in back && back.blueprint).toEqual(DRAWN);
      }
    },
  );

  it('keeps its size in a tidy', () => {
    const { blueprint } = byMore(id, 'se', 60);
    const tidy = tidyParts(blueprint, undefined, PAGES);
    if ('refused' in tidy) throw new Error(tidy.refused);
    expect(placed(tidy.blueprint, id)).toEqual(placed(blueprint, id));
  });
});

it('makes a text as high as its lines', () => {
  const high = (w: number) =>
    placed(resize('t1', 'e', [ w, 60 ]).blueprint, 't1').size;
  expect(high(600)).toEqual([ 600, 40 ]);
  expect(high(120)).toEqual([ 120, 80 ]);
});

it.each([ 'b1', 'c1', 't1', 's1', 's3', 's8', 's9' ])(
  'grows %s for large letters as far as its words need, and moves nothing else',
  (id) => {
    const blueprint = new Map(DRAWN)
      .set('s9', {
        at:    [ 2000, 400 ],
        level: true,
        size:  [ 240, 72 ],
        text:  'all that the shop has and does',
      })
      // as wide as its title, as a layout makes it
      .set('s8', {
        at:   [ 2400, 400 ],
        size: [ 224, 100 ],
        text: 'all that the shop has and does',
      });
    const to = (from: Blueprint, letters: string | null) => {
      const made = applyEdit(
        from,
        { does: 'change', id: 'x', part: id, set: { letters } },
        {},
      );
      if ('refused' in made) throw new Error(made.refused);
      expect(made.changes.map((one) => one.id)).toEqual([ id ]);
      const part = placed(made.blueprint, id);
      expect(isCutAt(kindOf(id), part, part.size)).toBe(false);

      return made;
    };
    const large = to(blueprint, 'large');
    expect(placed(large.blueprint, id).at).toEqual(placed(blueprint, id).at);
    const back = applyUndo(large.blueprint, id, large.changes);
    expect('blueprint' in back && back.blueprint).toEqual(blueprint);
    to(to(large.blueprint, null).blueprint, 'small');
  },
);

it('says what it stops at', () => {
  const stopOf = (id: string, side: Side, size: [number, number]) =>
    resizeTo(DRAWN, id, { side, size }, PAGES)?.stop;
  expect(stopOf('b1', 'e', [ 60, 100 ])).toBe('words');
  expect(stopOf('b1', 'e', [ 240, 100 ])).toBeUndefined();
  expect(stopOf('t1', 's', [ 200, 20 ])).toBe('words');
  expect(stopOf('d1', 'se', [ 20, 20 ])).toBe('words');
  expect(stopOf('d1', 'n', [ 320, 20 ])).toBe('words');
  expect(stopOf('d1', 'e', [ 280, 240 ])).toBeUndefined();
  // its page takes whole steps
  expect(stopOf('d1', 'n', [ 320, 203 ])).toBeUndefined();
  expect(stopOf('s3', 'e', [ 20, 100 ])).toBe('title');
  // one line needs no more than the least there is
  expect(stopOf('b4', 's', [ 120, 10 ])).toBe('words');
  expect(stopOf('s1', 'e', [ 200, 300 ])).toBe('inside');
  expect(stopOf('s1', 'nw', [ 390, 290 ])).toBeUndefined();
  expect(stopOf('s2', 's', [ 160, 20 ])).toBe('inside');
});

it('holds a section to what stands in it, with room round it', () => {
  const by = (side: Side) =>
    placed(resize('s1', side, [ 40, 40 ]).blueprint, 's1').size;
  // s2 reaches to 360, 260; b2 begins at 60, 80
  expect(by('se')).toEqual([ 396, 296 ]);
  expect(by('nw')).toEqual([ 400 - (60 - 36), 300 - (80 - 56) ]);
});

it('keeps the shape of a page, and of anything with ⇧', () => {
  const page = placed(resize('d1', 'e', [ 480, 0 + 240 ]).blueprint, 'd1');
  expect(page.size).toEqual([ 480, 300 + 40 ]);
  const box = resizeTo(DRAWN, 'b1', {
    isEven: true,
    side:   'se',
    size:   [ 300, 104 ],
  });
  expect(box).toMatchObject({ at: [ 400, 400 ], size: [ 300, 152 ] });
  const small = resizeTo(DRAWN, 'b1', {
    isEven: true,
    side:   'nw',
    size:   [ 40, 40 ],
  });
  if (!small) throw new Error('no b1');
  expect(small.stop).toBe('words');
  expect(small.size[ 0 ] / small.size[ 1 ]).toBeCloseTo(2, 0);
  expect(small.at).toEqual([ 600 - small.size[ 0 ], 500 - small.size[ 1 ] ]);

  // the size he saw is the one he gets
  for (const side of SIDES)
    for (let by = 0; by < 200; by += 4) {
      const wish = {
        isEven: true,
        side,
        size:   [ 200 + by, 100 + by ] as [number, number],
      };
      const seen = resizeTo(DRAWN, 'c1', wish);
      if (!seen) throw new Error('no c1');
      expect(resizeTo(DRAWN, 'c1', { ...wish, size: seen.size })?.size).toEqual(
        seen.size,
      );
    }
  // and as an edit, by one side
  const even = applyEdit(
    DRAWN,
    {
      by:     'dima',
      does:   'resize',
      id:     'x',
      isEven: true,
      part:   'b1',
      side:   'e',
      size:   [ 400, 100 ],
    },
    {},
  );
  if ('refused' in even) throw new Error(even.refused);
  expect(placed(even.blueprint, 'b1').size).toEqual([ 400, 200 ]);
});

it('takes back his size alone, and leaves what an agent did in the section where it is', () => {
  const sized = resize('s1', 'nw', [ 600, 500 ]);
  let { blueprint } = sized;
  const agents = [
    { at: [ 20, 60 ], does: 'move', id: 'y', part: 'b2' },
    {
      does: 'add',
      id:   'z',
      kind: 'box',
      part: { at: [ 440, 60 ], in: 's1', size: [ 120, 52 ], text: 'new' },
    },
  ] as const;

  for (const edit of agents) {
    const made = applyEdit(blueprint, structuredClone(edit) as never, {});
    if ('refused' in made) throw new Error(made.refused);
    ({ blueprint } = made);
  }
  const back = applyUndo(
    blueprint,
    's1',
    sized.changes,
    new Map([
      [ 'b2', undefined ],
      [ 'b4', undefined ],
    ]),
  );
  if ('refused' in back) throw new Error(back.refused);

  for (const id of [ 'b2', 'b3', 'b4', 's2' ])
    expect(placeOf(back.blueprint, id)).toEqual(placeOf(blueprint, id));
  // it reaches as far as what came into it since, and is its old self at the other sides
  const [ was, is ] = [ edges(DRAWN, 's1'), edges(back.blueprint, 's1') ];
  expect([ is.e, is.s ]).toEqual([ was.e, was.s ]);
  expect(placed(back.blueprint, 'b2').at).toEqual([ 36, 56 ]);
  expect(placed(back.blueprint, 's1').pin).toBeUndefined();
  const again = applyUndo(back.blueprint, 's1', back.changes);
  expect('blueprint' in again && again.blueprint).toEqual(blueprint);
});

// found by the review of bytes#290: a narrower one of these can need more height, and the search passed over that
it.each([
  [
    'd1',
    's',
    { at: [ 0, 0 ], screen: 'own/a.html', size: [ 320, 240 ], text: LONG },
  ],
  [
    'd1',
    'n',
    { at: [ 0, 0 ], screen: 'own/a.html', size: [ 320, 240 ], text: LONG },
  ],
  [
    'd1',
    'e',
    { at: [ 0, 0 ], screen: 'own/a.html', size: [ 320, 240 ], text: LONG },
  ],
  [
    'd1',
    'se',
    { at: [ 0, 0 ], screen: 'own/a.html', size: [ 320, 240 ], text: LONG },
  ],
  [
    'd1',
    's',
    { at: [ 0, 0 ], screen: 'own/a.html', size: [ 240, 212 ], text: LONG },
  ],
  [
    'd1',
    'n',
    { at: [ 0, 0 ], screen: 'own/a.html', size: [ 160, 160 ], text: LONG },
  ],
  [ 'c1', 'e', { at: [ 0, 0 ], size: [ 164, 72 ], text: `${ LONG } for` }],
  [ 'c1', 'w', { at: [ 0, 0 ], size: [ 212, 100 ], text: `${ LONG } for` }],
] as [string, Side, Placed][])(
  '%s pulled in by %s gets no larger with any step, and lands as he saw it',
  (id, side, part) => {
    const blueprint = new Map([[ id, part as BlueprintPart ]]);
    let [ wide, high ] = part.size;

    for (let by = 0; by <= 240; by += 4) {
      const size: [number, number] = [
        part.size[ 0 ] - (/[ew]/u.test(side) ? by : 0),
        part.size[ 1 ] - (/[ns]/u.test(side) ? by : 0),
      ];
      const seen = resizeTo(blueprint, id, { side, size }, PAGES);
      if (!seen) throw new Error(`no ${ id }`);
      expect(
        placed(resize(id, side, seen.size, blueprint).blueprint, id).size,
      ).toEqual(seen.size);
      expect(seen.size[ 0 ]).toBeLessThanOrEqual(wide);
      // with a line more of its title a narrower page can be higher
      if (id === 'c1' || !side.includes('e'))
        expect(seen.size[ 1 ]).toBeLessThanOrEqual(high);
      [ wide, high ] = seen.size;
    }
  },
);
it('gives no level another size', () => {
  const level = new Map(DRAWN).set('s1', {
    ...placed(DRAWN, 's1'),
    level: true,
  } as BlueprintPart);
  expect(() => resize('s1', 'e', [ 600, 300 ], level)).toThrow('is a level');
});
