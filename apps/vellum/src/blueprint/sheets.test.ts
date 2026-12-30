import { describe, expect, it } from 'vitest';

import type { BlueprintPart } from '../../wire/index.ts';
import { copiedNow, HERE, pastedAt } from '@/blueprint/copies.ts';
import type { Copied, Spot } from '@/blueprint/copies.ts';
import { wayBetween } from '@/blueprint/draw-arrow.ts';
import { partsWithin } from '@/blueprint/draw.ts';
import { allBeside } from '@/blueprint/group.ts';
import { heldIn, NONE, sectionAt } from '@/blueprint/hand.ts';
import { arrowAt, chainOf, levelsOver, staysOpen } from '@/blueprint/place.ts';
import { sheetAt } from '@/blueprint/sheets.ts';
import { drawnWith } from '@/blueprint/view.ts';

const box = (at: [number, number], more = {}): BlueprintPart => ({
  at,
  size: [ 240, 72 ],
  text: 'some words',
  ...more,
});
const level = { level: true };
/** nine tiles; the fifth is a level and has one in it; arrows beside it, to it, into it and into the one in it */
const FILE = new Map<string, BlueprintPart>(
  Object.entries({
    a1:  { from: 'b1', text: '', to: 'b9' },
    a2:  { from: 'b4', text: 'direct', to: 's5' },
    a3:  { from: 'b4', text: 'into it', to: 'b11' },
    a4:  { from: 'b11', text: '', to: 'b12' },
    a5:  { from: 'b11', text: '', to: 'b21' },
    a6:  { from: 'b2', text: '', to: 'b8' },
    b1:  box([ 0, 0 ]),
    b11: box([ 40, 60 ], { in: 's5' }),
    b12: box([ 700, 60 ], { in: 's5' }),
    b2:  box([ 400, 0 ]),
    b21: box([ 40, 60 ], { in: 's6' }),
    b22: box([ 40, 600 ], { in: 's6' }),
    b3:  box([ 800, 0 ]),
    b4:  box([ 0, 200 ]),
    b7:  box([ 0, 400 ]),
    b8:  box([ 400, 400 ]),
    b9:  box([ 800, 400 ]),
    s3:  box([ 800, 200 ], level),
    s5:  box([ 400, 200 ], level),
    s6:  box([ 40, 300 ], { ...level, in: 's5' }),
  }),
);
const CLOSED = drawnWith(FILE, NONE);
const OUTER = [ 'b1', 'b2', 'b3', 'b4', 'b7', 'b8', 'b9', 's3' ];

describe.each([
  [ 'one level', [ 's5' ]],
  [ 'and the one in it', [ 's5', 's6' ]],
])('%s open', (_, open) => {
  const drawn = drawnWith(FILE, new Set(open));

  it('no part beside it goes elsewhere, and it begins where its tile stands', () => {
    for (const id of OUTER)
      expect(drawn.rects.get(id), id).toEqual(CLOSED.rects.get(id));
    const [ tile, is ] = [ CLOSED, drawn ].map(({ rects }) => rects.get('s5'));
    expect(is).toMatchObject({ x: tile?.x, y: tile?.y });
    expect(is?.w).toBeGreaterThan(900);
  });

  it('every arrow is drawn, and one beside it runs as it did', () => {
    expect([ ...drawn.routes.keys() ].toSorted()).toEqual([
      'a1',
      'a2',
      'a3',
      'a4',
      'a5',
      'a6',
    ]);

    for (const id of [ 'a1', 'a6' ])
      expect(drawn.routes.get(id), id).toEqual(CLOSED.routes.get(id));
    // closed it was one arrow with the one into it
    expect(drawn.routes.get('a2')?.corners).toEqual(
      CLOSED.routes.get(CLOSED.seen.drawnAs('a2'))?.corners,
    );
  });

  it('what he can take hold of is the innermost one and what stands in it', () => {
    expect(drawn.near.level).toBe(open.at(-1));
    expect([ ...drawn.near.rects.keys() ].toSorted()).toEqual(
      open.length > 1 ? [ 'b21', 'b22', 's6' ] : [ 'b11', 'b12', 's5', 's6' ],
    );
  });
});

it('an arrow lies on the sheet of the innermost level one of its ends stands in', () => {
  const file = new Map(FILE)
    .set('a7', { from: '40,80 in s5', text: '', to: '90,80 in s5' })
    .set('a8', { from: '40,80 in s6', text: '', to: 'b1' });
  const { sheetOf } = drawnWith(file, new Set([ 's6', 's5' ]));
  expect(
    [ 'a1', 'a2', 'a3', 'a4', 'a5', 'a7', 'a8', 's5', 's6', 'b22' ].map(sheetOf),
  ).toEqual([ 0, 0, 1, 1, 2, 1, 2, 1, 2, 2 ]);
});

it('what an open level covers takes nothing at that spot', () => {
  const drawn = drawnWith(FILE, new Set([ 's5' ]));
  // the closed level `s3` lies under it there
  const at = { x: 900, y: 230 };
  expect(sectionAt(CLOSED, NONE, at)).toBe('s3');
  expect(sectionAt(drawn, NONE, at)).toBe('s5');
  expect(sheetAt(drawn, at)).toBe(1);
  expect(sheetAt(drawn, { x: 10, y: 10 })).toBe(0);
});

it('a section he draws in an open level takes in nothing that the level covers', () => {
  const drawn = drawnWith(FILE, new Set([ 's5' ]));
  // round `s3` under it
  const round = { h: 100, w: 260, x: 790, y: 190 };
  expect(partsWithin(CLOSED, FILE, round, undefined)).toEqual([ 's3' ]);
  expect(partsWithin(drawn, FILE, round, 's5')).toEqual([]);
});

it('⌘A right after a level opened picks what stands in it', () => {
  expect(allBeside(drawnWith(FILE, new Set([ 's5' ])), FILE)).toEqual([
    'b11',
    'b12',
    's6',
  ]);
});

it('an arrow he draws in an open level runs straight over what the level covers', () => {
  const file = new Map(FILE).set('b5', box([ 800, 260 ]));
  const way = wayBetween(drawnWith(file, new Set([ 's5' ])), {
    from: 'b11',
    to:   'b12',
  });
  expect(way?.corners).toHaveLength(2);
});

it.each([
  [ 'three beside each other, the last one stays', [ 's3', 's5' ], [ 's5' ]],
  [ 'one in the other, both', [ 's5', 's6' ], [ 's5', 's6' ]],
  [ 'the last one stands in an earlier one', [ 's5', 's3', 's6' ], [ 's5', 's6' ]],
  [ 'none', [], []],
])('of the open ones %s', (_, ids, left) => {
  expect(chainOf(FILE, ids)).toEqual(left);
});

it('a tab leads from the open level to no arrow that lies under it', () => {
  const drawn = drawnWith(FILE, new Set([ 's5' ]));
  expect(arrowAt(CLOSED.parts, CLOSED.near.routes, 's5')).toBe('a2');
  expect(arrowAt(drawn.parts, drawn.near.routes, 's5')).toBeUndefined();
  expect(arrowAt(drawn.parts, drawn.near.routes, 'b11')).toBe('a4');
});

it.each([
  [ 'one that stands in it', { part: 'b11' }, true ],
  [ 'one beside it', { part: 'b1' }, false ],
  [ 'a spot on the desk', { at: [ 5, 5 ] as [number, number] }, false ],
  [ 'one a step back took out of the drawing', { part: 'b99' }, true ],
  [ 'nothing', undefined, true ],
])('the path leads to %s: the level stays open, %s', (_, target, isOpen) => {
  expect(staysOpen(FILE, 's5', target)).toBe(isOpen);
});

it.each([
  [ 'the desk', -400, 0 ],
  [ 'a closed level it covers', 460, -120 ],
])('by keys a part goes out of the open level onto no %s', (_, x, y) => {
  const open = new Set([ 's5' ]);
  const drawn = drawnWith(FILE, open);
  const rect = drawn.rects.get('b11');
  if (!rect) throw new Error('b11 is not drawn');
  const held = heldIn(drawn, FILE, open, {
    corner:  { x: rect.x + x, y: rect.y + y },
    drawing: 0,
    id:      'b11',
  });
  expect(held?.in).toBe('s5');
});

describe('what he copied on the desk, pasted once a level is open', () => {
  const what = copiedNow(CLOSED, FILE, [ 'b1' ]) as Copied;
  const drawn = drawnWith(FILE, new Set([ 's5' ]));
  const beside: Spot = { by: { x: 20, y: 20 }, into: undefined };
  const sight = { h: 900, w: 1440, x: -100, y: -100 };

  it.each([
    [ 'a copy, his mouse at rest', beside, undefined, sight ],
    [ 'a copy, his mouse over the veil', beside, { x: 10, y: 10 }, sight ],
    [ 'what he cut', HERE, undefined, sight ],
    [
      'with the level out of his sight',
      beside,
      undefined,
      { ...sight, x: -9000 },
    ],
  ])('goes into that level: %s', (_, resting, mouse, seen) => {
    expect(
      pastedAt(drawn, FILE, new Set([ 's5' ]), what, {
        mouse,
        resting,
        sight: seen,
      }),
    ).toMatchObject({ into: 's5' });
  });

  it('a copy of the open level itself still stands beside it', () => {
    const own = copiedNow(drawn, FILE, [ 's5' ]) as Copied;
    expect(
      pastedAt(drawn, FILE, new Set([ 's5' ]), own, {
        mouse:   undefined,
        resting: beside,
        sight,
      }),
    ).toEqual(beside);
  });
});

it('a page a closed level stands on stays a ground once that opens', () => {
  const file = new Map(FILE).set('b30', {
    ...box([ 380, 180 ]),
    size: [ 300, 110 ],
  } as BlueprintPart);
  expect(drawnWith(file, NONE).grounds).toContain('b30');
  expect(drawnWith(file, new Set([ 's5' ])).grounds).toContain('b30');
});

it.each([
  [ 'out of it onto the desk', [ 's5' ], [{ id: 'b11', in: null }], [ 's5' ]],
  [ 'within it', [ 's5' ], [{ id: 'b11', in: 's5' }], []],
  [ 'the open level itself', [ 's5' ], [{ id: 's5', in: null }], []],
  [ 'an open level in its own', [ 's5', 's6' ], [{ id: 's6', in: 's5' }], []],
  [
    'the outer one with one open in it',
    [ 's5', 's6' ],
    [{ id: 's5', in: null }],
    [],
  ],
  [ 'out of the inner one', [ 's5', 's6' ], [{ id: 'b21', in: 's5' }], [ 's6' ]],
  [
    'several, one of them out',
    [ 's5' ],
    [
      { id: 'b11', in: 's5' },
      { id: 'b12', in: null },
    ],
    [ 's5' ],
  ],
])('he puts a part %s: what lay over it closes', (_, open, moves, over) => {
  expect(levelsOver(FILE, new Set(open), moves)).toEqual(over);
});

it.each([
  [ 'out of the open level go out together', { x: 10, y: 10 }, null ],
  [ 'to its edge stay in it together', { x: 420, y: 500 }, 's5' ],
])('several he drags %s', (_, mouse, into) => {
  const open = new Set([ 's5' ]);
  const drawn = drawnWith(FILE, open);
  const rect = drawn.rects.get('b12');
  if (!rect) throw new Error('b12 is not drawn');
  const held = heldIn(drawn, FILE, open, {
    // the other one's middle comes out of the level, wherever his mouse is
    corner:  { x: rect.x - 700, y: rect.y },
    drawing: 0,
    id:      'b12',
    mouse,
    others:  [ 'b11' ],
  });
  expect([ held?.in, held?.others?.[ 0 ]?.in ]).toEqual([ into, into ]);
});

/** a plain section left of the level, one that lies under it, and the closed `s3` */
const WITH_SECTIONS = new Map(FILE)
  .set('s8', { ...box([ 300, 180 ]), size: [ 95, 200 ] } as BlueprintPart)
  .set('s9', { ...box([ 1000, 180 ]), size: [ 260, 260 ] } as BlueprintPart);

it.each([
  [ 'over the desk', FILE, 'b12', [ null, null ]],
  [ 'over a section', WITH_SECTIONS, 'b12', [ 's8', 's9' ]],
  [
    'over a section, the other one over the desk',
    new Map(WITH_SECTIONS).set('s9', box([ 0, 900 ])),
    'b12',
    [ 's8', null ],
  ],
])(
  'one still over the open level goes out with the one he drags %s',
  (_, file, id, into) => {
    const open = new Set([ 's5' ]);
    const drawn = drawnWith(file, open);
    const rect = drawn.rects.get('b11');
    if (!rect) throw new Error('b11 is not drawn');
    const held = heldIn(drawn, file, open, {
      corner:  { x: rect.x - 60, y: rect.y },
      drawing: 0,
      id:      'b11',
      mouse:   { x: 390, y: rect.y + 10 },
      others:  [ id ],
    });
    const [ other ] = held?.others ?? [];
    expect([ held?.in, other?.in ]).toEqual(into);
    // where he sees it as he lets go
    const around = drawn.rects.get(other?.in ?? '')?.x ?? 0;
    expect(other?.at[ 0 ]).toBe((drawn.rects.get(id)?.x ?? 0) - 60 - around);
  },
);

describe('an arrow out of an open level to a part that lies under it', () => {
  const under = (more: Record<string, BlueprintPart>, open = [ 's5' ]) => {
    const drawn = drawnWith(
      new Map([ ...FILE, ...Object.entries(more) ]),
      new Set(open),
    );
    const level = drawn.rects.get('s5');
    const end = drawn.routes.get('a7')?.corners.at(-1);
    if (!level || !end) throw new Error('no level, or no arrow');
    const isIn =
      end.x > level.x &&
      end.x < level.x + level.w &&
      end.y > level.y &&
      end.y < level.y + level.h;

    return { drawn, end, isIn, level };
  };

  it('one that shows in part is reached where it shows', () => {
    const { drawn, end, isIn } = under({
      a7: { from: 'b11', text: '', to: 'b2' },
      b2: box([ 400, 170 ]),
    });
    const part = drawn.rects.get('b2');
    expect(isIn).toBe(false);
    expect(end.y).toBeLessThanOrEqual(200);
    expect(end.y).toBeGreaterThanOrEqual(part?.y ?? 0);
  });

  it('one that is covered whole is pointed at from the edge of the level', () => {
    const { end, isIn, level } = under({
      a7: { from: 'b11', text: '', to: 's3' },
    });
    expect(isIn).toBe(false);
    expect(
      Math.min(
        Math.abs(end.x - level.x),
        Math.abs(end.x - level.x - level.w),
        Math.abs(end.y - level.y),
        Math.abs(end.y - level.y - level.h),
      ),
    ).toBeLessThanOrEqual(8);
  });

  it('from the innermost level it goes out of both', () => {
    const { isIn } = under({ a7: { from: 'b21', text: '', to: 's3' } }, [
      's5',
      's6',
    ]);
    expect(isIn).toBe(false);
  });

  it('one that shows only beside the outer of two is reached there', () => {
    // it shows by 20 px at the left of the outer one, and by more beside the inner one, where the outer covers it
    const { drawn, end } = under(
      {
        a7: { from: 'b21', text: '', to: 'b4' },
        b4: { ...box([ 380, 520 ]), size: [ 900, 72 ] },
      },
      [ 's5', 's6' ],
    );
    const [ level, part ] = [ drawn.rects.get('s5'), drawn.rects.get('b4') ];
    expect(end.x).toBeLessThanOrEqual(level?.x ?? 0);
    expect(end.x).toBeGreaterThanOrEqual(part?.x ?? 0);
  });

  it('one beside the level is reached where it stands', () => {
    const { drawn, end } = under({ a7: { from: 'b11', text: '', to: 'b1' } });
    const part = drawn.rects.get('b1');
    expect(part).toBeDefined();
    if (!part) return;
    expect(end.x).toBeLessThanOrEqual(part.x + part.w);
    expect(end.y).toBeLessThanOrEqual(part.y + part.h);
  });
});
