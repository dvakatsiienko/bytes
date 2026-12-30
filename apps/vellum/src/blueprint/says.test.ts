import { expect, it } from 'vitest';

import type { BlueprintPart } from '../../wire/index.ts';
import type { Held } from './hand.ts';
import { saysPut } from './says.ts';

const part = (
  text: string,
  [ x, y, w, h ]: readonly [number, number, number, number],
  more = {},
): BlueprintPart => ({ at: [ x, y ], size: [ w, h ], text, ...more });
/** let go of with its corner there, among these */
const putAt = (
  file: Record<string, BlueprintPart>,
  id: string,
  [ x, y ]: readonly [number, number],
  into: string | null = null,
) => {
  const parts = new Map(Object.entries(file));
  const rects = new Map(
    [ ...parts ].flatMap(([ one, its ]) => {
      if (!('at' in its)) return [];
      const around = its.in === undefined ? undefined : parts.get(its.in);
      const [ left, top ] = around && 'at' in around ? around.at : [ 0, 0 ];

      return [
        [
          one,
          {
            h: its.size[ 1 ],
            w: its.size[ 0 ],
            x: its.at[ 0 ] + left,
            y: its.at[ 1 ] + top,
          },
        ] as const,
      ];
    }),
  );
  const { x: left, y: top } = (into && rects.get(into)) || { x: 0, y: 0 };
  const { h, w } = rects.get(id) as { h: number; w: number };

  return saysPut(
    parts,
    { rects, sheetOf: () => 0 },
    {
      id,
      in:      into,
      isPut:   true,
      at:      [ x - left, y - top ],
      landing: { h, w, x, y },
    } as Held,
    new Set(),
  );
};

it('says of what he put a part over whether it is hidden under it or drawn on it', () => {
  const file = {
    b1: part('the main menu', [ 0, 0, 120, 52 ]),
    b2: part('a page', [ 600, 0, 400, 300 ]),
    b3: part('as small', [ 0, 600, 120, 52 ]),
    b4: part('beside', [ 0, 100, 120, 52 ]),
  };
  expect(putAt(file, 'b2', [ -8, -8 ])).toBe(
    '2 parts lie on it now, not inside it',
  );
  expect(putAt(file, 'b2', [ -8, -200 ])).toBe(
    '«the main menu» lies on it now, not inside it',
  );
  expect(putAt(file, 'b3', [ 0, 0 ])).toBe('it lies on «the main menu»');
  expect(putAt(file, 'b3', [ 20, 0 ])).toBeUndefined();
});

it('names no section it went into, nor one round that', () => {
  const file = {
    b1: part('large', [ 2000, 0, 600, 500 ]),
    s1: part('outer', [ 0, 0, 400, 300 ]),
    s2: part('inner', [ 40, 60, 200, 160 ], { in: 's1' }),
  };
  expect(putAt(file, 'b1', [ -10, -10 ], 's2')).toBeUndefined();
});

it('says which of two sections lies on the other as the page draws them, with what stands in the one he moved', () => {
  const file = {
    s1: part('small', [ 0, 0, 300, 200 ]),
    s2: part('large', [ 1000, 0, 600, 500 ]),
    s3: part('of one size', [ 0, 800, 300, 200 ]),
  };
  expect(putAt(file, 's2', [ -10, -10 ])).toBe('it lies on «small»');
  expect(putAt(file, 's1', [ 0, 800 ])).toBe(
    '«of one size» lies on it now, not inside it',
  );
  expect(putAt(file, 's3', [ 0, 0 ])).toBe('it lies on «small»');

  // what stands in it went along: the small one lies on that box now, so the page draws it over both
  const withBox = {
    ...file,
    b1: part('in it', [ 0, 0, 400, 300 ], { in: 's2' }),
  };
  expect(putAt(withBox, 's2', [ -10, -10 ])).toBe(
    '«small» lies on it now, not inside it',
  );
});
