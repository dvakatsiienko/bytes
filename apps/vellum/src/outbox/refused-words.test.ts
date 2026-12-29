import { expect, it } from 'vitest';

import type { Press } from '@/outbox/outbox.ts';
import { refusedBefore, refusedWords } from '@/outbox/refused-words.ts';

const press = (place: number, body: object, more: object = {}) =>
  ({
    body,
    call:    'edit',
    design:  'blueprint/map',
    place:   String(place),
    refused: 'no',
    ...more,
  }) as unknown as Press;
const reword = (text: string | null, was: string, part = 'b4') => ({
  does: 'change',
  part,
  set:  { text },
  was,
});
const of = (...presses: Press[]) => {
  const found = refusedWords(presses, 'blueprint/map');

  return (
    found && {
      gone:  found.presses.map(({ place }) => place).join(' '),
      words: found.words,
    }
  );
};

it('gives his last words back over what he saw first, once all he wrote there is answered', () => {
  const [ one, two ] = [ press(1, reword('B', 'A')), press(2, reword('C', 'B')) ];
  expect(of(one, two)).toEqual({
    gone:  '1 2',
    words: {
      refused: 'no',
      text:    'C',
      to:      { is: 'old', part: 'b4', was: 'A' },
    },
  });
  expect(of(one, press(2, reword('C', 'B'), { refused: undefined }))).toBe(
    undefined,
  );
  // one he wrote over an agent's words is no word on the one before: each comes by itself
  const apart = press(2, reword('Y', 'X'));
  expect(of(one, apart)).toMatchObject({ gone: '1', words: { text: 'B' } });
  // and what he wrote over a refused one takes that one along, once he is done with it
  const goneBy = (was: string) =>
    refusedBefore([ one, two, apart ], 'blueprint/map', { part: 'b4', was })
      .map(({ place }) => place)
      .join(' ');
  expect([ 'C', 'B', 'X', 'Y' ].map(goneBy)).toEqual([ '2 1', '1', '', '2' ]);
  // typed back to what stood there: nothing of his is left
  expect(of(one, press(2, reword('A', 'B')))).toEqual({ gone: '1 2' });
  // cleared later on: nothing comes back, and that one is told
  expect(of(one, press(2, reword(null, 'B')))).toEqual({ gone: '1' });
  expect(of(press(1, reword(null, 'A')))).toBe(undefined);
  // another part's wait holds up nothing, nor does another drawing
  expect(
    of(press(1, reword('x', '', 'b5'), { refused: undefined }), one)?.gone,
  ).toBe('1');
  expect(of(press(1, reword('B', 'A'), { design: 'blueprint/other' }))).toBe(
    undefined,
  );
});

it('gives a new shape and an arrow back as he drew them, and says which steps went too', () => {
  const box = press(1, {
    does: 'add',
    kind: 'box',
    part: { at: [ 4, 8 ], in: 's2', size: [ 80, 40 ], text: 'mine' },
  });
  const undo = press(2, { does: 'undo' }, { behind: '1', refused: undefined });
  expect(of(box, undo)?.words).toEqual({
    refused: 'no, and the ⌘Z after it was not done',
    text:    'mine',
    to:      { at: [ 4, 8 ], in: 's2', is: 'new', kind: 'box', size: [ 80, 40 ] },
  });
  expect(
    of(
      press(1, {
        does: 'add',
        kind: 'arrow',
        part: { from: 'b1', line: 'plain', text: 'decisions', to: 'b2' },
      }),
    )?.words?.to,
  ).toEqual({ from: 'b1', is: 'arrow', line: 'plain', to: 'b2' });
  expect(of(press(1, { does: 'delete', part: 'b4' }))).toBe(undefined);
});
