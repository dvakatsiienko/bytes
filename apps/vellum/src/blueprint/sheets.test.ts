import { describe, expect, it } from 'vitest';

import type { BlueprintPart } from '../../wire/index.ts';
import { wayBetween } from '@/blueprint/draw-arrow.ts';
import { partsWithin } from '@/blueprint/draw.ts';
import { allBeside } from '@/blueprint/group.ts';
import { NONE, sectionAt } from '@/blueprint/hand.ts';
import { chainOf } from '@/blueprint/place.ts';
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
  const { sheetOf } = drawnWith(FILE, new Set([ 's6', 's5' ]));
  expect(
    [ 'a1', 'a2', 'a3', 'a4', 'a5', 's5', 's6', 'b22' ].map(sheetOf),
  ).toEqual([ 0, 0, 1, 1, 2, 1, 2, 2 ]);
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
