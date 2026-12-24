import { expect, test } from 'vitest';

import { content } from '../src/content';
import { wordsHash } from './paper-words';
import printed from './paper-words.json';

test('the pdf was printed from the words of this commit: bun run paper:write', () => {
  expect(printed.hash).toBe(wordsHash(content));
});
