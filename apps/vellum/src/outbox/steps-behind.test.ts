import { expect, it } from 'vitest';

import type { Press } from '@/outbox/outbox.ts';
import { stepsBehind } from '@/outbox/steps-behind.ts';

const pressed = (does: string, index: number) =>
  ({
    body:  { does },
    call:  does === 'comment' ? 'comments' : 'edit',
    place: String(index),
  }) as unknown as Press;

/** the first one is refused: which of the others go with it, by where they stand */
it.each([
  [ 'move undo', '1' ],
  [ 'move redo', '1' ],
  [ 'move move undo', '2' ],
  [ 'move undo move undo undo', '1 3 4' ],
  [ 'undo undo undo', '' ],
  [ 'undo undo redo undo', '2 3' ],
  [ 'undo move redo', '2' ],
  [ 'redo redo undo', '2' ],
  [ 'comment undo', '' ],
])('%s: %s', (said, behind) => {
  const [ first, ...later ] = said.split(' ').map(pressed);
  expect(
    stepsBehind(first as Press, later)
      .map(({ place }) => place)
      .join(' '),
  ).toBe(behind);
});
