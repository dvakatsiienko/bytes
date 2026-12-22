import { expect, it } from 'vitest';

import { parseAnswers } from './comments.ts';

const read = (input: string) =>
  parseAnswers(input).map(({ id: _id, ...answer }) => answer);

it('keeps every word of an answer with its own comment', () => {
  expect(
    read(
      [
        '#5 resolve done, it is "red" & 120%',
        "and it's bold",
        '',
        '  #12 is only a colour here',
        '#7 reply: which one?',
        '#8 reopen',
        '#9 resolve',
        ' #10 is another one, so this line goes on',
        '',
      ].join('\n'),
    ),
  ).toEqual([
    {
      comment: 5,
      kind:    'resolve',
      text:    'done, it is "red" & 120%\nand it\'s bold\n\n  #12 is only a colour here',
    },
    { comment: 7, kind: 'reply', text: 'which one?' },
    { comment: 8, kind: 'reopen' },
    {
      comment: 9,
      kind:    'resolve',
      text:    '#10 is another one, so this line goes on',
    },
  ]);
});

it('says which words would be lost, and takes none of them', () => {
  expect(() => read('hello\n#5 resolve done')).toThrow('hello');
  expect(() => read('#5 reply\n#6 resolve done')).toThrow('#5');
  expect(() => read('#5 resolve done\n#7 replied which one?')).toThrow('#7');
  expect(() => read('#5 reopen it is wrong')).toThrow('#5 reopen');
});
