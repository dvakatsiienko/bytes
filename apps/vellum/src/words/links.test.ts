import { expect, it } from 'vitest';

import { linksIn } from './links.ts';

const WIKI = 'https://en.wikipedia.org/wiki/Reef_(band)';

it.each([
  [
    'open [try](http://localhost:5181/speak) now',
    [ 'open ', { 'http://localhost:5181/speak': 'try' }, ' now' ],
  ],
  [ `see [the band](${ WIKI }).`, [ 'see ', { [ WIKI ]: 'the band' }, '.' ]],
  [ `a band (${ WIKI }), old`, [ 'a band (', { [ WIKI ]: 'Reef_(band)' }, '), old' ]],
  [
    'it is at https://x.dev/a.html.',
    [ 'it is at ', { 'https://x.dev/a.html': 'a' }, '.' ],
  ],
  [
    'https://www.x.dev, or «https://y.dev/?q=1»?',
    [
      { 'https://www.x.dev/': 'x.dev' },
      ', or «',
      { 'https://y.dev/?q=1': 'y.dev' },
      '»?',
    ],
  ],
  [
    'try it at localhost:5181/screens/cv/try.html.',
    [ 'try it at ', { 'http://localhost:5181/screens/cv/try.html': 'try' }, '.' ],
  ],
  [
    '[it](localhost:5181/speak) or t.me/shining1477, claude.ai/code',
    [
      { 'http://localhost:5181/speak': 'it' },
      ' or ',
      { 'http://t.me/shining1477': 'shining1477' },
      ', ',
      { 'http://claude.ai/code': 'code' },
    ],
  ],
  [
    'https://github.com/dvakatsiienko/bytes/pull/262#issuecomment-12345678901234567890',
    [
      {
        'https://github.com/dvakatsiienko/bytes/pull/262#issuecomment-12345678901234567890':
          '262',
      },
    ],
  ],
  [
    'open `localhost:5181/screens/a.html` now',
    [ 'open `', { 'http://localhost:5181/screens/a.html': 'a' }, '` now' ],
  ],
  // a page can be named like another site
  [
    'https://evil.dev/github.com and https://evil.dev/a/github.com.html',
    [
      { 'https://evil.dev/github.com': '(evil.dev) github.com' },
      ' and ',
      { 'https://evil.dev/a/github.com.html': '(evil.dev) github.com' },
    ],
  ],
  // a word that names another site would mislead: the real one stands beside it
  [
    '[https://github.com](https://evil.dev/x) [see](https://evil.dev/x)',
    [
      { 'https://evil.dev/x': '(evil.dev) https://github.com' },
      ' ',
      { 'https://evil.dev/x': 'see' },
    ],
  ],
  [
    'https://uk.wikipedia.org/wiki/%D0%A0%D0%B8%D1%84',
    [
      {
        'https://uk.wikipedia.org/wiki/%D0%A0%D0%B8%D1%84': 'Риф',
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
  'https://github.com@evil.example',
  'github.com_login',
  'github.com_login.html',
  'my_github.com',
  'sign_in_github.com_now',
  'paypal.de, evil.example',
  'github\u2024com',
  'github\uFF0Ecom',
  'github·com',
  'github .com',
  'git\u200Bhub\u200B.\u200Bcom',
  'github.com.evil.example',
  'evil.example.com',
  '10.0.0.1',
  '10.0.0.1:5181',
  'github.\u200Acom',
  'github・com',
  'github\uFF65com',
  'github\uA78Fcom',
  'github\u2E31com',
  'github\u16EBcom',
  'github\u0701com',
  'github.\u0332com/login',
  'github\u0332·com',
  'github\u0660com',
  'github\u06F0com',
  'github.\u2028com',
  'github\u{1F784}com',
  'evil.example:8080',
  'localhost:5181',
])('says where it leads before a word that names another site: %s', (word) => {
  expect(seen(`[${ word }](https://evil.example/x)`)).toEqual([
    { 'https://evil.example/x': `(evil.example) ${ word }` },
  ]);
});

it('tells two ports of one host apart', () => {
  expect(seen('[localhost:5181](http://localhost:9999/a)')).toEqual([
    { 'http://localhost:9999/a': '(localhost:9999) localhost:5181' },
  ]);
});

it('lets no mark turn the site beside a word round', () => {
  expect(seen('[\u202Emoc.buhtig](https://evil.example/x)')).toEqual([
    { 'https://evil.example/x': '(evil.example) moc.buhtig' },
  ]);
});

it.each([
  'before/after',
  'decision.tsx:136',
  'v1.20',
  'wait… then',
  'e.g. this',
  'www.x.dev',
  'X.dev/a',
  'the x.dev page.',
  'server.log:12, index.vue',
  'one、two · three',
  'кава і їжа',
  'it’s «all» — or not…',
  'try 🙂 it',
  'at 12:30 (all)',
])('keeps the words of an agent: %s', (word) => {
  expect(seen(`[${ word }](https://x.dev/a)`)).toEqual([
    { 'https://x.dev/a': word },
  ]);
});

const [ A, B ] = [{ 'https://x.dev/a': 'a' }, { 'https://x.dev/b': 'b' }];
it.each([
  [ 'https://x.dev/a,https://x.dev/b', [ A, ',', B ]],
  [ 'https://x.dev/a;https://x.dev/b|', [ A, ';', B, '|' ]],
  [ 'https://x.dev/a—and', [ A, '—and' ]],
  [ '‘https://x.dev/a’s', [ '‘', A, '’s' ]],
  [ '„https://x.dev/a“, https://x.dev/b→c', [ '„', A, '“, ', B, '→c' ]],
  [
    'https://en.wikipedia.org/wiki/Bose–Einstein – so',
    [
      {
        'https://en.wikipedia.org/wiki/Bose%E2%80%93Einstein': 'Bose–Einstein',
      },
      ' – so',
    ],
  ],
  [ "['https://x.dev/a','https://x.dev/b']", [ "['", A, "','", B, "']" ]],
  [
    '_see github.com_ _my.vercel.app_',
    [
      '_see ',
      { 'http://github.com/': 'github.com' },
      '_ _',
      { 'http://my.vercel.app/': 'my.vercel.app' },
      '_',
    ],
  ],
  [ '(https://x.dev/a)and', [ '(', A, ')and' ]],
  [ '[https://x.dev/a]and', [ '[', A, ']and' ]],
  [ '_https://x.dev/a_, **https://x.dev/b**', [ '_', A, '_, **', B, '**' ]],
  [
    'https://x.dev/a_ https://x.dev/a,b?u=https://y.dev',
    [
      { 'https://x.dev/a_': 'a_' },
      ' ',
      { 'https://x.dev/a,b?u=https://y.dev': 'a,b' },
    ],
  ],
  [
    'my-app.vercel.app/x, 192.168.1.5:5181/x but 192.168.1.5',
    [
      { 'http://my-app.vercel.app/x': 'x' },
      ', ',
      { 'http://192.168.1.5:5181/x': 'x' },
      ' but 192.168.1.5',
    ],
  ],
])('ends a bare address where it ends: %s', (text, parts) => {
  expect(seen(text)).toEqual(parts);
});

it.each([
  '[try](javascript:alert(1))',
  '[try](java\nscript:alert(1))',
  '[try](data:text/html,<b>)',
  '[try](/speak/decision/1)',
  '[try](//evil.dev)',
  '[ ](https:',
  'list[0](first) and file:///etc/hosts',
  'https://',
  'nothttp and http alone',
  'src/decisions/decision.tsx:136, try.html, note-line.tsx, e.g. this',
  'he@x.com, me.and@site.dev or node.config.ts',
  'kit.sh/words.mjs, Claude.app/Contents, process.env.dev or object.me',
  'john.me+tag@example.com, сайтexample.com',
  'the logo.ai file, Vellum.app and README.md',
  'round 12:30, localhost alone, x.com.ts',
])('leaves what is no web address as it was: %s', (text) => {
  expect(seen(text)).toEqual([ text ]);
});

it('reads a long text with no space in it at once', () => {
  // its own work, not the clock: a busy mac makes the clock run on
  const from = process.cpuUsage();

  for (const text of [
    `https://a.com/${ ')'.repeat(40_000) }`,
    '[a]('.repeat(10_000),
    'a.'.repeat(20_000),
    'a-'.repeat(20_000),
    'x'.repeat(40_000),
    `[${ '1.'.repeat(20_000) }](https://x.dev)`,
    'https://a.com/,'.repeat(3000),
    `https://a${ ','.repeat(40_000) }x`,
    `[a${ '·'.repeat(40_000) }b](https://x.dev)`,
    `[a${ '\u0332'.repeat(40_000) }b](https://x.dev)`,
    `https://a${ '_'.repeat(40_000) }`,
    `[a${ '-'.repeat(40_000) }b](https://x.dev)`,
  ])
    linksIn(text);
  expect(process.cpuUsage(from).user / 1000).toBeLessThan(500);
});

/** plain words as they are, a link as its address and what he sees of it */
const seen = (text: string) =>
  linksIn(text).map(({ href, words }) => (href ? { [ href ]: words } : words));
