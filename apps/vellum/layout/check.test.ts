import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';

import type { CanvasPart } from '../wire/index.ts';
import { drawParts, faultsOf } from './index.ts';

const at = (x: number, y: number, more = {}): CanvasPart => ({
  at:   [ x, y ],
  size: [ 120, 52 ],
  text: 'words',
  ...more,
});
/** a drawing with nothing wrong in it, for one fault to be planted in */
const sound: Record<string, CanvasPart> = {
  a1: { from: 'b1', text: 'tells', to: 'b2' },
  a2: { from: 'b2', to: 'b3' },
  a3: { from: 's1', to: 'b1' },
  b1: at(60, 80, { in: 's1' }),
  b2: at(280, 80, { in: 's1' }),
  b3: at(700, 80),
  s1: at(0, 0, { size: [ 480, 200 ], text: 'a section' }),
};
const faults = (more: Record<string, CanvasPart>) =>
  faultsOf(new Map(Object.entries({ ...sound, ...more }))).map(
    ({ is, parts }) => [ is, ...parts ],
  );

it.each(readdirSync(join(import.meta.dirname, 'samples')))(
  'finds nothing in %s',
  (name) => {
    const drawn = drawParts(
      readFileSync(join(import.meta.dirname, 'samples', name), 'utf8'),
    );
    expect('refused' in drawn ? drawn.refused : faultsOf(drawn.canvas)).toEqual(
      [],
    );
  },
);

it.each<[string, Record<string, CanvasPart>, string[]]>([
  [ 'nothing', {}, []],
  [
    'two parts on each other',
    { b4: at(780, 100) },
    [ 'on each other', 'b3', 'b4' ],
  ],
  [
    'a part half out of its section',
    { b4: at(200, 170, { in: 's1' }) },
    [ 'out of its section', 'b4', 's1' ],
  ],
  [
    'a part on a section it is not in',
    { b4: at(160, 140) },
    [ 'on a section', 'b4', 's1' ],
  ],
  [
    'a part with more words than it shows',
    {
      b3: at(700, 80, {
        text: 'far more words than two lines of it can ever hold',
      }),
    },
    [ 'words cut', 'b3' ],
  ],
  [
    'a section with a long title',
    { s1: at(0, 0, { size: [ 480, 200 ], text: 'a title '.repeat(20) }) },
    [ 'words cut', 's1' ],
  ],
  [
    'an arrow with one word wider than its words may be',
    { a2: { from: 'b2', text: 'W'.repeat(18), to: 'b3' } },
    [ 'words cut', 'a2' ],
  ],
  [
    'a part over the title',
    { b4: at(10, 10, { in: 's1', size: [ 40, 40 ], text: '' }) },
    [ 'over a title', 'b4', 's1' ],
  ],
  [
    'a title on the straight way of an arrow, which goes round it',
    {
      a4: { from: 'b4', to: 'b5' },
      b4: at(-200, -6),
      b5: at(120, -100),
      s1: at(0, 0, { size: [ 480, 200 ], text: 'a section' }),
    },
    [],
  ],
  [
    'an arrow with no end',
    { a4: { from: 'b1', to: 'b9' } },
    [ 'with no end', 'a4', 'b9' ],
  ],
  [
    'an arrow too short to be seen',
    { a4: { from: 'b3', to: 'b4' }, b4: at(700, 140) },
    [ 'too short', 'a4' ],
  ],
  [
    'a section filled by the part its arrow goes to',
    {
      a4: { from: 's2', to: 'b4' },
      b4: at(0, 0, { in: 's2', text: 'full' }),
      s2: at(700, 300, { text: '' }),
    },
    [ 'too short', 'a4' ],
  ],
  [
    'the words of an arrow walled in with its ends',
    {
      a4: { from: 'b4', text: 'far too long', to: 'b5' },
      b4: at(700, 300),
      b5: at(850, 300),
      b6: at(640, 240, { size: [ 400, 60 ], text: '' }),
      b7: at(640, 352, { size: [ 400, 60 ], text: '' }),
      b8: at(640, 300, { size: [ 60, 52 ], text: '' }),
      b9: at(970, 300, { size: [ 60, 52 ], text: '' }),
    },
    [ 'words on another', 'a4', 'b4' ],
  ],
])('names %s, and nothing else', (_, more, fault) => {
  const seen = faults(more);
  // words with no room stand on the parts at both their ends
  expect(
    seen.filter(([ is, one ]) => is !== fault[ 0 ] || one !== fault[ 1 ]),
  ).toEqual([]);
  expect(seen[ 0 ] ?? []).toEqual(fault);
});

it('names a line on another when nothing is free', () => {
  // a corridor with room for one line only
  const wall = (y: number) => at(140, y, { size: [ 400, 100 ], text: '' });
  const seen = faultsOf(
    new Map(
      Object.entries({
        a1:  { from: 'b1', to: 'b2' },
        a2:  { from: 'b3', to: 'b4' },
        b1:  at(0, 100, { size: [ 60, 30 ], text: '' }),
        b2:  at(600, 100, { size: [ 60, 30 ], text: '' }),
        b3:  at(0, 140, { size: [ 60, 30 ], text: '' }),
        b4:  at(600, 140, { size: [ 60, 30 ], text: '' }),
        b5:  wall(4),
        b6:  wall(126),
        b7:  at(-100, -3000, { size: [ 60, 6200 ], text: '' }),
        b8:  at(700, -3000, { size: [ 60, 6200 ], text: '' }),
        b9:  at(-100, -3040, { size: [ 860, 36 ], text: '' }),
        b10: at(-100, 3204, { size: [ 860, 36 ], text: '' }),
        b11: at(140, -3000, { size: [ 400, 3000 ], text: '' }),
        b12: at(140, 230, { size: [ 400, 2970 ], text: '' }),
      }),
    ),
  ).map(({ is, parts }) => [ is, ...parts ]);
  expect(seen).toEqual([[ 'on another arrow', 'a1', 'a2' ]]);
});
