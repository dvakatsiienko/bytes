import { expect, it } from 'vitest';

import type { BlueprintView, CommentView } from '../../wire/index.ts';
import type { Press } from '@/outbox/outbox.ts';
import { drawnWithEdits } from '@/outbox/parts-in-force.ts';

it('takes what is said beside a part along with an edit of his that is not saved yet', () => {
  const parts: BlueprintView[ 'parts' ] = {
    b1: { at: [ 0, 0 ], size: [ 200, 80 ], text: '' },
    b2: { at: [ 600, 0 ], size: [ 200, 80 ], text: '' },
  };
  const comments = [
    {
      near: { from: [ 0, 1 ], off: [ -40, 20 ], part: 'b2' },
      spot: { at: [ 560, 100 ] },
    },
    { spot: { at: [ 560, 100 ] } },
  ] as CommentView[];
  const spotsAfter = (...edits: object[]) =>
    drawnWithEdits(
      { comments, parts },
      edits.map((body, id) => ({
        body: { id, ...body },
        call: 'edit',
      })) as unknown as Press[],
    ).comments.map(({ spot }) => spot);
  const move = { at: [ 600, 300 ], does: 'move', part: 'b2' };
  const moved = [{ at: [ 560, 400 ] }, { at: [ 560, 100 ] }];

  expect(spotsAfter(move)).toEqual(moved);
  // the part goes, and the spot stays where it was last
  expect(spotsAfter(move, { does: 'delete', part: 'b2' })).toEqual(moved);
});
