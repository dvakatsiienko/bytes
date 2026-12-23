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
          'github.com/…/262#issue…1234567890',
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
  'the logo.ai file, Vellum.app and README.md',
  'round 12:30, localhost alone, x.com.ts',
])('leaves what is no web address as it was: %s', (text) => {
  expect(seen(text)).toEqual([ text ]);
});

/** plain words as they are, a link as its address and what he sees of it */
const seen = (text: string) =>
  linksIn(text).map(({ href, words }) => (href ? { [ href ]: words } : words));
