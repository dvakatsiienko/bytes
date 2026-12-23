import { expect, it } from 'vitest';

import { linksIn } from './links.ts';

const WIKI = 'https://en.wikipedia.org/wiki/Reef_(band)';

it.each([
  [
    'open [try](http://localhost:5181/speak) now',
    [ 'open ', { 'http://localhost:5181/speak': 'try' }, ' now' ],
  ],
  [ `see [the band](${ WIKI }).`, [ 'see ', { [ WIKI ]: 'the band' }, '.' ]],
  [
    `a band (${ WIKI }), old`,
    [ 'a band (', { [ WIKI ]: 'en.wikipedia.org/wiki/Reef_(band)' }, '), old' ],
  ],
  [
    'it is at https://x.dev/a.html.',
    [ 'it is at ', { 'https://x.dev/a.html': 'x.dev/a.html' }, '.' ],
  ],
  [
    'https://www.x.dev, or «https://y.dev/?q=1»?',
    [
      { 'https://www.x.dev/': 'x.dev' },
      ', or «',
      { 'https://y.dev/?q=1': 'y.dev/?q=1' },
      '»?',
    ],
  ],
  [
    'try it at localhost:5181/boards/cv/try.html.',
    [
      'try it at ',
      {
        'http://localhost:5181/boards/cv/try.html':
          'localhost:5181/…/cv/try.html',
      },
      '.',
    ],
  ],
  [
    '[it](localhost:5181/speak) or t.me/shining1477, claude.ai/code',
    [
      { 'http://localhost:5181/speak': 'it' },
      ' or ',
      { 'http://t.me/shining1477': 't.me/shining1477' },
      ', ',
      { 'http://claude.ai/code': 'claude.ai/code' },
    ],
  ],
  [
    'https://github.com/dvakatsiienko/bytes/pull/262#issuecomment-12345678901234567890',
    [
      {
        'https://github.com/dvakatsiienko/bytes/pull/262#issuecomment-12345678901234567890':
          'github.com/…/262#issuecom…8901234567890',
      },
    ],
  ],
  [
    'open `localhost:5181/boards/a.html` now',
    [
      'open `',
      { 'http://localhost:5181/boards/a.html': 'localhost:5181/boards/a.html' },
      '` now',
    ],
  ],
  // a word that names another site would mislead
  [
    '[https://github.com](https://evil.dev/x) [see](https://evil.dev/x)',
    [
      { 'https://evil.dev/x': 'evil.dev/x' },
      ' ',
      { 'https://evil.dev/x': 'see' },
    ],
  ],
  [
    'https://uk.wikipedia.org/wiki/%D0%A0%D0%B8%D1%84',
    [
      {
        'https://uk.wikipedia.org/wiki/%D0%A0%D0%B8%D1%84':
          'uk.wikipedia.org/wiki/Риф',
      },
    ],
  ],
  [ '[try](https://x.dev', [ '[try](', { 'https://x.dev/': 'x.dev' }]],
  // the site it leads to is said, not the name before the @
  [
    'https://google.com@evil.dev/',
    [{ 'https://google.com@evil.dev/': 'evil.dev' }],
  ],
  [
    '[https://x.dev/a](https://x.dev/a)',
    [{ 'https://x.dev/a': 'https://x.dev/a' }],
  ],
])('makes a link of a web address: %s', (text, parts) => {
  expect(seen(text)).toEqual(parts);
});

it.each([
  'paypal.de',
  'claude.ai',
  'github.com',
  '/github.com',
  'x@github.com',
  'g\u0456thub.com',
  '\u202Emoc.buhtig',
])('shows where it leads and not the word: %s', (word) => {
  expect(seen(`[${ word }](https://evil.example/x)`)).toEqual([
    { 'https://evil.example/x': 'evil.example/x' },
  ]);
});

it.each([
  '[try](javascript:alert(1))',
  '[try](java\nscript:alert(1))',
  '[try](data:text/html,<b>)',
  '[try](/speak/ask/1)',
  '[try](//evil.dev)',
  '[ ](https:',
  'list[0](first) and file:///etc/hosts',
  'https://',
  'nothttp and http alone',
  'src/asks/ask.tsx:136, try.html, note-line.tsx, e.g. this',
  'he@x.com, me.and@site.dev or node.config.ts',
  'kit.sh/words.mjs, Claude.app/Contents, process.env.dev or object.me',
  'john.me+tag@example.com, сайтexample.com',
  'the logo.ai file, Vellum.app and README.md',
  'round 12:30, localhost alone, x.com.ts',
])('leaves what is no web address as it was: %s', (text) => {
  expect(seen(text)).toEqual([ text ]);
});

it('reads a long text with no space in it at once', () => {
  const from = performance.now();

  for (const text of [
    `https://a.com/${ ')'.repeat(40_000) }`,
    '[a]('.repeat(10_000),
    'a.'.repeat(20_000),
    'a-'.repeat(20_000),
    'x'.repeat(40_000),
  ])
    linksIn(text);
  expect(performance.now() - from).toBeLessThan(500);
});

/** plain words as they are, a link as its address and what he sees of it */
const seen = (text: string) =>
  linksIn(text).map(({ href, words }) => (href ? { [ href ]: words } : words));
