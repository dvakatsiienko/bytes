import { expect, it } from 'vitest';

import { isPlaced } from '../wire/index.ts';
import type { BlueprintPart, Placed, Side } from '../wire/index.ts';
import { drawParts } from './draw-parts.ts';
import { applyEdit } from './edit.ts';
import type { NewWork } from './edit.ts';
import { holdWithout, landingOf } from './landing.ts';
import { insideOf, seenWith } from './levels.ts';
import type { Seen } from './levels.ts';
import { randomFrom } from './random.ts';

/** nine parts in the top view, four levels with something in them, one of those in a plain section */
const drawing = () => {
  const made = drawParts(`level one: first
level two: second
box three
next
box four
level five: fifth
box six
next
box seven
box eight
section nine: ninth`);
  if ('refused' in made) throw new Error(made.refused);
  const parts = new Map(made.blueprint);
  const put = (id: string, part: object) =>
    parts.set(id, part as BlueprintPart);
  put('s4', { ...parts.get('s4'), size: [ 420, 200 ] });
  put('s9', {
    at:    [ 20, 60 ],
    in:    's4',
    level: true,
    size:  [ 160, 72 ],
    text:  'in',
  });
  put('b90', { at: [ 220, 60 ], in: 's4', size: [ 120, 52 ], text: 'beside it' });

  for (const [ index, level ] of [ 's1', 's2', 's3', 's9' ].entries()) {
    put(`b${ 91 + index * 2 }`, {
      at:   [ 20, 60 ],
      in:   level,
      size: [ 120, 52 ],
      text: 'a',
    });
    put(`b${ 92 + index * 2 }`, {
      at:   [ 420, 300 ],
      in:   level,
      size: [ 120, 52 ],
      text: 'b',
    });
  }

  return parts;
};
const WAYS = [[ 's1' ], [ 's3' ], [ 's9' ], [ 's1', 's3' ], [ 's1', 's2', 's3', 's9' ]];
const placedIn = (parts: ReadonlyMap<string, BlueprintPart>) =>
  [ ...parts ].flatMap(([ id, part ]) => (isPlaced(part) ? [{ id, part }] : []));
const isBeside = (axis: 0 | 1, one: Box, then: Box) =>
  one.at[ axis ] + one.size[ axis ] <= then.at[ axis ];
/** left, right, over and under it, each yes or no */
const sidesOf = (one: Box, other: Box) =>
  ([ 0, 1 ] as const).flatMap((axis) => [
    isBeside(axis, one, other),
    isBeside(axis, other, one),
  ]);
const sharesOne = (a: boolean[], b: boolean[]) =>
  !a.some(Boolean) || a.some((is, index) => is && b[ index ]);

it('gives each part he only looks at the place and the size it has, whatever is open', () => {
  const parts = drawing();

  for (const way of WAYS) {
    const seen = seenWith(parts, new Set(way));

    for (const {
      id,
      part: { at, in: section, size },
    } of placedIn(seen.parts)) {
      const was = parts.get(id) as Placed;
      const landed = landingOf(
        parts,
        new Set(way),
        { at, id, section, size },
        seen,
      );
      expect(landed, `${ id } with ${ way.join() }`).toMatchObject({
        at:   was.at,
        seen: { at, size },
        size: was.size,
      });
    }
  }
});

it.each(WAYS)(
  'lands a part at the nearest place that lasts, on its side of each neighbour, and shows it there: %j',
  (...way) => {
    const parts = drawing();
    const upTo = randomFrom(8);
    let [ hopped, squeezed ] = [ 0, 0 ];

    for (let turn = 0; turn < 200; turn += 1) {
      const open = new Set(way);
      const seen = seenWith(parts, open);
      const all = placedIn(seen.parts);
      const { id, part } = all[ upTo(all.length) ] as (typeof all)[ number ];
      // now and then into another section, but never into itself
      const others = [ undefined, ...open ].filter(
        (one) =>
          one === undefined ||
          (one !== id && !insideOf(parts, id).includes(one)),
      );
      const section = turn % 3 === 0 ? others[ upTo(others.length) ] : part.in;
      const beside = all.filter(
        (one) => one.id !== id && one.part.in === section,
      );
      const room = ([ 0, 1 ] as const).map((axis) =>
        Math.max(
          0,
          ...beside.map((one) => one.part.at[ axis ] + one.part.size[ axis ]),
        ),
      ) as [number, number];
      const wanted: Box = {
        at:   [ upTo(room[ 0 ] + 200), upTo(room[ 1 ] + 200) ],
        size: part.size,
      };
      const landed = landingOf(parts, open, { ...wanted, id, section }, seen);
      const put = (at: Box[ 'at' ]) => {
        const { in: _in, ...rest } = parts.get(id) as Placed;

        return {
          ...rest,
          at,
          ...(section === undefined ? {} : { in: section }),
        } as Placed;
      };
      const moved = new Map(parts).set(id, put(landed.at));
      const now = seenWith(moved, open, landed.hold);
      // nothing beside it moves for his hand, whatever it was drawn larger or stood aside for
      const isRoomGone =
        section !== part.in &&
        way.some((one) => one === id || insideOf(parts, id).includes(one));
      // a level it leaves, or comes into, is as large as what it holds then
      const stood = (one?: BlueprintPart) =>
        section === part.in ? one : (one as Placed).at;
      if (!isRoomGone)
        expect(
          beside.map((one) => stood(now.parts.get(one.id))),
          `${ id } in ${ way.join() }`,
        ).toEqual(beside.map((one) => stood(one.part)));
      const is = now.parts.get(id) as Placed;
      // the outline is where it stands once the edit is in, and it does not move from there
      expect(landed.seen).toEqual({ at: is.at, size: is.size });
      expect(landed.size).toEqual((parts.get(id) as Placed).size);
      expect(
        landingOf(moved, open, { at: is.at, id, section, size: is.size }, now)
          .at,
      ).toEqual(landed.at);
      const lost = (
        box: Box,
        drawn: ReadonlyMap<string, BlueprintPart> = parts,
      ) =>
        beside.filter(
          (one) =>
            !sharesOne(
              sidesOf(wanted, one.part),
              sidesOf(box, drawn.get(one.id) as Placed),
            ),
        ).length;
      const lands: Box = { at: landed.at, size: landed.size };
      squeezed += lost(lands);
      hopped += lost(is, now.parts);
      const far = ([ x, y ]: Box[ 'at' ]) =>
        Math.hypot(x - wanted.at[ 0 ], y - wanted.at[ 1 ]);

      const around = Math.ceil(far(landed.seen.at));

      // no other place round it is as good
      for (let tries = 0; tries < 40; tries += 1) {
        const at = landed.at.map(
          (one) => one + upTo(2 * around + 1) - around,
        ) as Box[ 'at' ];
        const other = now.after(new Map(parts).set(id, put(at)));
        if (lost({ at, size: landed.size }) > 0) continue;
        expect(far((other.parts.get(id) as Placed).at)).toBeGreaterThanOrEqual(
          far(landed.seen.at) - 1,
        );
      }
    }
    // where the file has no room for it between two others
    expect(squeezed).toBeLessThan(12);
    expect(hopped).toBeLessThan(8);
  },
);

it('lands the only level where he lets go of it, out of its section', () => {
  const part = (at: number[], more = {}) =>
    ({ at, size: [ 120, 52 ], text: 'a', ...more }) as BlueprintPart;
  const parts = new Map([
    [ 's1', part([ 0, 0 ], { size: [ 300, 200 ] }) ],
    [ 's2', part([ 20, 60 ], { in: 's1', level: true, size: [ 160, 72 ] }) ],
    [ 'b1', part([ 20, 60 ], { in: 's2' }) ],
    [ 'b2', part([ 1800, 900 ], { in: 's2' }) ],
    [ 'b3', part([ 400, 0 ]) ],
    [ 'b4', part([ 700, 0 ]) ],
  ]);
  const open = new Set([ 's2' ]);
  const { size } = seenWith(parts, open).parts.get('s2') as Placed;
  const at: Box[ 'at' ] = [ 3500, 300 ];
  expect(landingOf(parts, open, { at, id: 's2', size }).seen.at).toEqual(at);
});

const part = (at: number[], more = {}) =>
  ({ at, size: [ 120, 52 ], text: 'a', ...more }) as BlueprintPart;
const level = { level: true, size: [ 160, 72 ] };

/** his edits one after another, each as the page makes it: he lets go, and all is held from there */
const hisHand = (
  file: ReadonlyMap<string, BlueprintPart>,
  ...levels: string[]
) => {
  const open = new Set(levels);
  let [ now, hold ] = [ file, seenWith(file, open).hold() ];
  const steps = [ now ];
  const seen = (one = now) => seenWith(one, open, hold);
  const put = (edit: NewWork, held: Seen[ 'hold' ] | undefined) => {
    const made = applyEdit(now, edit, {});
    if ('refused' in made) throw new Error(made.refused);
    hold = (held ?? seen().after(made.blueprint).hold)();
    now = made.blueprint;
    steps.push(now);
  };
  const his = { by: 'dima', id: 'x' } as const;

  return {
    anew: (one: typeof file) => seenWith(one, open).parts,
    /** to a spot he sees */
    move: (id: string, at: Box[ 'at' ], into?: string | null) => {
      const section = into === undefined ? inOf(now, id) : (into ?? undefined);
      const landed = landingOf(
        now,
        open,
        { at, id, section, size: (seen().parts.get(id) as Placed).size },
        seen(),
      );
      put(
        { ...his, at: landed.at, does: 'move', in: section ?? null, part: id },
        () => landed.hold,
      );
      // where the outline of its place was
      expect(seen().parts.get(id)).toMatchObject(landed.seen);
    },
    now:    () => now,
    /** what he throws away leaves the rest as it is held */
    remove: (id: string) => {
      const left = holdWithout(now, open, [ id ], seen());
      put({ ...his, does: 'delete', part: id }, () => left);
    },
    resize: (id: string, side: Side, size: Box[ 'size' ]) =>
      put({ ...his, does: 'resize', part: id, side, size }, undefined),
    seen: (one?: typeof file) => seen(one).parts,
    steps,
  };
};
const inOf = (file: ReadonlyMap<string, BlueprintPart>, id: string) =>
  (file.get(id) as Placed).in;

const LEVEL_IN_VIEW = new Map([
  [ 's1', part([ 0, 0 ], level) ],
  [ 'b1', part([ 20, 60 ], { in: 's1' }) ],
  [ 'b2', part([ 600, 60 ], { in: 's1' }) ],
  [ 'b3', part([ 400, 0 ]) ],
  [ 's2', part([ 20, 200 ], { in: 's1', size: [ 200, 200 ] }) ],
  [ 'b5', part([ 20, 60 ], { in: 's2' }) ],
]);

it.each([
  [ 'the level moved', 's1', part([ 100, 0 ], level) ],
  [ 'one more in it', 'b4', part([ 1100, 60 ], { in: 's1' }) ],
  [ 'one larger', 'b1', part([ 20, 60 ], { in: 's1', size: [ 1300, 52 ] }) ],
  [ 'his own put elsewhere', 'b2', part([ 1500, 60 ], { in: 's1' }) ],
  [ 'his own made larger', 'b2', part([ 900, 60 ], { in: 's1', size: [ 700, 52 ] }) ],
  [
    'one round his own larger',
    's2',
    part([ 20, 200 ], { in: 's1', size: [ 1500, 200 ] }),
  ],
])(
  'keeps all still while the level round his part grows, until an agent changes it: %s',
  (_what, id, one) => {
    const hand = hisHand(LEVEL_IN_VIEW, 's1');
    const still = hand.seen().get('b3');
    hand.move('b5', [ 40, 80 ]);
    hand.move('b2', [ 900, 60 ]);
    expect(hand.seen().get('b3')).toEqual(still);
    expect(hand.anew(hand.now()).get('b3')).not.toEqual(still);
    const now = new Map(hand.now()).set(id, one);
    // its letters may be as large as they were
    expect((hand.seen(now).get('b3') as Placed).at).toEqual(
      (hand.anew(now).get('b3') as Placed).at,
    );
  },
);

/** what he sees where, each from the corner of the blueprint */
const spotsOf = (seen: ReadonlyMap<string, BlueprintPart>) => {
  const spotOf = (id: string): [number, number] => {
    const { at, in: section } = seen.get(id) as Placed;
    const [ x, y ] = section === undefined ? [ 0, 0 ] : spotOf(section);

    return [ at[ 0 ] + x, at[ 1 ] + y ];
  };

  return Object.fromEntries([ ...seen.keys() ].map((id) => [ id, spotOf(id) ]));
};

it('moves nothing in a section by its left side, nor beside it, and each step back is as it was', () => {
  const hand = hisHand(
    new Map([
      [ 's1', part([ 400, 0 ], { size: [ 900, 900 ] }) ],
      [ 's2', part([ 40, 80 ], { ...level, in: 's1' }) ],
      [ 'b2', part([ 500, 60 ], { in: 's2' }) ],
      [ 'b4', part([ 400, 80 ], { in: 's1' }) ],
      [ 'b3', part([ 1500, 0 ]) ],
    ]),
    's2',
  );
  const looks = [ hand.seen() ];
  const did = () => looks.push(hand.seen());
  hand.move('s2', [ 1000, 500 ]);
  did();

  for (const [ size, at ] of [
    [
      [ 904, 900 ],
      [ 500, 600 ],
    ],
    [
      [ 1000, 960 ],
      [ 560, 660 ],
    ],
  ] as [Box[ 'size' ], Box[ 'at' ]][]) {
    const { s1: _was, ...before } = spotsOf(hand.seen());
    hand.resize('s1', 'nw', size);
    const { s1: _is, ...after } = spotsOf(hand.seen());
    expect(after).toEqual(before);
    did();
    hand.move('b4', at);
    did();
  }

  // ⌘Z all the way, and ⇧⌘Z
  for (const back of [ hand.steps.toReversed(), hand.steps ])
    for (const step of back)
      expect(hand.seen(step)).toEqual(looks[ hand.steps.indexOf(step) ]);
});

it('brings an open level back out of a section to where it stood', () => {
  const hand = hisHand(
    new Map([
      [ 's1', part([ 0, 0 ], level) ],
      [ 'b1', part([ 800, 60 ], { in: 's1' }) ],
      [ 'b3', part([ 400, 0 ]) ],
      [ 's2', part([ 0, 1000 ], { size: [ 800, 800 ] }) ],
    ]),
    's1',
  );
  const before = hand.seen();
  hand.move('s1', [ 40, 100 ], 's2');
  expect(hand.seen(hand.steps[ 0 ])).toEqual(before);

  // out by hand, near and nearer to where it was
  for (const x of [ 700, 0, 700, 0 ]) {
    hand.move('s1', [ x, 0 ], null);
    hand.move('s1', [ x + 20, 0 ]);
    hand.move('s1', [ 40, 100 ], 's2');
  }
});

it('moves nothing as he throws a part away, but for an open level: its room goes too', () => {
  const file = new Map([
    [ 's1', part([ 0, 0 ], level) ],
    [ 'b1', part([ 800, 60 ], { in: 's1' }) ],
    [ 'b3', part([ 400, 0 ]) ],
    [ 'b4', part([ 400, 600 ]) ],
    [ 'b5', part([ 700, 900 ]) ],
  ]);
  const hand = hisHand(file, 's1');
  hand.move('b1', [ 1300, 1200 ], null);
  hand.move('b4', [ 1196, 700 ]);
  const { b4: _gone, ...before } = spotsOf(hand.seen());
  expect(spotsOf(hand.anew(hand.now()))).not.toMatchObject(before);
  hand.remove('b4');
  expect(spotsOf(hand.seen())).toEqual(before);
  const held = hand.seen();
  hand.remove('s1');
  expect(hand.seen().get('b3')).toMatchObject({ at: [ 400, 0 ] });
  expect(hand.seen(hand.steps.at(-2))).toEqual(held);
});

it('brings back a section he threw away as it was held', () => {
  const hand = hisHand(
    new Map([
      [ 's1', part([ 0, 0 ], { size: [ 900, 900 ] }) ],
      [ 's2', part([ 40, 80 ], { ...level, in: 's1' }) ],
      [ 'b2', part([ 500, 60 ], { in: 's2' }) ],
      [ 'b4', part([ 400, 80 ], { in: 's1' }) ],
      [ 'b3', part([ 1500, 0 ]) ],
      [ 's3', part([ 0, 2000 ], level) ],
    ]),
    's2',
    's3',
  );
  hand.move('s2', [ 1000, 500 ]);
  const before = hand.seen();
  hand.remove('s1');
  // another level is open, so there is something to hold
  hand.move('b3', [ 1600, 40 ]);
  expect(hand.seen(hand.steps[ 1 ])).toEqual(before);
});

it.each<
  [string, string, BlueprintPart, (hand: ReturnType<typeof hisHand>) => void]
>([
  [
    'gives his section a longer title',
    's5',
    part([ 0, 0 ], {
      size: [ 420, 300 ],
      text: 'a title that is really quite long, twice',
    }),
    (hand) => hand.move('b5', [ 60, 120 ]),
  ],
  [
    'puts one far out in a level he moved',
    'b1',
    part([ 1900, 60 ], { in: 's1' }),
    (hand) => hand.move('s1', [ 1940, 0 ]),
  ],
  [
    'puts one of his back where he had it',
    'b4',
    part([ 2400, 0 ]),
    (hand) => {
      hand.move('b4', [ 0, 1500 ]);
      hand.move('s1', [ 2900, 0 ]);
    },
  ],
])('lays all out anew once an agent %s', (_what, id, one, his) => {
  const hand = hisHand(
    new Map([
      [ 's5', part([ 0, 0 ], { size: [ 420, 300 ], text: 'a' }) ],
      [ 'b5', part([ 40, 80 ], { in: 's5' }) ],
      [ 'b3', part([ 460, 0 ]) ],
      [ 's1', part([ 2000, 0 ], level) ],
      [ 'b1', part([ 600, 60 ], { in: 's1' }) ],
      [ 'b4', part([ 2400, 0 ]) ],
    ]),
    's1',
  );
  his(hand);
  const seen = hand.seen(new Map(hand.now()).set(id, one));
  const top = [ ...seen.values() ].filter(
    (each): each is Placed => isPlaced(each) && each.in === undefined,
  );

  for (const [ index, a ] of top.entries())
    for (const b of top.slice(index + 1))
      expect(
        sidesOf(a, b).length,
        `${ a.at.join() } on ${ b.at.join() }`,
      ).toBeGreaterThan(0);
});

it('takes a new part and a new size at the size he sees', () => {
  const plain = new Map([
    [ 'b1', { at: [ 0, 0 ], size: [ 120, 52 ], text: 'a' } as BlueprintPart ],
  ]);
  expect(
    landingOf(plain, new Set(), { at: [ 0, 0 ], id: 'b1', size: [ 300, 120 ] })
      .size,
  ).toEqual([ 300, 120 ]);

  const parts = drawing();
  const open = new Set([ 's1', 's2', 's3', 's9' ]);
  const seen = seenWith(parts, open);
  expect(seen.times).toBeGreaterThan(1);
  const size: Box[ 'size' ] = [ 300, 120 ];
  const added = landingOf(parts, open, { at: [ -500, 40 ], size });
  expect(added.size).toEqual(size.map((side) => Math.round(side / seen.times)));
  const inside = landingOf(parts, open, { at: [ 40, 700 ], section: 's1', size });
  expect(inside).toMatchObject({
    at:   [ 40, 700 ],
    seen: { at: [ 40, 700 ], size },
    size,
  });
  const nine = seen.parts.get('s4') as Placed;
  const wider = landingOf(parts, open, {
    at:   nine.at,
    id:   's4',
    size: [ nine.size[ 0 ] + 40, nine.size[ 1 ] ],
  });
  expect(wider.size).toEqual([ 460, 200 ]);
});

type Box = Pick<Placed, 'at' | 'size'>;
