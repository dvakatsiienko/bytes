import { expect, it } from 'vitest';

import { commentsBody, saySaidThen } from '../wire/index.ts';
import { hintOnTopic } from './comment-words.ts';
import { parseAnswers } from './comments.ts';

const read = (input: string) =>
  parseAnswers(input).map(({ id: _id, ...answer }) => answer);

it.each([
  [ 'Save', 'Submit', 'it said «Save» then, and says «Submit» now' ],
  [ '', 'Submit', 'it had no words then, and says «Submit» now' ],
  [ 'Save', '', 'it said «Save» then, and has no words now' ],
  [
    `${ 'the same words '.repeat(20) }then red`,
    `${ 'the same words '.repeat(20) }then blue`,
    /^it said «….*then red» then, and says «….*then blue» now$/u,
  ],
  [
    `https://x.dev/${ 'a'.repeat(300) }red`,
    `https://x.dev/${ 'a'.repeat(300) }blue`,
    /^it said «…a+red» then, and says «…a+blue» now$/u,
  ],
])('shows what changed, in long words too: %s', (then, now, says) => {
  expect(saySaidThen(then, now, true, 160)).toMatch(says);
});

it('keeps every word of an answer with its own comment', () => {
  expect(
    read(
      [
        '#5 resolve done, it is "red" & 120%',
        "and it's bold",
        '5 of them are left',
        '5 done',
        '5 resolved ones too',
        ' 5 resolve done',
        '',
        '  #12 is only a colour here',
        '  #8 resolve was the wrong way',
        '\t#8 reopen would be too',
        '#7 reply: which one?',
        '#7 pick the red one',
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
      text:    'done, it is "red" & 120%\nand it\'s bold\n5 of them are left\n5 done\n5 resolved ones too\n 5 resolve done\n\n  #12 is only a colour here\n  #8 resolve was the wrong way\n\t#8 reopen would be too',
    },
    {
      asks:    { pick: 'the red one' },
      comment: 7,
      kind:    'reply',
      text:    'which one?',
    },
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

  for (const verb of [ 'resolve done', 'reply which?', 'pick red', 'reopen' ])
    expect(() => read(`#4 resolve done\n5 ${ verb }`)).toThrow(
      `no # before its number: 5 ${ verb }`,
    );
  expect(() => read('#5 reopen it is wrong')).toThrow('#5 reopen');
  // a pick put under the wrong question would be what he says yes to
  expect(() => read('#5 reply which?\n#7 pick red')).toThrow('#7 pick');
  expect(() => read('#5 reply which?\n#5 pick red\nor blue')).toThrow(
    'or blue',
  );
});

// the hint is all that keeps a question out of the small print, and one on a good comment teaches agents to pass it by
it.each([
  [ 'The log is full. Shall I cut it?', true ],
  [ 'The log is full\n\nShall I cut it?', true ],
  [ 'It reads «full.» Shall I cut it?', true ],
  [ 'Shall I cut the log? It is full.', false ],
  [ 'Shall I cut it? Or is it in use?', false ],
  [ 'Shall I cut it, e.g. the old half?', false ],
  [ 'The log is full\nand slow, shall I cut it?', false ],
  [ 'It is cut. See localhost:5181/a?b=1', false ],
  [ 'It is cut.', false ],
])(
  'tells an agent of a question that is not its first sentence: %j',
  (text, isTold) => {
    expect(hintOnTopic(text) !== '').toBe(isTold);
  },
);

it('takes no pick with a mark that nobody can see', () => {
  const isTaken = (pick: string) =>
    commentsBody.safeParse({
      by:     'designer',
      writes: [
        {
          asks:    { pick },
          comment: 1,
          id:      '1',
          kind:    'reply',
          text:    'keep it?',
        },
      ],
    }).success;
  expect(
    [ 'keep it 👩‍🎨 ✔️', 'keep it\u{E0061}', 'keep\u200B it', '\u202Eti peek' ].map(
      isTaken,
    ),
  ).toEqual([ true, false, false, false ]);
});
