import { describe, expect, it } from 'vitest';

import { applyEdit, applyUndo, landingRound } from '../../layout/index.ts';
import { DIMA, isPlaced, placeOf } from '../../wire/index.ts';
import type { BlueprintPart } from '../../wire/index.ts';
import { shapeIn } from '@/blueprint/draw.ts';
import { drawnWith } from '@/blueprint/view.ts';
import type { Rect } from '@/geometry';

const box = (at: [number, number], more = {}): BlueprintPart => ({
  at,
  size: [ 240, 100 ],
  text: 'some words',
  ...more,
});
const level = { level: true, size: [ 240, 72 ] };
/** s3 is wide and s4 high once they are open, s2 is a plain section, and b9 lies over it on the desk */
const FILE = new Map<string, BlueprintPart>(
  Object.entries({
    a1: { from: 'b1', to: 'b5' },
    b1: box([ 0, 0 ]),
    b2: box([ 20, 60 ], { in: 's3' }),
    b3: box([ 900, 60 ], { in: 's3' }),
    b4: box([ 40, 80 ], { in: 's2' }),
    b5: box([ 760, 0 ]),
    b6: box([ 0, 300 ]),
    b7: box([ 20, 60 ], { in: 's4' }),
    b8: box([ 20, 700 ], { in: 's4' }),
    b9: box([ 620, 960 ]),
    s2: box([ 0, 700 ], { size: [ 600, 400 ], text: 'plain' }),
    s3: box([ 360, 0 ], level),
    s4: box([ 360, 300 ], level),
  }),
);
/** nothing of this may be seen to move but by this much, for the file has whole px */
const NEAR = 1;
const isNear = (one: Rect, other: Rect) =>
  ([ 'h', 'w', 'x', 'y' ] as const).every(
    (side) => Math.abs(one[ side ] - other[ side ]) <= NEAR,
  );

/** round these parts, with some air, as he sees them */
const drawRound = (levels: readonly string[], ids: readonly string[]) => {
  const open = new Set(levels);
  const drawn = drawnWith(FILE, open);
  const rects = ids.map((id) => drawn.rects.get(id) as Rect);
  const [ left, top ] = [
    Math.min(...rects.map(({ x }) => x)) - 40,
    Math.min(...rects.map(({ y }) => y)) - 60,
  ];
  const shape = shapeIn(drawn, FILE, open, {
    from: { x: left, y: top },
    id:   's9',
    to:   {
      x: Math.max(...rects.map(({ w, x }) => x + w)) + 40,
      y: Math.max(...rects.map(({ h, y }) => y + h)) + 40,
    },
  });
  if (!shape || shape.closed !== undefined) throw new Error('no shape');
  const { h, w, x, y } = shape.rect;
  const [ left0, top0 ] = shape.into ? [ shape.into.x, shape.into.y ] : [ 0, 0 ];
  const landing = landingRound(
    FILE,
    open,
    {
      at:      [ x - left0, y - top0 ],
      id:      's9',
      section: shape.in,
      size:    [ w, h ],
      takes:   shape.takes,
    },
    drawn.seen,
  );
  const made = applyEdit(
    FILE,
    {
      by:   DIMA,
      does: 'add',
      id:   'his',
      kind: 'section',
      part: {
        at:   landing.at,
        size: landing.size,
        text: 'page',
        ...(shape.in && { in: shape.in }),
      },
      takes: [ ...shape.takes ],
    },
    { section: 8 },
  );
  if ('refused' in made) throw new Error(made.refused);

  return { drawn, landing, made, open, shape };
};

describe('a section he draws round parts', () => {
  it.each([
    [ 'with no level open', [], [ 'b1', 'b6' ]],
    [ 'a closed level goes in as one part', [], [ 'b1', 's3', 'b5' ]],
    [ 'an open level goes in whole, and stays open', [ 's3' ], [ 's3', 'b5' ]],
    [ 'beside a level that makes the room between them', [ 's3' ], [ 's4', 'b6' ]],
    [ 'two open levels', [ 's3', 's4' ], [ 's3', 's4', 'b1' ]],
    [ 'one part right of an open level', [ 's3', 's4' ], [ 'b5' ]],
    [ 'a plain section with all it holds', [ 's4' ], [ 's2' ]],
  ] as const)(
    '%s: they are in it, and nothing in his window moves',
    (_, levels, ids) => {
      const { drawn, landing, made, open, shape } = drawRound(levels, ids);
      expect(shape.takes).toEqual(expect.arrayContaining([ ...ids ]));

      for (const id of shape.takes)
        expect(made.blueprint.get(id)).toMatchObject({ in: 's9' });
      const then = drawnWith(made.blueprint, open, landing.hold);
      expect(isNear(then.rects.get('s9') as Rect, shape.rect)).toBe(true);
      const isScaled = drawn.seen.times > 1;

      expect(
        [ ...drawn.rects ].filter(([ id, was ]) => {
          const is = then.rects.get(id) as Rect;

          // the desk alone draws a part larger while a level is open
          return !isNear(
            isScaled && shape.takes.includes(id)
              ? { ...is, h: was.h, w: was.w }
              : is,
            was,
          );
        }),
      ).toEqual([]);
    },
  );

  it.each([
    [[], [ 'b1', 's3', 'b5' ]],
    [[ 's3' ], [ 's3', 'b5' ]],
    [
      [ 's3', 's4' ],
      [ 's3', 's4', 'b1' ],
    ],
  ] as const)(
    'with the levels %j open and closed again, each stands in the section and where the file had it',
    (levels, ids) => {
      const { made, shape } = drawRound(levels, ids);
      const { rects } = drawnWith(made.blueprint, new Set());
      const around = rects.get('s9') as Rect;

      for (const id of shape.takes) {
        const { h, w, x, y } = rects.get(id) as Rect;
        expect([ x, y ]).toEqual(placeOf(FILE, id));
        expect(
          x >= around.x &&
            y >= around.y &&
            x + w <= around.x + around.w &&
            y + h <= around.y + around.h,
        ).toBe(true);
      }
    },
  );

  it('begun in a section it takes one from the desk too, where he sees it beside an open level', () => {
    const open = new Set([ 's3' ]);
    const drawn = drawnWith(FILE, open);
    const [ page, one ] = [ 's2', 'b9' ].map((id) => drawn.rects.get(id)) as [
      Rect,
      Rect,
    ];
    const shape = shapeIn(drawn, FILE, open, {
      from: { x: page.x + 500, y: one.y - 40 },
      id:   's9',
      to:   { x: one.x + one.w + 40, y: one.y + one.h + 40 },
    });
    if (!shape || shape.closed !== undefined) throw new Error('no shape');
    expect(shape).toMatchObject({ in: 's2', takes: [ 'b9' ] });
    const made = applyEdit(
      FILE,
      {
        by:    DIMA,
        does:  'add',
        id:    'his',
        kind:  'section',
        part:  { at: shape.at, in: 's2', size: [ 2000, 400 ], text: '' },
        takes: [ 'b9' ],
      },
      { section: 8 },
    );
    if ('refused' in made) throw new Error(made.refused);
    const { x, y } = drawnWith(made.blueprint, open, shape.hold).rects.get(
      'b9',
    ) as Rect;

    expect([ x, y ]).toEqual([ one.x, one.y ]);
  });

  it('one that is partly in it stays out, and so does what another section holds', () => {
    const open = new Set<string>();
    const drawn = drawnWith(FILE, open);
    const shape = shapeIn(drawn, FILE, open, {
      from: { x: -40, y: -40 },
      id:   's9',
      to:   { x: 500, y: 900 },
    });

    expect(shape).toMatchObject({ takes: [ 'b1', 'b6' ] });
  });

  it('a step back takes the section away, and each is where it was', () => {
    const { made } = drawRound([], [ 'b1', 'b6' ]);
    const back = applyUndo(made.blueprint, made.part, made.changes);
    if ('refused' in back) throw new Error(back.refused);

    expect(back.blueprint).toEqual(FILE);
  });

  it('takes none that went elsewhere before it landed, and an agent takes none by itself', () => {
    const add = {
      by:   DIMA,
      does: 'add',
      id:   'his',
      kind: 'section',
      part: { at: [ -40, -40 ], size: [ 400, 480 ], text: '' },
    } as const;
    const put = {
      ...add,
      part: { ...add.part, at: [ -40, -40 ], size: [ 400, 480 ] },
    };
    const moved = new Map(FILE)
      .set('b6', box([ -100, 300 ]))
      .set('b5', box([ 2000, 0 ]));
    const inIt = (edit: object) => {
      const made = applyEdit(moved, { ...put, ...edit } as never, {
        section: 8,
      });
      if ('refused' in made) throw new Error(made.refused);

      return [ ...made.blueprint ].flatMap(([ id, part ]) =>
        isPlaced(part) && part.in === 's9' ? [ id ] : [],
      );
    };

    expect(inIt({ takes: [ 'b1', 'b4', 'b5', 'b6', 's2', 'x', 'b1' ] })).toEqual([
      'b1',
    ]);
    expect(inIt({ by: 'clio' })).toEqual([]);
  });
});
