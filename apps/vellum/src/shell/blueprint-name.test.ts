import { expect, it } from 'vitest';

import { deletedInTheWay, whyNoName } from './blueprint-name.ts';

it('offers a deleted one as the way to a name only where no drawing has that name', () => {
  const deleted = [ 'shop', 'gone' ].map((name) => ({
    at:     '2026-12-29T10:00:00.000Z',
    name,
    repo:   'frame',
    undoes: name,
  }));
  const there = [{ name: 'shop', repo: 'bytes' }];

  expect(whyNoName('shop', there, deleted)).toBe('shop is in bytes already');
  expect(deletedInTheWay('shop', there, deleted)).toBeUndefined();
  expect(deletedInTheWay('gone', there, deleted)).toBe(deleted[ 1 ]);
});
