import { expect, test } from 'vitest';

import { NPSSO_INVALID } from '../shared/types.ts';
import { tokensStrip } from './error-log.ts';
import { publicError } from './handler.ts';

const TOKEN = 'eyJhbGciOiJSUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.abc-DEF_123';

test("a visitor never reads the server's own words", () => {
  expect(publicError(`SET failed: ${ TOKEN }`)).not.toContain('SET');
  expect(publicError(NPSSO_INVALID)).toBe(NPSSO_INVALID);
});

test('a logged error holds no token', () => {
  expect(tokensStrip(`SET failed: {"token":"${ TOKEN }"}`)).toBe(
    'SET failed: {"token":"…"}',
  );
});
