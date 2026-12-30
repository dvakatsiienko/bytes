import { expect, it } from 'vitest';

import { readBlueprint, textOf } from '../server/blueprint/blueprint-file.ts';
import { DIMA, leansOn } from '../wire/index.ts';
import type { BlueprintPart } from '../wire/index.ts';
import { endRect, rectsOf } from './arrows.ts';
import { faultsOf } from './check.ts';
import { copyOf } from './copy.ts';
import { drawParts } from './draw-parts.ts';
import { applyEdit, applyUndo, looseArrows } from './edit.ts';
import type { NewWork } from './edit.ts';
import { levelsFor, seenWith } from './levels.ts';
import { outlineOf } from './outline.ts';
import { partLine } from './part-line.ts';
import { routesOf } from './routes.ts';

type Parts = ReadonlyMap<string, BlueprintPart>;

/** `s1` is a level with `b1` and `b2` in it, `b3` stands beside it, and `s2` is a plain section with `b4` */
const drawn = (() => {
  const made = drawParts(`level home: home
  box one: one
  box two: two
box out: out
section plain: plain
  box four: four`);
  if ('refused' in made) throw new Error(made.refused);

  return made.blueprint;
})();
const highest = { arrow: 90, box: 90, section: 90 };
const tried = (blueprint: Parts, edit: object) =>
  applyEdit(blueprint, { by: DIMA, id: 'one', ...edit } as NewWork, highest);
const edited = (blueprint: Parts, edit: object) => {
  const made = tried(blueprint, edit);
  if ('refused' in made) throw new Error(made.refused);

  return made;
};
const withArrow = (from: string, to: string, more: object = {}) =>
  edited(drawn, { does: 'add', kind: 'arrow', part: { from, to, ...more } });
const endOf = (blueprint: Parts, id = 'a91') => {
  const part = blueprint.get(id);

  return part && 'to' in part ? part.to : undefined;
};

it('stands in the file as one word, in version 5 alone, and goes back to the older one once it is joined', () => {
  const { blueprint } = withArrow('b3', '40,80 in s2');
  const text = textOf(blueprint);
  expect(text).toContain('"a91": {"from":"b3","to":"40,80 in s2"}');
  expect(text).toContain('"version": 5');
  expect(readBlueprint(text)).toEqual({ blueprint, is: 'good' });
  const joined = edited(blueprint, {
    by:   'codie',
    does: 'change',
    part: 'a91',
    set:  { to: 'b4' },
  });
  expect(textOf(joined.blueprint)).toContain('"version": 2');
  const coloured = edited(joined.blueprint, {
    does: 'change',
    part: 'b3',
    set:  { colour: 'red' },
  });
  expect(textOf(coloured.blueprint)).toContain('"version": 4');
});

it.each([
  [ '"to":"40,80 in b1"', 'is no spot to end on' ],
  [ '"to":"4.5,80"', 'is no spot to end on' ],
  [ '"to":"home"', 'is no part id' ],
  [ '"to":"40,80","toAt":"top 50"', 'where there is none' ],
])('a file with %s is refused by its line', (end, why) => {
  const read = readBlueprint(
    `{\n"a1": {"from":"b1",${ end }},\n"version": 5\n}\n`,
  );
  expect(read).toMatchObject({ is: 'broken' });
  expect('why' in read && read.why).toMatch(/^line 2: a1/u);
  expect('why' in read && read.why).toContain(why);
});

it('is told as going nowhere yet, is drawn, and no check calls it a fault, over a part or a pixel from its own', () => {
  const rects = rectsOf(drawn);
  const four = rects.get('b4');
  const [ x, y ] = [ (four?.x ?? 0) + 10, (four?.y ?? 0) + 10 ];

  for (const to of [ '40,80 in s2', `${ x },${ y }` ]) {
    const { blueprint } = withArrow('b3', to);
    expect(partLine(blueprint, 'a91')).toContain(`→ ${ to } (goes nowhere yet)`);
    expect(looseArrows(blueprint)).toEqual([]);
    expect(
      faultsOf(blueprint).filter(({ parts }) => parts[ 0 ] === 'a91'),
    ).toEqual([]);
    const spot = endRect(rects, to);
    expect(routesOf(blueprint).get('a91')?.corners.at(-1)).toEqual({
      x: spot?.x,
      y: spot?.y,
    });
  }
});

it('runs straight to a spot nearly level with the middle of its part, and stops right on it', () => {
  const made = drawParts('box out: out');
  if ('refused' in made) throw new Error(made.refused);
  const { h = 0 } = rectsOf(made.blueprint).get('b1') ?? {};
  const { blueprint } = edited(made.blueprint, {
    does: 'add',
    kind: 'arrow',
    part: { from: 'b1', to: `900,${ h / 2 + 1 }` },
  });
  const { corners = [] } = routesOf(blueprint).get('a91') ?? {};
  expect(corners).toHaveLength(2);
  expect(corners.at(-1)).toEqual({ x: 900, y: h / 2 + 1 });
});

it('an agent draws none, and joins or words one that is there', () => {
  const asked = { by: 'codie', does: 'add', kind: 'arrow' };
  expect(
    tried(drawn, { ...asked, part: { from: 'b3', to: '40,80' } }),
  ).toMatchObject({ refused: expect.stringContaining('40,80 is no part') });
  const { blueprint } = withArrow('b3', '40,80');
  const change = { by: 'codie', does: 'change', part: 'a91' };
  expect(tried(blueprint, { ...change, set: { to: '50,80' } })).toHaveProperty(
    'refused',
  );
  expect(
    endOf(edited(blueprint, { ...change, set: { text: 'later' } }).blueprint),
  ).toBe('40,80');
  expect(
    endOf(edited(blueprint, { ...change, set: { to: 'b1' } }).blueprint),
  ).toBe('b1');
});

it('a place on its old part goes with that part, and a spot has none', () => {
  const { blueprint } = withArrow('b3', 'b4', { toAt: 'top 50' });
  const loose = edited(blueprint, {
    does: 'change',
    part: 'a91',
    set:  { to: '40,80' },
  });
  expect(loose.blueprint.get('a91')).toEqual({ from: 'b3', to: '40,80' });
  expect(
    tried(drawn, {
      does: 'add',
      kind: 'arrow',
      part: { from: 'b3', to: '40,80', toAt: 'top 50' },
    }),
  ).toHaveProperty('refused');
});

it('goes with its section, comes back with it, and none is left on one that is gone', () => {
  const { blueprint } = withArrow('b3', '40,80 in s2');
  const gone = edited(blueprint, { does: 'delete', part: 's2' });
  expect([ ...gone.blueprint.keys() ]).not.toContain('a91');
  const back = applyUndo(gone.blueprint, 's2', gone.changes);
  expect('blueprint' in back && back.blueprint.get('a91')).toEqual(
    blueprint.get('a91'),
  );
  // the section would go from under it
  const fresh = edited(drawn, {
    does: 'add',
    kind: 'section',
    part: { at: [ 0, 5000 ], text: 'new' },
  });
  const on = edited(fresh.blueprint, {
    does: 'add',
    kind: 'arrow',
    part: { from: 'b3', to: `5,5 in ${ fresh.part }` },
  });
  expect(applyUndo(on.blueprint, fresh.part, fresh.changes)).toMatchObject({
    refused: expect.stringContaining(`ends on ${ fresh.part }`),
  });
  expect(
    tried(drawn, {
      does: 'add',
      kind: 'arrow',
      part: { from: 'b3', to: '40,80 in s9' },
    }),
  ).toEqual({ refused: 'there is no s9' });
});

it('stands still while its section grows by its left and top, and through the undo of that', () => {
  const { blueprint } = withArrow('b3', '40,80 in s2');
  const [ w, h ] = (blueprint.get('s2') as { size: [number, number] }).size;
  const spotIn = (parts: Parts) => endRect(rectsOf(parts), endOf(parts) ?? '');
  const larger = edited(blueprint, {
    does: 'resize',
    part: 's2',
    side: 'nw',
    size: [ w + 30, h + 50 ],
  });
  expect(endOf(larger.blueprint)).toBe('70,130 in s2');
  expect(spotIn(larger.blueprint)).toEqual(spotIn(blueprint));
  const back = applyUndo(larger.blueprint, 's2', larger.changes);
  expect('blueprint' in back && back.blueprint).toEqual(blueprint);
});

it('a tidy leaves it where he put it, and is not stopped by it', () => {
  const { blueprint } = withArrow('b3', '40,80 in s2');
  expect(
    edited(blueprint, { by: 'codie', does: 'tidy' }).blueprint.get('a91'),
  ).toEqual(blueprint.get('a91'));
});

it('is away with a closed level, and is seen in it once that is open', () => {
  const inside = withArrow('b1', '400,300 in s1').blueprint;
  expect(levelsFor(inside, 'a91')).toEqual([ 's1', 's1' ]);
  expect(seenWith(inside, new Set()).parts.has('a91')).toBe(false);
  const open = seenWith(inside, new Set([ 's1' ]));
  const [ x, y ] = open.seenAt('s1', [ 400, 300 ]);
  expect(endOf(open.parts)).toBe(`${ Math.round(x) },${ Math.round(y) } in s1`);

  // from outside it ends on the tile
  const across = withArrow('b3', '400,300 in s1').blueprint;
  expect(endOf(seenWith(across, new Set()).parts)).toBe('s1');
});

it('two that end on one tile are one, and two on one spot of the desk stay two', () => {
  const two = (to: string, other: string) =>
    edited(withArrow('b3', to).blueprint, {
      does: 'add',
      kind: 'arrow',
      part: { from: 'b3', to: other },
    }).blueprint;
  expect(
    seenWith(two('9,9 in s1', '40,40 in s1'), new Set()).bundles.get('a91'),
  ).toHaveLength(2);
  expect(seenWith(two('900,9', '900,9'), new Set([ 's1' ])).bundles.size).toBe(0);
});

it('the outline of a level draws the ones that begin and end in it', () => {
  const count = (blueprint: Parts) => outlineOf(blueprint, 's1').ways.length;
  expect(count(withArrow('b1', '400,300 in s1').blueprint)).toBe(1);
  expect(count(withArrow('b1', '400,300').blueprint)).toBe(0);
});

it('a copy takes it along, as far from the copied part as it was', () => {
  const rects = rectsOf(drawn);
  const { x, y } = rects.get('b3') ?? { x: 0, y: 0 };
  const { blueprint } = withArrow('b3', `${ x + 300 },${ y + 20 }`);
  const made = edited(blueprint, {
    does:  'copy',
    parts: copyOf(blueprint, [ 'b3' ]),
    roots: [{ at: [ 4000, 4000 ], id: 'b3', in: null }],
  });
  expect(made.blueprint.get('a92')).toEqual({ from: 'b91', to: '4300,4020' });
  // one that stands in the copied section keeps its spot there
  const inside = withArrow('b4', '40,80 in s2').blueprint;
  const whole = edited(inside, {
    does:  'copy',
    parts: copyOf(inside, [ 's2' ]),
    roots: [{ at: [ 4000, 4000 ], id: 's2', in: null }],
  });
  expect(endOf(whole.blueprint, 'a92')).toBe('40,80 in s91');
});

it.each([
  [ 'out of its section', 'b4', '40,80 in s2', null, 0 ],
  [ 'on the desk, with that end in a section', 'b3', '40,80 in s2', null, 0 ],
  [ 'into a section', 'b3', '900,900', 's2', 1 ],
] as const)(
  'a copy put %s has its loose end as far off, counted from where it stands now',
  (_, part, to, into, isIn) => {
    const { blueprint } = withArrow(part, to);
    const at = [ 60, 70 ] as const;
    const made = edited(blueprint, {
      does:  'copy',
      parts: copyOf(blueprint, [ part ]),
      roots: [{ at, id: part, in: into }],
    });
    const offIn = (parts: Parts, id: string, arrow: string) => {
      const rects = rectsOf(parts);
      const [ own, end ] = [
        rects.get(id),
        endRect(rects, endOf(parts, arrow) ?? ''),
      ];

      return own && end && [ end.x - own.x, end.y - own.y ];
    };
    expect(offIn(made.blueprint, 'b91', 'a92')).toEqual(
      offIn(blueprint, part, 'a91'),
    );
    expect(leansOn(endOf(made.blueprint, 'a92') ?? '')).toBe(
      isIn ? 's2' : undefined,
    );
  },
);

it('a section he draws round it takes it in, and one beside it does not', () => {
  const { x, y } = rectsOf(drawn).get('b3') ?? { x: 0, y: 0 };
  const { blueprint } = withArrow('b3', `${ x + 300 },${ y + 20 }`);
  const round = (w: number) => {
    const made = edited(blueprint, {
      does:  'add',
      kind:  'section',
      part:  { at: [ x - 60, y - 60 ], size: [ w, 400 ], text: 'round' },
      takes: [ 'b3' ],
    });
    const parts = made.blueprint;

    return {
      end:  endOf(parts),
      spot: endRect(rectsOf(parts), endOf(parts) ?? ''),
    };
  };
  const spot = { h: 0, w: 0, x: x + 300, y: y + 20 };
  expect(round(500)).toEqual({ end: '360,80 in s91', spot });
  expect(round(300)).toEqual({ end: `${ x + 300 },${ y + 20 }`, spot });
});
