import { expect, it } from 'vitest';

import { readMarkup } from './markup.ts';
import { numberScreen } from './number-screen.ts';

const page = (block: string) =>
  `<body><header><b>Dima</b></header><section><h2>Work here</h2>${ block }</section></body>`;
/** what each element of the block is once it was written anew: the text of the one that has its number now */
const after = (was: string, is: string, isWhole = false) => {
  const before = numberScreen(page(was));
  const [ head = '' ] = before.split('</h2>');
  const text = numberScreen(
    isWhole ? page(is) : `${ head }</h2>${ is }</section></body>`,
    before,
  );
  const now = new Map(
    readMarkup(text).tags.map(({ number, part }) => [ number?.value, part.text ]),
  );

  return readMarkup(before)
    .tags.slice(4)
    .map(({ number, part }) => [ part.text, now.get(number?.value) ]);
};

it('gives an element with other words its number back in its old place, from the outside in, in a block and in a whole screen', () => {
  for (const isWhole of [ false, true ])
    expect(
      after(
        '<div><h3>Selected work</h3><p>ten years of React</p></div>',
        '<div><h3>Selected projects</h3><p>eleven years of React</p></div>',
        isWhole,
      ),
    ).toEqual([
      [
        'Selected workten years of React',
        'Selected projectseleven years of React',
      ],
      [ 'Selected work', 'Selected projects' ],
      [ 'ten years of React', 'eleven years of React' ],
    ]);
});

it.each([
  [
    'fewer than half of the words stand',
    '<p>the first page</p>',
    '<p>another first word here</p>',
  ],
  [
    'most of its words are gone, few as there are now',
    '<p>the login page of our app</p>',
    '<p>the page</p>',
  ],
  [
    'another one of the row has as much of it',
    '<p>fix the login page</p><p>all is done now</p>',
    '<p>fix the search page</p><p>fix the other page</p>',
  ],
  [
    'it has as much of another one that is gone',
    '<p>fix the login page</p><p>fix the search page</p>',
    '<p>fix the new page</p><p>all is done now</p>',
  ],
  [
    'the row has other tags',
    '<b>ten</b><p>fix the login page</p>',
    '<i>new</i><p>fix the search page</p>',
  ],
  [
    'nobody knows what it lies in',
    '<div><p>fix the login page</p><i>one two three four five</i></div>',
    '<div><p>fix the search page</p><i>six seven eight nine ten</i></div>',
  ],
  [
    'a template says its words',
    '<p>open {{ one }}</p>',
    '<p>open {{ two }}</p>',
  ],
])('gives none back where %s', (_why, was, is) => {
  for (const [ words, now ] of after(was, is))
    if (words?.includes('page') || words?.includes('open'))
      expect([ words, now ]).toEqual([ words, undefined ]);
});
