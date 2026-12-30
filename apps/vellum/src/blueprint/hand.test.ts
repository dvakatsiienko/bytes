import { describe, expect, it } from 'vitest';

import { applyEdit, holdWithout, ownMark } from '../../layout/index.ts';
import type { NewWork, Route } from '../../layout/index.ts';
import { SIDES } from '../../wire/index.ts';
import type { BlueprintPart, Side } from '../../wire/index.ts';
import { copiedNow, copiesAt, placesAt } from '@/blueprint/copies.ts';
import { drawnHeld, heldIn, withMoved } from '@/blueprint/hand.ts';
import type { Hand } from '@/blueprint/hand.ts';
import type { Point } from '@/blueprint/place.ts';
import { drawnWith } from '@/blueprint/view.ts';
import type { Rect } from '@/geometry';

const box = (at: [number, number], more = {}): BlueprintPart => ({
  at,
  size: [ 240, 100 ],
  text: 'some words',
  ...more,
});
const level = { level: true, size: [ 240, 72 ] };
/** its two levels open, the top view is drawn larger, and one of them stands in a plain section */
const FILE = new Map<string, BlueprintPart>(
  Object.entries({
    b1: box([ 0, 0 ]),
    b2: box([ 20, 60 ], { in: 's3' }),
    b3: box([ 1400, 900 ], { in: 's3' }),
    b4: box([ 40, 700 ], { in: 's2' }),
    b5: box([ 20, 60 ], { in: 's4' }),
    b6: box([ 700, 60 ], { in: 's4' }),
    b7: box([ 40, 80 ], { in: 's5' }),
    b8: box([ 100, 700 ]),
    s2: box([ 0, 1200 ], { size: [ 900, 900 ], text: 'one with a level' }),
    s3: box([ 1200, 0 ], level),
    s4: box([ 400, 100 ], { ...level, in: 's2' }),
    s5: box([ 0, 2600 ], {
      size: [ 320, 240 ],
      text: 'a title that takes all of its width',
    }),
  }),
);
const OPEN = new Set([ 's3', 's4' ]);

describe.each([ 'b1', 'b4', 'b8', 's2', 's5' ])('%s', (id) => {
  const drawn = drawnWith(FILE, OPEN);
  const rect = drawn.rects.get(id) as Rect;
  const heldAt = (
    side: Side,
    [ x, y ]: readonly [number, number],
    isEven = false,
  ) =>
    heldIn(drawn, FILE, OPEN, {
      corner: {
        x: (side.includes('e') ? rect.x + rect.w : rect.x) + x,
        y: (side.includes('s') ? rect.y + rect.h : rect.y) + y,
      },
      drawing: 1,
      id,
      isEven,
      side,
    });

  it.each([
    ...SIDES.map((side) => [ side, false ] as const),
    ...SIDES.map((side) => [ side, true ] as const),
  ])(
    'by %s, in its shape %s: it is drawn as it will be, near his hand, and no leap in it',
    (side, isEven) => {
      expect(drawn.seen.times).toBeGreaterThan(1);
      let before = heldAt(side, [ 0, 0 ], isEven);
      // the other length goes along on the grid, up to a few px off
      if (!isEven) {
        expect(before?.rect).toEqual(rect);
        expect(before?.isPut).toBe(false);
      }

      for (let by = 0; by <= 600; by += 20) {
        const out = [
          side.includes('w') ? -by : by,
          side.includes('n') ? -by : by,
        ] as const;
        const held = heldAt(side, out, isEven);
        if (!held?.resize || !before) throw new Error('not held');
        const made = applyEdit(
          FILE,
          {
            by:   'dima',
            does: 'resize',
            id:   'x',
            part: id,
            side,
            size: held.resize.size,
            ...(isEven && { isEven }),
          },
          {},
        );
        if ('refused' in made) throw new Error(made.refused);
        const { rects } = drawnWith(made.blueprint, OPEN, held.hold);
        const is = rects.get(id) as Rect;
        expect(is, `${ by } out`).toEqual(held.rect);

        // and nothing else moves by it, nor gets larger
        for (const [ other, was ] of drawn.rects)
          if (other !== id)
            expect(rects.get(other), `${ other }, ${ by } out`).toEqual(was);

        // a section takes the width of its title with its first step, and in its shape a height to match
        if (!isEven || id !== 's5')
          for (const long of [ 'w', 'h' ] as const)
            expect(Math.abs(held.rect[ long ] - before.rect[ long ])).toBeLessThan(
              isEven ? 130 : 60,
            );
        before = held;
      }
    },
  );
});

/** his hand on a drawing with open levels: each grip is let go so far from where it was, and the page goes on from there */
const hisHand = (
  parts: Record<string, BlueprintPart>,
  open: ReadonlySet<string>,
) => {
  let file: ReadonlyMap<string, BlueprintPart> = new Map(Object.entries(parts));
  let hold = drawnWith(file, open).seen.hold();
  const steps = [ file ];
  const rects = (one = file) =>
    Object.fromEntries(drawnWith(one, open, hold).rects);
  const put = (edit: NewWork) => {
    const made = applyEdit(file, edit, {});
    if ('refused' in made) throw new Error(made.refused);
    file = made.blueprint;
    steps.push(file);
  };

  return {
    /** what he saw as he let go, and what he sees once the edit is in */
    letGo: (id: string, [ x, y ]: readonly [number, number], side?: Side) => {
      const drawn = drawnWith(file, open, hold);
      const rect = drawn.rects.get(id) as Rect;
      const held = heldIn(drawn, file, open, {
        corner: {
          x: (side?.includes('e') ? rect.x + rect.w : rect.x) + x,
          y: (side?.includes('s') ? rect.y + rect.h : rect.y) + y,
        },
        drawing: 1,
        id,
        side,
      });
      if (!held) throw new Error('not held');
      const his = { by: 'dima', id: 'x', part: id } as const;
      put(
        held.resize && side
          ? { ...his, does: 'resize', side, size: held.resize.size }
          : { ...his, at: held.at, does: 'move', in: held.in },
      );
      hold = held.hold;

      return held.landing;
    },
    rects,
    remove: (id: string) => {
      const { seen } = drawnWith(file, open, hold);
      const left = holdWithout(file, open, [ id ], seen);
      put({ by: 'dima', does: 'delete', id: 'x', part: id });
      hold = left;
    },
    steps,
  };
};

it('sets all he picked down where he saw them beside open levels, each in the section its middle came to', () => {
  const drawn = drawnWith(FILE, OPEN);
  const [ b1, s5 ] = [ 'b1', 's5' ].map((id) => drawn.rects.get(id)) as [
    Rect,
    Rect,
  ];
  const held = heldIn(drawn, FILE, OPEN, {
    corner:  { x: s5.x + 20, y: s5.y + 60 },
    drawing: 1,
    id:      'b1',
    mouse:   { x: s5.x + 30, y: s5.y + 70 },
    others:  [ 'b8', 's2' ],
  });
  if (!held?.others) throw new Error('not held');
  const all = [ held, ...held.others ];
  const made = applyEdit(
    FILE,
    {
      by:    'dima',
      does:  'several',
      edits: all.map(({ at, id, in: into }) => ({
        at,
        does: 'move',
        in:   into,
        part: id,
      })),
      id:  'x',
      saw: {},
    },
    {},
  );
  if ('refused' in made) throw new Error(made.refused);
  const { rects } = drawnWith(made.blueprint, OPEN, held.hold);
  expect(held.in).toBe('s5');

  for (const { id, landing, rect } of all) {
    const was = drawn.rects.get(id) as Rect;
    expect(rect.x - was.x, id).toBeCloseTo(s5.x + 20 - b1.x, 0);
    expect(rects.get(id), id).toEqual(landing);
  }
  // one of them stands otherwise than he saw it: none goes
  const saw = ownMark('b8', FILE.get('b8') as BlueprintPart);
  const other = new Map(FILE).set('b8', box([ 100, 700 ], { colour: 'red' }));
  expect(
    applyEdit(
      other,
      {
        by:    'dima',
        does:  'several',
        edits: [{ does: 'delete', part: 's2' }],
        id:    'x',
        saw:   { b8: saw },
      },
      {},
    ),
  ).toEqual({
    refused:
      'b8 «some words» was changed since, so all of them stay as they were',
  });
});
const BESIDE = {
  b1: box([ 800, 60 ], { in: 's1' }),
  b3: box([ 400, 0 ]),
  b4: box([ 400, 600 ]),
  s1: box([ 0, 0 ], level),
};

it('goes on with one he made larger by a side: it moves from where he sees it, and stays there while he moves the rest', () => {
  const hand = hisHand(BESIDE, new Set([ 's1' ]));
  hand.letGo('b4', [ -400, 0 ], 'w');
  const { b4: larger, ...rest } = hand.rects() as Record<string, Rect>;
  if (!larger) throw new Error('gone');
  hand.letGo('b4', [ -4, 0 ]);
  expect(hand.rects()).toEqual({ ...rest, b4: { ...larger, x: larger.x - 4 } });
  hand.letGo('b3', [ 0, -200 ]);
  expect(hand.rects().b4).toEqual({ ...larger, x: larger.x - 4 });
  expect(hand.rects(hand.steps[ 1 ])).toEqual({ ...rest, b4: larger });
});

it('leaves one he sized where he sees it as he throws away a level that stands elsewhere', () => {
  const hand = hisHand(
    {
      ...BESIDE,
      b7: box([ 500, 60 ], { in: 's2' }),
      s2: box([ 0, 2000 ], level),
    },
    new Set([ 's1', 's2' ]),
  );
  hand.letGo('b4', [ -400, 0 ], 'w');
  const { b7: _in, s2: _gone, ...rest } = hand.rects();
  hand.remove('s2');
  expect(hand.rects()).toEqual(rest);
});

it('takes one he sized over a level back to its place as that level goes, clear of the rest', () => {
  const hand = hisHand(
    {
      b1: box([ 400, 60 ], { in: 's1' }),
      b4: box([ 400, 100 ], { in: 's9' }),
      b6: box([ 700, 100 ], { in: 's9' }),
      s1: box([ 40, 400 ], { ...level, in: 's9' }),
      s2: box([ 1800, 1000 ], { ...level, in: 's9' }),
      s9: box([ 0, 0 ], { size: [ 2400, 1400 ] }),
    },
    new Set([ 's1' ]),
  );
  hand.letGo('b4', [ -360, 0 ], 'w');
  hand.remove('s1');
  const { b4, b6 } = hand.rects() as Record<string, Rect>;
  if (!b4 || !b6) throw new Error('gone');
  expect(b4.x + b4.w).toBeLessThanOrEqual(b6.x);
});

it('brings the last level back as it stood, whatever he threw away after it', () => {
  // so wide a one makes the drawing's letters larger
  const hand = hisHand(
    { ...BESIDE, b1: box([ 2400, 60 ], { in: 's1' }) },
    new Set([ 's1' ]),
  );
  const before = hand.rects();
  hand.remove('s1');
  hand.remove('b4');
  expect(hand.rects(hand.steps[ 0 ])).toEqual(before);
});

it('draws a section where its outline was, beside the room of a level he moved in it', () => {
  const hand = hisHand(
    {
      ...BESIDE,
      b5: box([ 400, 60 ], { in: 's3' }),
      b6: box([ 600, 400 ], { in: 's2' }),
      s2: box([ 0, 600 ], { size: [ 1000, 800 ] }),
      s3: box([ 40, 80 ], { ...level, in: 's2' }),
    },
    new Set([ 's3' ]),
  );
  hand.letGo('s3', [ 87, 420 ]);
  const { s2: _was, ...rest } = hand.rects();
  const outline = hand.letGo('s2', [ 0, 400 ], 'n');
  expect(hand.rects()).toEqual({ ...rest, s2: outline });
});

describe('an arrow with a loose end is seen in his hand where it stands once he lets go', () => {
  const file = new Map<string, BlueprintPart>(
    Object.entries({
      a1: { from: 'b1', to: '300,300 in s1' },
      a2: { from: 'b2', to: '40,300 in s1' },
      a3: { from: '0,600', to: '300,700' },
      a4: { from: 'b1', to: '100,900' },
      a5: { from: '60,60 in s1', to: '360,60 in s1' },
      b1: box([ 40, 80 ], { in: 's1' }),
      b2: box([ 0, 0 ]),
      s1: box([ 600, 0 ], { size: [ 400, 400 ] }),
    }),
  );
  const none = new Set<string>();
  const drawn = drawnWith(file, none);
  const heldAt = (id: string, by: Point, more: Partial<Hand> = {}) => {
    const rect = drawn.rects.get(id) as Rect;
    const held = heldIn(drawn, file, none, {
      corner:  { x: rect.x + by.x, y: rect.y + by.y },
      drawing: 1,
      id,
      ...more,
    });
    if (!held) throw new Error('not held');

    return held;
  };
  type Routes = ReadonlyMap<string, Route>;
  const endsOf = (routes: Routes, ids: readonly string[]) =>
    ids.map((id) => {
      const { corners = [] } = routes.get(id) ?? {};

      return [ corners.at(0), corners.at(-1) ];
    });
  const looseIn = (routes: Routes) => {
    const [ a1, a2, a3, a4, a5 ] = endsOf(routes, [ 'a1', 'a2', 'a3', 'a4', 'a5' ]);

    return [ a1?.[ 1 ], a2?.[ 1 ], a3, a4?.[ 1 ], a5 ];
  };
  const after = (edit: NewWork) => {
    const made = applyEdit(file, edit, {});
    if ('refused' in made) throw new Error(made.refused);

    return { file: made.blueprint, ...drawnWith(made.blueprint, none) };
  };
  const his = { by: 'dima', id: 'x' } as const;

  it('a section he moves takes along what is counted from it, and no other', () => {
    const held = heldAt('s1', { x: 40, y: 60 });
    const [ , routes ] = withMoved(drawn, drawnHeld(drawn, held));
    const then = after({
      ...his,
      at:   held.at,
      does: 'move',
      in:   null,
      part: 's1',
    });
    expect(looseIn(routes)).toEqual(looseIn(then.routes));
    expect(looseIn(routes)).not.toEqual(looseIn(drawn.routes));
  });

  it('a section that gets another corner leaves each where it is', () => {
    const held = heldAt('s1', { x: -40, y: -60 }, { side: 'nw' });
    const [ , routes ] = withMoved(drawn, drawnHeld(drawn, held));
    if (!held.resize) throw new Error('no resize');
    const then = after({
      ...his,
      does: 'resize',
      part: 's1',
      side: 'nw',
      size: held.resize.size,
    });
    expect(then.rects.get('s1')).toEqual(held.rect);
    expect(looseIn(routes)).toEqual(looseIn(drawn.routes));
    expect(looseIn(then.routes)).toEqual(looseIn(drawn.routes));
  });

  it('a copy takes its own loose ends along, and the first ones stay', () => {
    const by = { x: 40, y: 200 };
    const held = heldAt('b1', by, { isCopy: true });
    const { routes } = drawnHeld(drawn, held);
    const what = copiedNow(drawn, file, [ 'b1' ]);
    if (!what) throw new Error('nothing copied');
    const { edit } = copiesAt(
      drawn,
      file,
      what.parts,
      placesAt(drawn, what, { by, into: undefined }),
      {},
    );
    const then = after({ ...his, ...edit });
    const made = [ ...then.file.keys() ].filter(
      (id) => id.startsWith('a') && !file.has(id),
    );
    expect([ ...routes.keys() ].toSorted()).toEqual([ 'a1', 'a4' ]);
    expect(endsOf(routes, [ 'a1', 'a4' ])).toEqual(endsOf(then.routes, made));
    expect(looseIn(then.routes)).toEqual(looseIn(drawn.routes));
  });
});
