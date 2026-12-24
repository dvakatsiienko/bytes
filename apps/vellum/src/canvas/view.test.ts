import { expect, it } from 'vitest';

import { randomFrom } from '../../layout/random.ts';
import type { CanvasPart, CanvasSpot, Placed } from '../../wire/index.ts';
import type { Parts } from '@/canvas/place.ts';
import { isGrown, isPutElsewhere } from '@/canvas/place.ts';
import type { Looking, Scene, ViewEvent } from '@/canvas/view.ts';
import {
  drawnWith,
  firstLook,
  holdsOf,
  lookAfter,
  targetIn,
} from '@/canvas/view.ts';
import type { Rect, View } from '@/geometry';

/** a thousand walks in all, in parts that each end soon on a full mac too */
const WALKS = 50;
const PARTS = Array.from({ length: 20 }, (_, index) => index * WALKS);
const STEPS = 12;
const SIZE = { h: 900, w: 1440 };
const CARD_PX = 336;

const box = (at: [number, number], more = {}): CanvasPart => ({
  at,
  size: [ 120, 52 ],
  text: 'words',
  ...more,
});
/** two levels, a level in a level, a plain section, and boxes in and beside them */
const drawing = (off: number): Record<string, CanvasPart> => ({
  a1: { from: 'b2', text: 'asks', to: 'b4' },
  b1: box([ off, 0 ]),
  b2: box([ off + 600, 0 ]),
  b3: box([ off, 300 ]),
  b4: box([ off + 900, 500 ]),
  b5: box([ 24, 60 ], { in: 's1' }),
  b6: box([ 300, 60 ], { in: 's1' }),
  b7: box([ 24, 60 ], { in: 's2' }),
  b8: box([ 24, 60 ], { in: 's3' }),
  b9: box([ 24, 60 ], { in: 's4' }),
  s1: box([ off + 200, 120 ], { level: true, size: [ 160, 60 ] }),
  s2: box([ 24, 200 ], { in: 's1', level: true, size: [ 160, 60 ] }),
  s3: box([ off + 600, 200 ], { level: true, size: [ 160, 60 ] }),
  s4: box([ off + 200, 400 ], { size: [ 200, 140 ] }),
});

/** a page with no browser: the drawing, what he has open and picked, and where the view stands */
const pageOf = (seed: number) => {
  const random = randomFrom(seed);
  const oneOf = <One>(all: readonly One[]) => all[ random(all.length) ] as One;
  let file: Parts = new Map(Object.entries(drawing(random(3) * 400)));
  let open: ReadonlySet<string> = new Set();
  let spot: CanvasSpot | undefined;
  let number = 1;
  let isCovered = false;
  const sceneNow = (): Scene => {
    const made = drawnWith(file, open);
    const free = isCovered ? { ...SIZE, w: SIZE.w - CARD_PX } : SIZE;

    return {
      all:     made.all,
      drawing: number,
      file,
      free,
      hasOpen: open.size > 0,
      holds:   holdsOf(file, made.seen, spot),
      rects:   made.rects,
      size:    SIZE,
      target:  targetIn(made, spot, free),
    };
  };
  const first = firstLook(sceneNow(), false);
  let { looking }: { looking: Looking } = first;
  let at: View = first.view;
  const tell = (event: ViewEvent) => {
    const before = { at: looking.goal ?? at, scene: looking.scene };
    const next = lookAfter(looking, event, sceneNow(), at);
    ({ looking } = next);
    at = next.moves.at(-1)?.view ?? at;

    return { ...next, before };
  };
  const levels = [ 's1', 's2', 's3' ].filter((id) => file.has(id));

  /** an agent's edit, or another tab's level */
  const edit = () => {
    const parts = new Map(file);
    const id = oneOf([ ...parts.keys() ].filter((one) => one !== 'a1'));
    const part = parts.get(id) as Placed;
    const kind = random(6);
    if (kind === 0 && id.startsWith('b')) parts.delete(id);
    else if (kind === 1)
      parts.set(`b${ 100 + random(1e6) }`, box([ random(2000), random(900) ]));
    else if (kind === 2)
      parts.set(id, { ...part, size: [ part.size[ 0 ] + 80, part.size[ 1 ] ] });
    else if (kind === 3 && levels.length > 0) {
      const level = oneOf(levels);
      open = new Set(
        open.has(level)
          ? [ ...open ].filter((one) => one !== level)
          : [ ...open, level ],
      );
    } else
      parts.set(id, {
        ...part,
        at: [ random(400), random(400) ].map(
          (by, axis) => (part.at[ axis ] as number) + by - 100,
        ) as [number, number],
      });
    file = parts;
  };
  const his = (): ViewEvent => {
    const level = oneOf(levels);
    const sheet: Rect = { h: 300, w: 400, x: 100, y: 100 };

    switch (random(11)) {
      case 0:
        if (open.has(level)) return { is: 'shows', isInPlace: false };
        open = new Set([ ...open, level ]);

        return { is: 'opens', level };
      case 1:
        if (!open.has(level)) return { is: 'fits' };
        open = new Set([ ...open ].filter((id) => id !== level));

        return { is: 'closes', level };
      case 2:
        return { is: 'zooms', isIn: random(2) === 0 };
      case 3:
        return { is: 'pans', way: oneOf([ 'ArrowUp', 'ArrowLeft' ] as const) };
      case 4:
        spot = undefined;

        return { is: 'clicks', shown: looking.shown };
      case 5:
        isCovered = !isCovered;

        return { is: 'covers', isCovered };
      case 6:
        return { board: { id: 'b1', sheet }, is: 'wakes' };
      case 7:
        return { is: 'leaves' };
      case 8:
        at = { scale: 0.3 + random(20) / 10, x: random(900), y: random(700) };

        return { is: 'moves' };
      default:
        spot =
          random(4) === 0
            ? { at: [ random(900), random(500) ] }
            : { part: oneOf([ ...file.keys() ]) };

        return { is: 'shows', isInPlace: random(3) === 0 };
    }
  };

  return {
    edit,
    his,
    looking: () => looking,
    random,
    replace: () => {
      number += 1;
      file = new Map(Object.entries(drawing(5000)));
      open = new Set();
      spot = undefined;
    },
    tell,
  };
};

const seenAt = (rect: Rect, { scale, x, y }: View) => ({
  h: rect.h * scale,
  w: rect.w * scale,
  x: rect.x * scale + x,
  y: rect.y * scale + y,
});
const isInWindow = ({ h, w, x, y }: Rect) =>
  x < SIZE.w && x + w > 0 && y < SIZE.h && y + h > 0;

it('holds an arrow by the closed levels it runs between', () => {
  const level = { level: true, size: [ 240, 72 ] };
  const file = new Map<string, CanvasPart>(
    Object.entries({
      a1: { from: 'b1', text: '', to: 'b2' },
      b1: box([ 20, 60 ], { in: 's2' }),
      b2: box([ 20, 60 ], { in: 's3' }),
      b7: box([ 20, 60 ], { in: 's1' }),
      b8: box([ 500, 300 ], { in: 's1' }),
      s1: box([ 0, 0 ], level),
      s2: box([ 300, 0 ], level),
      s3: box([ 300, 400 ], level),
    }),
  );
  const sceneOf = (parts: Parts): Scene => {
    const made = drawnWith(parts, new Set([ 's1' ]));

    return {
      all:     made.all,
      drawing: 1,
      file:    parts,
      free:    SIZE,
      hasOpen: true,
      holds:   holdsOf(parts, made.seen, { part: 'a1' }),
      rects:   made.rects,
      size:    SIZE,
    };
  };
  const before = sceneOf(file);
  const { looking, view } = firstLook(before, true);
  const after = sceneOf(new Map(file).set('b9', box([ 900, 60 ], { in: 's1' })));
  const [ was, is ] = [ before, after ].map(
    ({ rects }) => rects.get('s2') as Rect,
  ) as [Rect, Rect];
  expect(is.x).toBeGreaterThan(was.x + 100);
  const { moves } = lookAfter(
    { ...looking, shown: 'place' },
    { is: 'drawn' },
    after,
    view,
  );
  const now = moves.at(-1)?.view ?? view;
  expect(seenAt(is, now).x).toBeCloseTo(seenAt(was, view).x, 0);
});

it.each(PARTS)(
  'the view moves by his event alone, and an edit holds what he looks at, from walk %i',
  (from) => {
    let held = 0;

    for (let seed = from; seed < from + WALKS; seed += 1) {
      const page = pageOf(seed);

      for (let step = 0; step < STEPS; step += 1) {
        const says = `walk ${ seed }, step ${ step }`;
        if (page.random(2) === 0) {
          const event = page.his();
          page.tell(event);
        } else {
          page.edit();
          const { before, looking, moves } = page.tell({ is: 'drawn' });
          const after = looking.goal ?? before.at;
          if (looking.awake) expect(moves, says).toEqual([]);
          else {
            expect(
              moves.filter(({ isGlide }) => isGlide),
              says,
            ).toEqual([]);
            expect(after.scale, says).toBe(before.at.scale);
            const [ was, is ] = [ before.scene, looking.scene ];
            /** still there, in sight before the edit, and not what it moved */
            const still = [ ...was.rects ].flatMap(([ id, rect ]) => {
              const now = is.rects.get(id);
              const [ from, to ] = [
                seenAt(rect, before.at),
                now && seenAt(now, after),
              ];

              return to &&
                isInWindow(from) &&
                !isPutElsewhere(was.file, is.file, id)
                ? [{ far: Math.hypot(to.x - from.x, to.y - from.y), id }]
                : [];
            });
            // an arrow by the first of its ends that holds
            const own = is.holds.flatMap((one) =>
              still.filter(
                ({ id }) => id === one && !isGrown(id, was.rects, is.rects),
              ),
            )[ 0 ];
            if (own && own.far + 2 < Math.max(...still.map(({ far }) => far)))
              held += 1;
            const least = Math.min(...still.map(({ far }) => far));
            if (still.length > 0)
              expect(own ? own.far : least, says).toBeLessThan(2);
          }
        }

        // nothing is left to come: the same drawing told again moves nothing
        expect(page.tell({ is: 'drawn' }).moves, says).toEqual([]);
      }
    }
    // the others went elsewhere on his screen, so there was something to hold
    expect(held).toBeGreaterThan(0);
  },
);

it.each(PARTS)(
  'a level he opens stays under his hand and comes into view, from walk %i',
  (from) => {
    let opened = 0;

    for (let seed = from; seed < from + WALKS; seed += 1) {
      const page = pageOf(seed);

      for (let step = 0; step < STEPS; step += 1) {
        const event = page.his();
        const { before, looking, moves } = page.tell(event);
        if (event.is !== 'opens' || looking.awake) continue;
        const [ was, is ] = [ before.scene, looking.scene ].map((scene) =>
          scene.rects.get(event.level),
        );
        if (!was || !is) continue;
        opened += 1;
        const jumped = moves.find(({ isGlide }) => !isGlide)?.view ?? before.at;
        const [ from, to ] = [ seenAt(was, before.at), seenAt(is, jumped) ];
        expect(Math.hypot(to.x - from.x, to.y - from.y)).toBeLessThan(2);
        expect(isInWindow(seenAt(is, looking.goal ?? jumped))).toBe(true);
      }
    }
    expect(opened).toBeGreaterThan(WALKS / 4);
  },
);

it('another drawing under the same name is looked at anew', () => {
  for (let seed = 0; seed < 100; seed += 1) {
    const page = pageOf(seed);
    page.tell(page.his());
    page.replace();
    const { looking } = page.tell({ is: 'drawn' });
    const view = looking.awake ? looking.before?.view : looking.goal;
    expect(looking.awake ? looking.before?.shown : looking.shown).toBe('all');
    expect(view && isInWindow(seenAt(looking.scene.all, view))).toBe(true);
  }
});

it('a board he lets go of gives his place back, as far as the edits moved it', () => {
  const page = pageOf(1);
  const { before } = page.tell({ is: 'zooms', isIn: true });
  const was = page.looking().goal;
  expect(was?.scale).toBeGreaterThan(before.at.scale);
  page.tell({
    board: { id: 'b1', sheet: { h: 300, w: 400, x: 0, y: 0 } },
    is:    'wakes',
  });
  page.tell({ is: 'leaves' });
  expect(page.looking()).toMatchObject({ goal: was, shown: 'place' });
});
