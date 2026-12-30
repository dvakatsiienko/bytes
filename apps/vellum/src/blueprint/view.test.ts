import { expect, it, vi } from 'vitest';

import { randomFrom } from '../../layout/random.ts';
import type { BlueprintPart, BlueprintSpot, Placed } from '../../wire/index.ts';
import { keepPlace, takePlace } from '@/blueprint/kept-place.ts';
import type { Parts } from '@/blueprint/place.ts';
import { isGrown, isPutElsewhere } from '@/blueprint/place.ts';
import type { Looking, Scene, ViewEvent } from '@/blueprint/view.ts';
import {
  drawnWith,
  firstLook,
  holdsOf,
  lookAfter,
  lookBack,
  targetIn,
} from '@/blueprint/view.ts';
import type { Rect, Size, View } from '@/geometry';
import { fillView, frameDrawing } from '@/geometry';

// no page is loaded here; this one came back
vi.mock('@/nav', () => ({ isSeenBefore: () => true }));

/** a thousand walks in all, in parts that each end soon on a full mac too */
const WALKS = 50;
const PARTS = Array.from({ length: 20 }, (_, index) => index * WALKS);
const STEPS = 12;
const SIZE = { h: 900, w: 1440 };
const CARD_PX = 336;

const box = (at: [number, number], more = {}): BlueprintPart => ({
  at,
  size: [ 120, 52 ],
  text: 'words',
  ...more,
});
/** two levels, a level in a level, a plain section, and boxes in and beside them */
const drawing = (off: number): Record<string, BlueprintPart> => ({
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
  let spot: BlueprintSpot | undefined;
  let number = 1;
  let isCovered = false;
  let size = SIZE;
  const sceneNow = (): Scene => {
    const made = drawnWith(file, open);
    const free = isCovered ? { ...size, w: size.w - CARD_PX } : size;

    return {
      all:     made.all,
      drawing: number,
      file,
      free,
      hasOpen: open.size > 0,
      holds:   holdsOf(file, made.seen, spot),
      rects:   made.rects,
      size,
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

    switch (random(13)) {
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
        return { screen: { id: 'b1', sheet }, is: 'wakes' };
      case 7:
        return { is: 'leaves' };
      case 8:
        at = { scale: 0.3 + random(20) / 10, x: random(900), y: random(700) };

        return { is: 'moves' };
      case 9:
        size = oneOf([ SIZE, { h: 700, w: 900 }, { h: 1000, w: 1900 }]);

        return { is: 'sizes' };
      case 10:
        return { is: 'presses' };
      default:
        spot =
          random(4) === 0
            ? // on the empty desk beside the drawing too
              { at: [ random(2400) - 900, random(1500) - 500 ] }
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
const isInWindow = ({ h, w, x, y }: Rect, size: Size = SIZE) =>
  x < size.w && x + w > 0 && y < size.h && y + h > 0;

it('leaves a piece of a large section in his window where he put it, and shows its top once he comes back to it', () => {
  const file = new Map<string, BlueprintPart>([
    [ 's1', box([ 0, 0 ], { size: [ 5000, 5000 ] }) ],
  ]);
  const made = drawnWith(file, new Set());
  const scene: Scene = {
    all:     made.all,
    drawing: 1,
    file,
    free:    SIZE,
    hasOpen: false,
    holds:   [],
    rects:   made.rects,
    size:    SIZE,
    target:  targetIn(made, { part: 's1' }, SIZE),
  };
  const at = { scale: 1, x: -2000, y: -2000 };
  const looking = { ...firstLook(scene, true).looking, goal: at };
  const shows = { is: 'shows', isInPlace: true } as const;
  const put = lookAfter(looking, { ...shows, isPut: true }, scene, at);
  expect(put.moves).toEqual([]);
  expect(lookAfter(put.looking, { is: 'sizes' }, scene, at).moves).toEqual([]);
  const [ back ] = lookAfter(put.looking, shows, scene, at).moves;
  expect(back?.view.x).toBeGreaterThan(0);
});

it.each([
  [{ h: 900, w: 1440 }],
  [{ h: 1050, w: 1920 }],
  [{ h: 1300, w: 2560 }],
])('a drawing of a few parts opens at 100 %%, in the middle of %o', (size) => {
  const file = new Map([
    [ 'b1', box([ 900, 40 ]) ],
    [ 'b2', box([ 1200, 300 ]) ],
  ]);
  const { all, rects } = drawnWith(file, new Set());
  const { view } = firstLook(
    {
      all,
      drawing: 0,
      file,
      free:    size,
      hasOpen: false,
      holds:   [],
      rects,
      size,
    },
    false,
  );
  const { h, w, x, y } = seenAt(all, view);
  expect([ view.scale, x - (size.w - x - w), y - (size.h - y - h) ]).toEqual([
    1, 0, 0,
  ]);
});

it('a place he found himself stays in another window, but never with nothing of the drawing in it', () => {
  const file = new Map([[ 'b1', box([ 900, 0 ]) ]]);
  const made = drawnWith(file, new Set());
  const sceneIn = (size: Size): Scene => ({
    all:     made.all,
    drawing: 0,
    file,
    free:    size,
    hasOpen: false,
    holds:   [],
    rects:   made.rects,
    size,
  });
  const at = { scale: 1, x: 0, y: 0 };
  const looking = {
    ...firstLook(sceneIn(SIZE), false).looking,
    goal:  undefined,
    shown: 'place' as const,
  };
  const after = (size: Size) =>
    lookAfter(looking, { is: 'sizes' }, sceneIn(size), at).moves;
  expect(after({ h: 700, w: 1000 })).toEqual([]);
  const [ whole ] = after({ h: 844, w: 390 });
  expect(900 * (whole?.view.scale ?? 0) + (whole?.view.x ?? 0)).toBeLessThan(
    390,
  );
});

it('a page that comes back shows his place, whatever its path leads to, and goes on from there', () => {
  const page = pageOf(3);
  const { scene } = page.looking();
  const target = { least: 0.8, rect: { h: 52, w: 120, x: 9000, y: 9000 } };
  const view = { scale: 0.4, x: 60, y: 90 };
  const back = lookBack({ ...scene, target }, { shown: 'place', view });
  if (!back) throw new Error('nothing came back');
  const led = { is: 'shows', isInPlace: false } as const;
  const first = lookAfter(back.looking, led, { ...scene, target }, view);
  expect(first.moves).toEqual([]);
  // the next link he follows moves it as ever
  expect(
    lookAfter(first.looking, led, { ...scene, target }, view).moves,
  ).toHaveLength(1);
  // a place with nothing of the drawing in it is none
  expect(
    lookBack(scene, { shown: 'place', view: { scale: 1, x: 90_000, y: 0 } }),
  ).toBe(undefined);
});

it('a page that comes back shows the whole again though a part is picked, and leaves a part he let go of where it is', () => {
  const page = pageOf(3);
  const { scene } = page.looking();
  const target = { least: 1, rect: { h: 9000, w: 9000, x: 0, y: 0 } };
  const view = { scale: 1, x: -40, y: -40 };
  const led = { is: 'shows', isInPlace: false } as const;
  const texts = new Map<string, string>();
  vi.stubGlobal('sessionStorage', {
    getItem:    (key: string) => texts.get(key) ?? null,
    removeItem: (key: string) => texts.delete(key),
    setItem:    (key: string, text: string) => texts.set(key, text),
  });
  vi.stubGlobal('location', { pathname: '/blueprint/shop/b2' });
  // through what the page keeps of it as it goes
  const backWith = (was: Pick<Looking, 'isPut' | 'shown'> & { view: View }) => {
    keepPlace('shop', { ...page.looking(), ...was }, was.view);
    const back = lookBack(
      { ...scene, target },
      takePlace('shop', scene.drawing),
    );
    expect(takePlace('shop', scene.drawing)).toBeUndefined();
    if (!back) throw new Error('nothing came back');
    const { looking } = lookAfter(
      back.looking,
      led,
      { ...scene, target },
      view,
    );

    return { ...back, looking };
  };
  const whole = backWith({ shown: 'all', view });
  expect(whole.view).toEqual(firstLook(scene, false).view);
  expect(whole.looking.shown).toBe('all');
  const put = backWith({ isPut: true, shown: 'part', view });
  expect(
    lookAfter(put.looking, { is: 'sizes' }, { ...scene, target }, view).moves,
  ).toEqual([]);
});

it('holds an arrow by the closed levels it runs between', () => {
  const level = { level: true, size: [ 240, 72 ] };
  const file = new Map<string, BlueprintPart>(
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
  // the level grows over it, and moves nothing
  expect(is).toEqual(was);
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
                isInWindow(from, was.size) &&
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
            // with one level larger or smaller nothing beside it goes elsewhere in his window
            expect(
              Math.max(0, ...still.map(({ far }) => far)),
              says,
            ).toBeLessThan(2);
            held += still.length;
            const least = Math.min(...still.map(({ far }) => far));
            if (still.length > 0)
              expect(own ? own.far : least, says).toBeLessThan(2);
          }
        }

        // nothing is left to come: the same drawing told again moves nothing
        expect(page.tell({ is: 'drawn' }).moves, says).toEqual([]);
      }
    }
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
        // all of it, beside the card too
        const { h, w, x, y } = seenAt(is, looking.goal ?? jumped);
        const { free } = looking.scene;
        expect(
          Math.min(x, y, free.w - x - w, free.h - y - h),
          `walk ${ seed }, step ${ step }`,
        ).toBeGreaterThanOrEqual(0);
      }
    }
    expect(opened).toBeGreaterThan(WALKS / 8);
  },
);

it.each([ 0, 250, 500, 750 ])(
  'each event of his ends where it says, from walk %i',
  (from) => {
    const seen = new Set<string>();

    for (let seed = from; seed < from + 250; seed += 1) {
      const page = pageOf(seed);

      for (let step = 0; step < STEPS; step += 1) {
        const was = page.looking();
        const event = page.his();
        const { before, looking, moves } = page.tell(event);
        const says = `walk ${ seed }, step ${ step }, ${ event.is }`;
        const { all, free, target } = looking.scene;
        const at = looking.goal ?? before.at;
        const isWhole = looking.shown === 'all' && at;
        const saw = (what: string) => seen.add(`${ event.is }, ${ what }`);
        const seesTarget = () => {
          if (!target) return;
          saw('part');
          expect(isInWindow(seenAt(target.rect, at), free), says).toBe(true);
          // large enough to be read, but for a press on the drawing, which leaves his zoom
          if (!looking.isInPlace)
            expect(at.scale, says).toBeGreaterThanOrEqual(target.least);
        };

        switch (event.is) {
          case 'presses':
            saw('any');
            expect(looking, says).toEqual({
              ...was,
              goal:  undefined,
              scene: looking.scene,
            });
            expect(moves, says).toEqual([]);
            break;
          case 'shows':
            if (target) expect(looking.isInPlace, says).toBe(event.isInPlace);
            seesTarget();
            break;
          case 'covers':
          case 'sizes':
            if (
              event.is === 'covers' &&
              !event.isCovered &&
              was.shown === 'part'
            )
              // the card goes, and what he saw beside it stays there
              expect(moves, says).toEqual([]);
            else if (was.shown === 'part') seesTarget();
            else if (isWhole) {
              // the card that comes stands over the whole
              if (event.is === 'covers' && event.isCovered) break;
              saw('all');
              expect(at, says).toEqual(frameDrawing(all, free));
            } else if (
              was.shown === 'awake' &&
              was.awake &&
              event.is === 'sizes'
            ) {
              saw('awake');
              expect(at, says).toEqual(fillView(was.awake.sheet, free));
            } else {
              saw('place');
              expect(moves, says).toEqual([]);
            }
            break;
          case 'leaves':
            expect(looking.awake, says).toBeUndefined();
            if (was.shown !== 'awake' || !was.before) {
              saw('place');
              expect(moves, says).toEqual([]);
              break;
            }
            expect(looking.shown, says).toBe(was.before.shown);
            if (was.before.shown === 'part') seesTarget();
            else {
              saw(was.before.shown);
              expect(at, says).toEqual(
                was.before.shown === 'all'
                  ? frameDrawing(all, free)
                  : was.before.view,
              );
            }
            break;
          default:
        }
      }
    }
    expect([ ...seen ].toSorted()).toEqual([
      'covers, all',
      'covers, part',
      'covers, place',
      'leaves, all',
      'leaves, part',
      'leaves, place',
      'presses, any',
      'shows, part',
      'sizes, all',
      'sizes, awake',
      'sizes, part',
      'sizes, place',
    ]);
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
    expect(
      view && isInWindow(seenAt(looking.scene.all, view), looking.scene.size),
    ).toBe(true);
  }
});

it('a screen he lets go of gives his place back, as far as the edits moved it', () => {
  const page = pageOf(1);
  const { before } = page.tell({ is: 'zooms', isIn: true });
  const was = page.looking().goal;
  expect(was?.scale).toBeGreaterThan(before.at.scale);
  page.tell({
    screen: { id: 'b1', sheet: { h: 300, w: 400, x: 0, y: 0 } },
    is:     'wakes',
  });
  page.tell({ is: 'leaves' });
  expect(page.looking()).toMatchObject({ goal: was, shown: 'place' });
});
