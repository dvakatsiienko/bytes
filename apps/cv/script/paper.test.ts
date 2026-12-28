import { join } from 'node:path';
import { expect, test } from 'vitest';

import { content } from '../src/content';
import printed from './paper-print.json';
import { fileHash, wordsHash } from './paper-words';

test('the pdf was printed from the words of this commit, and is in it: bun run paper:write', () => {
  const pdf = join(import.meta.dirname, '../public/dima-vakatsiienko-cv.pdf');

  expect(printed).toMatchObject({
    file:  fileHash(pdf),
    words: wordsHash(content),
  });
});
