import { expect, it } from 'vitest';

import { isPlaced } from '../wire/index.ts';
import type { CanvasPart, Placed } from '../wire/index.ts';
import { drawParts } from './draw-parts.ts';
import { landingOf } from './landing.ts';
import { insideOf, seenWith } from './levels.ts';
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
  const parts = new Map(made.canvas);
  const put = (id: string, part: object) => parts.set(id, part as CanvasPart);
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
const placedIn = (parts: ReadonlyMap<string, CanvasPart>) =>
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
      const stood = (one?: CanvasPart) =>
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
      const lost = (box: Box, drawn: ReadonlyMap<string, CanvasPart> = parts) =>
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
        const other = seenWith(new Map(parts).set(id, put(at)), open, {
          ...landed.hold,
          moved: new Map([
            ...landed.hold.moved,
            [ id, [{ at, size: landed.size }]],
          ]),
        });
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
    ({ at, size: [ 120, 52 ], text: 'a', ...more }) as CanvasPart;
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

it('keeps all still while the level round his part grows with it, until somebody moves that level or changes what is in it', () => {
  const part = (at: number[], more = {}) =>
    ({ at, size: [ 120, 52 ], text: 'a', ...more }) as CanvasPart;
  const level = { level: true, size: [ 160, 72 ] };
  const parts = new Map([
    [ 's1', part([ 0, 0 ], level) ],
    [ 'b1', part([ 20, 60 ], { in: 's1' }) ],
    [ 'b2', part([ 600, 60 ], { in: 's1' }) ],
    [ 'b3', part([ 400, 0 ]) ],
    [ 's2', part([ 20, 200 ], { in: 's1', size: [ 200, 200 ] }) ],
    [ 'b5', part([ 20, 60 ], { in: 's2' }) ],
  ]);
  const open = new Set([ 's1' ]);
  const his: Box = { at: [ 900, 60 ], size: [ 120, 52 ] };
  const hold = seenWith(
    new Map(parts),
    open,
    seenWith(parts, open).hold('b5'),
  ).hold('b2', undefined, his);
  const besideOf = (now: typeof parts) => [
    seenWith(now, open, hold).parts.get('b3'),
    seenWith(now, open).parts.get('b3'),
  ];
  const wider = new Map(parts).set('b2', part([ 900, 60 ], { in: 's1' }));
  const [ still, aside ] = besideOf(wider);
  expect(still).toEqual(seenWith(parts, open).parts.get('b3'));
  expect(still).not.toEqual(aside);

  for (const [ id, one ] of [
    [ 's1', part([ 100, 0 ], level) ],
    [ 'b4', part([ 1100, 60 ], { in: 's1' }) ],
    [ 'b1', part([ 20, 60 ], { in: 's1', size: [ 1300, 52 ] }) ],
    [ 'b1', undefined ],
    // his own part, which he put elsewhere
    [ 'b2', part([ 1500, 60 ], { in: 's1' }) ],
    [ 'b2', part([ 900, 60 ], { in: 's1', size: [ 700, 52 ] }) ],
    // round one he moved before
    [ 's2', part([ 20, 200 ], { in: 's1', size: [ 1500, 200 ] }) ],
  ] as const) {
    const now = new Map(wider);
    if (one) now.set(id, one);
    else now.delete(id);
    const [ held, anew ] = besideOf(now);
    // its letters may be as large as they were
    expect((held as Placed).at, `${ id } by an agent`).toEqual(
      (anew as Placed).at,
    );
  }
});

it('moves the rest aside of an open level he moved, once an agent puts more into it', () => {
  const part = (at: number[], more = {}) =>
    ({ at, size: [ 120, 52 ], text: 'a', ...more }) as CanvasPart;
  const level = { level: true, size: [ 160, 72 ] };
  const open = new Set([ 's1' ]);
  const parts = new Map([
    [ 's1', part([ 0, 0 ], level) ],
    [ 'b1', part([ 20, 60 ], { in: 's1' }) ],
    [ 'b3', part([ 400, 0 ]) ],
  ]);
  const hold = seenWith(parts, open).hold('s1', undefined, {
    at:   [ 40, 0 ],
    size: [ 160, 72 ],
  });
  const asideWith = (now: typeof parts) => {
    const seen = seenWith(now, open, hold).parts;

    return [ seen.get('s1'), seen.get('b3') ] as [Placed, Placed];
  };
  const put = new Map(parts).set('s1', part([ 40, 0 ], level));
  const before = seenWith(parts, open).parts.get('b3');

  // and by ⌘Z back again
  for (const now of [ put, parts ]) expect(asideWith(now)[ 1 ]).toEqual(before);

  // one more, or the one it has put far out
  for (const id of [ 'b4', 'b1' ]) {
    const [ one, other ] = asideWith(
      new Map(put).set(id, part([ 900, 60 ], { in: 's1' })),
    );
    expect(other.at[ 0 ]).toBeGreaterThan(one.at[ 0 ] + one.size[ 0 ]);
  }
});

it('keeps the rest still beside a section he made larger by its sides, until an agent opens it wider', () => {
  const part = (at: number[], more = {}) =>
    ({ at, size: [ 120, 52 ], text: 'a', ...more }) as CanvasPart;
  const level = { level: true, size: [ 160, 72 ] };
  const open = new Set([ 's2' ]);
  const parts = new Map([
    [ 's1', part([ 200, 0 ], { size: [ 400, 400 ] }) ],
    [ 'b1', part([ 20, 200 ], { in: 's1' }) ],
    [ 's2', part([ 20, 60 ], { ...level, in: 's1' }) ],
    [ 'b2', part([ 20, 60 ], { in: 's2' }) ],
    [ 'b3', part([ 700, 0 ]) ],
  ]);
  const first = seenWith(parts, open);
  const aside = first.parts.get('b3');
  // he moves one in it, then its left side by 100, and its right one over what stands beside it
  const moved = new Map(parts).set('b1', part([ 40, 240 ], { in: 's1' }));
  const one = seenWith(
    moved,
    open,
    first.hold('b1', 's1', { at: [ 40, 240 ], size: [ 120, 52 ] }),
  );
  const wider = new Map(moved)
    .set('s1', part([ 100, 0 ], { size: [ 660, 400 ] }))
    .set('b1', part([ 140, 240 ], { in: 's1' }))
    .set('s2', part([ 120, 60 ], { ...level, in: 's1' }));
  const two = seenWith(
    wider,
    open,
    one.hold('s1', undefined, { at: [ 100, 0 ], size: [ 660, 400 ] }),
  );
  // and takes hold of another
  const hold = two.hold('b3');

  for (const seen of [ one, two, seenWith(wider, open, hold) ])
    expect(seen.parts.get('b3')).toEqual(aside);
  const more = new Map(wider).set('b4', part([ 900, 60 ], { in: 's2' }));
  expect(seenWith(more, open, hold).parts.get('b3')).not.toEqual(aside);
});

it('takes a new part and a new size at the size he sees', () => {
  const plain = new Map([
    [ 'b1', { at: [ 0, 0 ], size: [ 120, 52 ], text: 'a' } as CanvasPart ],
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
