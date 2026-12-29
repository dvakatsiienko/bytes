import { expect, it } from 'vitest';

import { blueprintName, partId, sectionId } from './blueprint.ts';
import { isLoose, looseWord, readLoose } from './loose-end.ts';

it.each([ '0,0', '40,80', '-40,1000000', '40,80 in s1', '-1,-2 in s999999999' ])(
  '«%s» is a loose end, comes back as the same word, and is no name of anything',
  (word) => {
    const read = readLoose(word);
    expect(read && looseWord(read)).toBe(word);

    for (const name of [ partId, sectionId, blueprintName ])
      expect(name.safeParse(word).success).toBe(false);
  },
);

it.each([
  '',
  '40',
  '40,',
  '40, 80',
  '40,80,90',
  '4.5,80',
  '040,80',
  '-0,80',
  '1000001,0',
  '40,80 in',
  '40,80 in b1',
  '40,80 in s0',
  '40,80  in s1',
  '40,80 in s1 ',
  '40,80\n',
  'b4',
  's1',
  'a1',
])('«%s» is none', (word) => expect(isLoose(word)).toBe(false));

it('rounds a spot between two whole numbers, and says no «-0»', () => {
  expect(looseWord({ at: [ -0.4, 80.5 ], in: 's1' })).toBe('0,81 in s1');
});
