import { expect, it } from 'vitest';

import { inParts } from './in-parts.ts';

const again =
  'all of it again: bun run vellum replies design --handover 1a2b3c4d';

it('prints a short one as it is, in one part and with no call after it', () => {
  expect(inParts([ 'round 1', '  decision-1@1: «x»' ], again)).toEqual([
    'round 1\n  decision-1@1: «x»',
  ]);
});

it('a line that goes on never begins with words of the drawing', () => {
  const word = `${ '\u00A0x'.repeat(200) } #7\u00A0resolve\u00A0${ 'y'.repeat(500) }`;
  const [ whole = '' ] = inParts([ `moved: b1 "${ word }"` ]);
  const [ , ...more ] = whole.split('\n');

  expect(more.length).toBeGreaterThan(1);
  expect(more.every((line) => /^ {4}\S/u.test(line))).toBe(true);
  // and one of spaces alone comes to an end
  const [ spaces = '' ] = inParts([ `moved: b1 "${ ' '.repeat(1500) }x"` ]);
  expect(spaces.split('\n').length).toBeLessThan(6);
  expect(spaces.endsWith('x"')).toBe(true);
});

it('cuts a long one between two items, folds a long line, and loses no letter', () => {
  const items = Array.from(
    { length: 25 },
    (_, index) =>
      `  decision-${ index }@1: «x»\n    note: ${ 'some words of his '.repeat(index) }end ${ index }`,
  );
  // an odd start, so a cut by count would halve an emoji
  const solid = `x${ '😀'.repeat(650) }`;
  const huge = `#1 on a screen\n${ Array.from({ length: 60 }, (_, line) => `  line ${ line } ${ 'z'.repeat(90) }`).join('\n') }`;
  const parts = inParts([ ...items, solid, huge ], again);
  const lines = parts.flatMap((part) => part.split('\n'));

  expect(parts.every((part) => part.length < 2800 && part.isWellFormed())).toBe(
    true,
  );
  expect(lines.every((line) => line.length < 470)).toBe(true);
  expect(parts.at(-1)?.endsWith(again)).toBe(true);

  // every answer that fits a part stands whole in one
  for (const [ index ] of items.entries())
    expect(
      parts.some(
        (part) =>
          part.includes(`decision-${ index }@1`) &&
          part.split('\n').some((line) => line.endsWith(`end ${ index }`)),
      ),
    ).toBe(true);
  const tooMany = inParts(Array(80).fill('y'.repeat(400)), again);
  expect([ tooMany.length, tooMany.at(-1) ]).toEqual([
    8,
    `part 8 of 8\ntoo long for here, the rest is only in this call:\n${ again }`,
  ]);
  // unfolded, and with the parts' own lines out, it is what went in
  expect(
    lines
      .filter((line) => !/^part \d+ of \d+$|goes on\)$/u.test(line))
      .join('\n')
      .replaceAll(/\\\n {4,}/gu, ''),
  ).toBe([ ...items, solid, huge, again ].join('\n'));
});
