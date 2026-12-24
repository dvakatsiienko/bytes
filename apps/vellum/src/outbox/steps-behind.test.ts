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
  [ 'move move undo', '' ],
  [ 'move move undo undo', '3' ],
  [ 'move undo undo', '1' ],
  [ 'move undo redo', '1 2' ],
  [ 'move undo redo undo', '1 2 3' ],
  [ 'move undo move undo', '1' ],
  [ 'move undo move redo', '1' ],
  [ 'move undo undo redo redo', '1 4' ],
  [ 'undo redo', '1' ],
  [ 'undo move redo', '' ],
  [ 'redo undo', '1' ],
  [ 'redo redo undo undo', '3' ],
  [ 'move redo', '1' ],
  [ 'comment undo', '' ],
  [ 'move redo undo', '1 2' ],
  [ 'move move redo undo undo', '4' ],
])('%s: %s', (said, behind) => {
  const [ first, ...later ] = said.split(' ').map(pressed);
  expect(
    stepsBehind(first as Press, later)
      .map(({ place }) => place)
      .join(' '),
  ).toBe(behind);
});
