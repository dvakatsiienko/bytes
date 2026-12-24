import { spawnSync } from 'node:child_process';
import {
  closeSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  openSync,
  readdirSync,
  readFileSync,
  renameSync,
  symlinkSync,
  unlinkSync,
  writeFileSync,
  writeSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';

import { addressOf, resolve } from '../../wire/index.ts';
import type { Part } from '../../wire/index.ts';
import { copiesOf } from './copies.ts';
import { readMarkup } from './markup.ts';
import { numberBoard } from './number-board.ts';
import { numberJob, restoreBoards } from './number-job.ts';
import { swapFile } from './swap-file.ts';

describe('the hidden numbers', () => {
  it('change nothing else in a board, and nothing at all the second time', () => {
    const board = `<!doctype html><script>"<body><b>code</b>"</script><body><x-dc><helmet><style>a>b{}</style></helmet>
<!-- <i>not</i> <u>drawn</u> --><h1 title="a > b">Work</h1>
<sc-for list="{{rows}}" as="row"><li class='x'>{{row.name}}</li></sc-for>
<svg><path d="M0"/></svg><IMG src=a.png><p>1 < 2</p></x-dc>
<script>"<b>code</b>"</script></body>`;
    const text = numberBoard(board);

    expect(text.replaceAll(/ data-vellum="[a-z][a-z0-9]{5}"/gu, '')).toBe(
      board,
    );
    expect(numbered(text).map(([ tag ]) => tag)).toEqual([
      'h1',
      'li',
      'svg',
      'IMG',
      'p',
    ]);
    expect(new Set(numbered(text).map(([ , number ]) => number)).size).toBe(5);
    expect(numberBoard(text, text)).toBe(text);
  });

  it('go back to a board written anew without them, and never onto another element', () => {
    const row = (name: string, years: number) =>
      `<li><b>${ name }</b><span>${ years }</span></li>`;
    const page = (heading: string, rows: string[]) =>
      `<body><section><h2>${ heading }</h2><ul>${ rows.join('') }</ul></section></body>`;
    const before = numberBoard(
      page('Years with', [
        row('React', 10),
        row('TypeScript', 9),
        row('Vite', 8),
      ]),
    );
    // a year on, with a new row in front
    const now = numberBoard(
      page('Years with', [
        row('AI', 2),
        row('React', 11),
        row('TypeScript', 10),
        row('Vite', 9),
      ]),
      before,
    );
    const [ was, is ] = [ before, now ].map(placesOf);
    const back = [ ...(is ?? []) ].filter(([ number ]) => was?.has(number));

    expect(back.map(([ , place ]) => place)).toEqual(
      expect.arrayContaining([ 'h2', 'TypeScript b', 'React b' ]),
    );
    // React's «10» is TypeScript's now: a number that went by the words alone would sit in another row
    expect(
      back.filter(([ number, place ]) => was?.get(number) !== place),
    ).toEqual([]);
  });

  it.each([
    [
      'a line far from where the old one was',
      '<section><h2>About</h2><p>Ten years of React</p><img src="a.png"><a href="/x">More</a></section>',
      '<section><h2>About</h2><img src="a.png"><a href="/x">More</a><p>Write me a letter</p></section>',
      'p',
    ],
    [
      'the same count in a row of another name',
      '<section id="s"><h2>Years</h2><b>React</b><i>10</i><b>Vue</b></section>',
      '<section id="s"><h2>Years</h2><em>AI</em><br><i>10</i><b>Vue</b></section>',
      'i',
    ],
    [
      'the same count in the same row, under another name',
      '<section id="s"><h2>Years</h2><b>React</b><i>10</i><b>Vue</b></section>',
      '<section id="s"><h2>Years</h2><b>AI now</b><i>10</i><b>Vue</b></section>',
      'i',
    ],
    [
      'a row that lost the words that told it from this one',
      '<ul><li><b>Zod</b></li><li><i>2</i><b>Zod</b></li></ul>',
      '<ul><li><em>New</em><b>Zod</b></li><li><b class="x">Zod</b></li></ul>',
      'li',
    ],
    [
      'the next card, that says the same under another picture',
      '<section><h2>Work</h2><div><img src="1.png"><a>Read more</a></div><div><img src="2.png"><a>Read more</a></div></section>',
      '<section><h2>Work</h2><div class="b"><img src="2.png"><a class="b">Read more</a></div><div class="b"><img src="3.png"><a class="b">Read more</a></div></section>',
      'div',
    ],
  ])('do not go to %s', (_what, was, is, tag) => {
    const before = numberBoard(`<body>${ was }</body>`);
    const after = numberBoard(`<body>${ is }</body>`, before);
    const [ , first = '' ] =
      numbered(before).find(([ name ]) => name === tag) ?? [];

    expect(first).not.toBe('');
    expect(after).not.toContain(first);
  });

  const header = '<header><b>Dima</b></header>';
  const footer = '<footer><p>Write to me</p></footer>';
  const work = (...inside: string[]) => `<section>${ inside.join('') }</section>`;
  const card = (picture: string, words = 'Read more') =>
    `<div><img src="${ picture }"><a>${ words }</a></div>`;

  it.each<[string, string, string, Record<string, string | undefined>]>([
    [
      'the same words in the same place',
      work('<h2>Selected work</h2>', '<p>Ten years of React</p>'),
      work(
        '<h2 class="b">Selected work</h2>',
        '<p class="b">Ten years of React</p>',
      ),
      {
        'Selected work':      'Selected work',
        'Ten years of React': 'Ten years of React',
      },
    ],
    [
      'other words in the same place',
      work(
        '<h2>Selected work</h2>',
        '<p>Ten years of React</p>',
        '<p>And two of Swift</p>',
      ),
      work(
        '<h2>Selected projects</h2>',
        '<p>Twelve years of React</p>',
        '<p>And three of Swift</p>',
      ),
      {
        'And two of Swift':   'And three of Swift',
        'Selected work':      'Selected projects',
        'Ten years of React': 'Twelve years of React',
      },
    ],
    [
      'what is gone, and what came in its place',
      work('<h2>Selected work</h2>', '<p>Ten years of React</p>'),
      work(
        '<h2>Selected work</h2>',
        '<ul><li>A letter is the best way</li></ul>',
      ),
      { 'Selected work': 'Selected work', 'Ten years of React': undefined },
    ],
    [
      'two rows that swapped and changed',
      work('<p>React for ten years now</p>', '<p>Swift for two years now</p>'),
      work(
        '<p>Swift for three years now</p>',
        '<p>React for eleven years now</p>',
      ),
      {
        'React for ten years now': undefined,
        'Swift for two years now': undefined,
      },
    ],
  ])('go back into one rewritten section: %s', (_what, was, is, pairs) => {
    const before = numberBoard(`<body>${ header }${ was }${ footer }</body>`);
    const [ top = '', , end = '' ] =
      /^(.*)(<section.*<\/section>)(.*)$/u.exec(before)?.slice(1) ?? [];
    const after = numberBoard(top + is + end, before);
    const [ old, now ] = [ before, after ].map(wordsOfNumbers);

    // what was not rewritten has its own still
    expect(after.startsWith(top) && after.endsWith(end)).toBe(true);
    expect(
      Object.fromEntries(
        [ ...(old ?? []) ].flatMap(([ number, words ]) =>
          words in pairs ? [[ words, now?.get(number) ]] : [],
        ),
      ),
    ).toEqual(pairs);
  });

  it('go back to rows that all look the same, in a list that kept its own', () => {
    const rows = '<li><i></i></li>'.repeat(3);
    const before = numberBoard(
      `<body>${ work('<h2>Bars</h2>', `<ul>${ rows }</ul>`) }${ work(`<ul>${ rows }</ul>`) }</body>`,
    );

    expect(
      numberBoard(before.replace(/(?<=<ul[^>]*>).*?(?=<\/ul>)/u, rows), before),
    ).toBe(before);
  });

  it('stay on a picture that is the same to the letter beside the same words, and go to no other one', () => {
    const page = (inside: string) =>
      `<body>${ header }${ work(inside) }${ footer }</body>`;
    const rewritten = (was: string, is: string) => {
      const before = numberBoard(page(was));
      const now = before.replace(
        /(?<=<section[^>]*>).*(?=<\/section>)/u,
        () => is,
      );
      const after = numberBoard(now, before);
      const { tags } = readMarkup(before);

      // where a comment on each picture leads, by the picture it is on then
      return Object.fromEntries(
        tags.flatMap(({ openEnd, part, start }) => {
          if (part.tag !== 'img') return [];
          const found = resolve(readMarkup(after).body, addressOf(part));
          const fileIn = (text: string) => /src="([^"]+)"/u.exec(text)?.[ 1 ];
          const there =
            'element' in found
              ? fileIn(
                  new RegExp(
                    `<img[^>]*data-vellum="${ found.element.number }"[^>]*>`,
                    'u',
                  ).exec(after)?.[ 0 ] ?? '',
                )
              : 'gone';

          return [[ fileIn(before.slice(start, openEnd)), there ]];
        }),
      );
    };
    expect(
      rewritten(
        '<h2>Team</h2><img src="ann.png"><img src="bob.png"><b>and</b><img src="cat.png">',
        '<h2 class="q">Team</h2><img src="bob.png"><img src="ann.png"><b>and</b><img class="q" src="cat.png">',
      ),
    ).toEqual({
      'ann.png': 'ann.png',
      'bob.png': 'bob.png',
      'cat.png': 'gone',
    });
    // the one tick of a flat list went to the next line, and one of a card to the next card
    expect(
      rewritten(
        '<b>Monday</b><img src="tick.png"><b>Tuesday</b><b>Friday</b>',
        '<b>Monday</b><b>Tuesday</b><img src="tick.png"><b>Friday</b>',
      ),
    ).toEqual({ 'tick.png': 'gone' });
    expect(
      rewritten(
        '<div><b>Basic plan</b><img src="tick.png"></div><div><b>Large plan</b></div>',
        '<div><b>Basic plan</b></div><div><b>Large plan</b><img src="tick.png"></div>',
      ),
    ).toEqual({ 'tick.png': 'gone' });
    expect(
      rewritten(
        '<h2>Chart</h2><img src="cat.png"><p>words here</p>',
        '<h2>Chart</h2><img src="sales.png"><p>words here</p>',
      ),
    ).toEqual({ 'cat.png': 'gone' });
    // in a frame that nobody knows it may be another one, and that takes nothing from what stands beside it
    expect(
      rewritten(
        '<img src="hero.png"><h2 class="a">Our selected work</h2>',
        '<figure><img class="q" src="hero.png"></figure><h2 class="t">Our selected work</h2>',
      ),
    ).toEqual({ 'hero.png': 'gone' });
    // nobody can tell a new version of it from another picture with a name like it
    expect(
      rewritten(
        '<h2>Chart</h2><img src="a/hero.png"><p>words here</p>',
        '<h2>Chart</h2><img src="b/hero-v2.png"><p>words here</p>',
      ),
    ).toEqual({ 'a/hero.png': 'gone' });
  });

  it.each([
    [
      'by its words, whichever card has the background now',
      '<div style="background:url(dots.png)">Free plan</div><div>Pro plan</div>',
      '<div>Free plan</div><div style="background:url(dots.png)">Pro plan</div>',
      { 'Free plan': 'Free plan', 'Pro plan': 'Pro plan' },
    ],
    [
      'by its words, with the background of a card that went',
      '<div style="background:url(dots.png)">Free plan</div><div>Pro plan</div>',
      '<div style="background:url(dots.png)">Pro plan</div>',
      { 'Free plan': undefined, 'Pro plan': 'Pro plan' },
    ],
    [
      'by its words under another background, in other quotes',
      `<div style='background:url("cat.png")'>Welcome to it</div>`,
      '<div style="background:url(&quot;sales.png&quot;)">Welcome to it</div>',
      { 'Welcome to it': 'Welcome to it' },
    ],
    [
      'to the button of its row, when that alone has another label',
      '<div><b>One</b><button aria-label="Delete">x</button></div><div><b>Two</b><button aria-label="Delete">x</button></div>',
      '<div><b>One</b><button aria-label="Remove">x</button></div><div><b>Two</b><button aria-label="Delete">x</button></div>',
      { Onex: 'Onex', Twox: 'Twox', x: 'x' },
    ],
    [
      'by its words, whatever its label and whoever else has that',
      '<div><b>One</b><button title="Click me">Buy the whole plan</button></div><button title="Click me">Other one</button>',
      '<div><b>One</b><button title="Buy it">Buy the whole plan</button></div><button title="Click me">Other one</button>',
      { 'Buy the whole plan': 'Buy the whole plan', 'Other one': 'Other one' },
    ],
    [
      'to a strip of pictures that lost one of three, and to no strip under another background',
      '<div title="logos"><img src="a.svg"><img src="b.svg"><img src="c.svg"></div><b>and</b><div title="hero" style="background:url(cat.png)"><i></i></div>',
      '<div title="logos"><img src="a.svg"><img src="b.svg"><img src="d.svg"></div><b>and</b><div title="hero" style="background:url(dog.png)"><i></i></div>',
      { and: 'and', hero: undefined, logos: 'logos' },
    ],
    [
      'to neither of two buttons with other icons, the first gone and a new one last',
      '<div><button title="cut"><i class="cut"></i></button><button title="copy"><i class="copy"></i></button></div>',
      '<div class="q"><button class="q" title="copy"><i class="copy q"></i></button><button class="q" title="paste"><i class="paste q"></i></button></div>',
      { copy: undefined, cut: undefined },
    ],
    [
      'to the row with the same words, though its picture went to the next row',
      '<div><b>Why us of all</b><svg title="v"><path d="v"/></svg></div><div><b>How much is it</b></div>',
      '<div><b>Why us of all</b></div><div><b>How much is it</b><svg class="q" title="v"><path d="v"/></svg></div>',
      {
        'How much is it': 'How much is it',
        v:                undefined,
        'Why us of all':  'Why us of all',
      },
    ],
    [
      'to the count of its own row alone, and to no count beside it',
      '<ul><li title="A">Town A<i>1</i></li><li title="B">Town B<i title="ten">10</i><i title="ten">20</i></li></ul>',
      '<ul><li title="A">Town A<i>2</i></li><li title="B">Town B<i title="ten">20</i><i title="ten">5</i></li></ul>',
      { '1': '2', '10': undefined, '20': undefined },
    ],
    [
      'to no button that says the same in another card',
      '<div><b>Basic plan</b><button>Buy</button></div><div><b>Large plan</b></div>',
      '<div><b>Basic plan</b></div><div><b>Large plan</b><button>Buy</button></div>',
      {
        'Basic plan': 'Basic plan',
        Buy:          undefined,
        'Large plan': 'Large plan',
      },
    ],
    [
      'to one with another word in its place, though a neighbour that stayed shares as much with it',
      '<div><p>Free plan</p><p>Pro plan</p><p>Contact us</p></div>',
      '<div class="q"><p>Free plan</p><p>Team plan</p><p>Contact us</p></div>',
      { 'Free plan': 'Free plan', 'Pro plan': 'Team plan' },
    ],
    [
      'to no icon under another label, though it is the only one there',
      '<div><i title="Delete"></i></div>',
      '<div class="q"><i class="q" title="Export"></i></div>',
      { Delete: undefined },
    ],
    [
      'to neither of two pictures of one file that changed places',
      '<div><img src="ph.png" alt="Ann"></div><div><img src="ph.png" alt="Bob"></div>',
      '<div class="q"><img class="q" src="ph.png" alt="Bob"></div><div class="q"><img class="q" src="ph.png" alt="Ann"></div>',
      { Ann: undefined, Bob: undefined },
    ],
    [
      'to no picture with a name like it',
      '<img alt="hero-1" src="hero-1.png"><b>and</b><img alt="hero-2" src="hero-2.png">',
      '<img alt="hero-2" src="hero-2.webp"><b>and</b><img alt="hero-1" src="hero-1.webp">',
      { and: 'and', 'hero-1': undefined, 'hero-2': undefined },
    ],
    [
      'with the drawing of an icon that changed places, unless that is drawn anew too',
      '<svg aria-label="cut"><path d="M1"/></svg><b>and</b><svg aria-label="copy"><path d="M2"/></svg>',
      '<svg aria-label="copy"><path d="M2"/></svg><b>and</b><svg class="q" aria-label="cut"><path d="M1"/></svg>',
      { and: 'and', copy: undefined, cut: undefined },
    ],
  ])('go %s', (_what, was, is, pairs) => {
    const before = numberBoard(
      `<body>${ header }${ work('<h2>Work here</h2>', was) }${ footer }</body>`,
    );
    const after = numberBoard(
      before.replace(/(?<=<\/h2>).*(?=<\/section>)/u, () => is),
      before,
    );
    const [ old, now ] = [ before, after ].map(
      (html) =>
        new Map(
          readMarkup(html).tags.map(({ number, part }) => [
            number?.value,
            part.text ||
              part.attrs.alt ||
              part.attrs[ 'aria-label' ] ||
              part.attrs.title,
          ]),
        ),
    );
    expect(
      Object.fromEntries(
        [ ...(old ?? []) ].flatMap(([ number, words ]) =>
          words !== undefined && words in pairs
            ? [[ words, now?.get(number) ]]
            : [],
        ),
      ),
    ).toEqual(pairs);
  });

  it('go back to the ticks of very many rows, with a new row on top', () => {
    const rows = (look: string) =>
      Array.from(
        { length: 250 },
        (_, index) =>
          `<tr class="${ look }"><td class="${ look }">Town ${ index }</td><td>${ index % 2 ? '✓' : '' }</td></tr>`,
      ).join('');
    const page = (inside: string) =>
      `<body>${ header }${ work(`<table>${ inside }</table>`) }${ footer }</body>`;
    const before = numberBoard(page(rows('a')));
    const after = numberBoard(
      page(`<tr><td>New</td><td>✓</td></tr>${ rows('b') }`),
      before,
    );
    const rowsOf = (html: string) =>
      readMarkup(html)
        .tags.filter(({ part }) => part.tag === 'td')
        .map(({ number, part }) => [ number?.value, part.parent?.text ] as const);
    expect(rowsOf(after).slice(2)).toEqual(rowsOf(before));
  });

  it('go back into very many rows by what each says, under other classes and with a new one on top', () => {
    const rows = (look: string) =>
      Array.from(
        { length: 250 },
        (_, index) => `<div class="${ look }">Row of town ${ index }</div>`,
      ).join('');
    const before = numberBoard(
      `<body>${ header }${ work(rows('a')) }${ footer }</body>`,
    );
    const after = numberBoard(
      before.replace(
        /(?<=<section[^>]*>).*(?=<\/section>)/u,
        `<div>Another one on top</div>${ rows('b') }`,
      ),
      before,
    );
    const [ old, now ] = [ before, after ].map(wordsOfNumbers);
    const lost = [ ...(old ?? []) ].filter(
      ([ number, words ]) =>
        words.startsWith('Row') && now?.get(number) !== words,
    );
    expect(lost).toEqual([]);
  });

  it('are put back only where a comment holds too: two neighbours with new words each', () => {
    const before = numberBoard(
      `<body>${ header }${ work('<h2>Selected work</h2>', '<p>Read more</p>') }${ footer }</body>`,
    );
    const after = numberBoard(
      before.replace(
        /(?<=<section[^>]*>).*(?=<\/section>)/u,
        '<h2>Selected projects</h2><p>Read all</p>',
      ),
      before,
    );

    for (const { part } of readMarkup(before).tags)
      expect(resolve(readMarkup(after).body, addressOf(part))).toHaveProperty(
        'element',
      );
  });

  it('are never swapped between two cards that look the same', () => {
    const before = numberBoard(
      `<body>${ header }${ work('<h2>Work</h2>', card('1.png'), card('2.png')) }${ footer }</body>`,
    );
    const numberOf = (text: string, picture: string) =>
      new RegExp(`src="${ picture }"[^<]*<a[^>]* data-vellum="(\\w+)"`, 'u').exec(
        text.replaceAll(/<(\w+)( data-vellum="\w+")([^>]*)>/gu, '<$1$3$2>'),
      )?.[ 1 ];
    // the first card went, and one came after the second
    const after = numberBoard(
      before.replace(
        /<section.*<\/section>/u,
        work('<h2 class="b">Work</h2>', card('2.png'), card('3.png')),
      ),
      before,
    );

    expect(numberOf(before, '1.png')).toBeDefined();
    expect(after).not.toContain(numberOf(before, '1.png'));
    expect(numberOf(after, '2.png')).toBe(numberOf(before, '2.png'));
    expect(before).not.toContain(numberOf(after, '3.png'));
  });

  it('stay with the element when its block is copied', () => {
    const card = '<section><h2>Bio</h2><p>Ten years</p></section>';
    const before = numberBoard(`<body>${ card }<footer>end</footer></body>`);
    const block = /<section.*<\/section>/u.exec(before)?.[ 0 ] ?? '';
    const copy = block.replace('Bio', 'Life').replace('Ten', 'Two');
    const after = numberBoard(before.replace(block, copy + block), before);

    expect(after).toContain(block);
    expect(new Set(numbered(after).map(([ , number ]) => number)).size).toBe(7);
  });
});

describe('a comment on a numbered board', () => {
  const lines = [
    '<li n1>React for ten years</li>',
    '<li n2>TypeScript for nine</li>',
    '<li n3>Vite, since it came out</li>',
  ] as const;
  const [ react, typescript, vite ] = lines;
  const list = (...rows: string[]) =>
    `<h2 n9>Work</h2><ul n8>${ rows.join('') }</ul>`;
  const loop = (...rows: string[]) =>
    list(...rows.map((row) => row.replace(/ n\d/u, ' n5')));

  it.each([
    [
      'follows it when two rows swap',
      list(...lines),
      list(typescript, react, vite),
      'n2 TypeScript for nine',
    ],
    [
      'follows it to other words in its place',
      list(...lines),
      list(react, '<li n2>Swift now</li>', vite),
      'n2 Swift now',
    ],
    [
      'is moved when a new row has the same words in its place',
      list(...lines),
      list(react, '<li n7>TypeScript for nine</li>', vite),
      'moved: it is gone, or the one that looks like it$',
    ],
    [
      'is moved, and may have other words, when only they changed in its place',
      list(...lines),
      list(react, '<li n7>Swift now</li>', vite),
      'moved: it is gone, or has other words now$',
    ],
    [
      'is gone when nothing there looks like it',
      list(...lines),
      list(react, vite),
      'moved: it is gone from the board$',
    ],
    [
      'is moved when its number sits on another thing',
      list(...lines),
      `${ list(react, vite) }<footer n4><p n2>Write to me</p></footer>`,
      'moved',
    ],
    [
      'is moved when that thing lies in no named part, as the old one did',
      '<div n6><div>Work</div><div n2>TypeScript for nine</div></div>',
      '<div n6><div>Contact</div><div n2>Write me a letter</div></div>',
      'moved',
    ],
    [
      'stays with its row when the block is copied',
      list(...lines),
      list(...lines) + list(react, typescript.replace('nine', 'six'), vite),
      'n2 TypeScript for nine',
    ],
    [
      'keeps its row of a loop',
      loop(...lines),
      loop(vite, typescript, react),
      'n5 TypeScript for nine',
    ],
    [
      'is moved when its row of a loop is gone',
      loop(...lines),
      loop(react),
      'moved',
    ],
  ])('%s', (_what, before, now, expected) => {
    const [ was, is ] = [ before, now ].map(drawn);
    const from = was?.find(({ text }) => text.startsWith('TypeScript'));
    const found = from && resolve(rootOf(is), addressOf(from));
    const said =
      found && 'element' in found
        ? `${ found.element.number } ${ found.element.text }`
        : `moved: ${ found?.moved }`;

    expect(said).toMatch(new RegExp(expected, 'u'));
  });
});

/** the elements a board draws, `n1` for `data-vellum="n1"` */
it('keeps the words of a part apart to show, and as they stand to find it by', () => {
  const [ box, , , , plain ] = drawn(
    '<div><b>3</b><b>fish</b><i>live</i>, now</div><p>free tier</p>',
  );
  expect(box && addressOf(box)).toMatchObject({
    spoken: '3 fish live, now',
    text:   '3fishlive, now',
  });
  // the words of a field are no words of the box around it
  const [ form ] = drawn(
    '<div><b>Notes</b><textarea>draft</textarea><i>save</i></div>',
  );
  expect(form && addressOf(form)).toMatchObject({ spoken: 'Notes save' });
  expect(plain && addressOf(plain)).not.toHaveProperty('spoken');
});

const drawn = (html: string) =>
  readMarkup(
    `<body>${ html.replaceAll(/ (n\d)/gu, ' data-vellum="$1"') }</body>`,
  ).tags.map(({ part }) => part);
const rootOf = (parts: readonly Part[] | undefined): Part => {
  let part = parts?.[ 0 ];

  while (part?.parent) part = part.parent;
  if (!part) throw new Error('an empty board');

  return part;
};

describe('a board the designer saves while its numbers are written', () => {
  it.each([
    [
      'by a new file',
      (path: string, text: string) => {
        writeFileSync(`${ path }.next`, text);
        renameSync(`${ path }.next`, path);
      },
    ],
    [ 'in place', (path: string, text: string) => writeFileSync(path, text) ],
    [
      'a moment later, by a program that had it open',
      (path: string, text: string) => {
        const file = openSync(path, 'r+');
        setTimeout(() => writeSync(file, text), 50);
      },
    ],
  ])('keeps that save, made %s', async (_how, save) => {
    const path = join(mkdtempSync(join(tmpdir(), 'loupe-swap-')), 'a.dc.html');
    writeFileSync(path, '<p>first</p>');
    let isSaved = false;
    const text = await swapFile(
      path,
      (now) => {
        if (!isSaved) save(path, '<p>second</p>');
        isSaved = true;

        return now.replace('<p>', '<p n>');
      },
      unlinkSync,
    );

    expect(text).toBe('<p n>second</p>');
    expect(readFileSync(path, 'utf8')).toBe('<p n>second</p>');
  });
});

describe('a save that went into a file already put away', () => {
  it('is named by the next round, with where it lies', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'loupe-found-'));
    const path = join(dir, 'a.dc.html');
    writeFileSync(path, '<body><p>first</p></body>');
    const old = openSync(path, 'r+');
    const round = numberJob(dir, dir);

    while (!readFileSync(path, 'utf8').includes('data-vellum'))
      await new Promise(setImmediate);
    // two programs: one still writes into the old file, so it goes back, and one had just opened the new one
    const ours = openSync(path, 'r+');
    writeSync(old, '<body><p>other</p></body>');
    expect((await round).found).toEqual([]);
    writeSync(ours, '<body><p>last!');
    const { found } = await numberJob(dir, dir);

    expect(found.map(({ board }) => board)).toEqual([ 'a.dc.html' ]);
    expect(readFileSync(found[ 0 ]?.path ?? '', 'utf8')).toContain('last!');
    expect(readFileSync(path, 'utf8')).toContain('other');
    expect((await numberJob(dir, dir)).found).toEqual([]);
  });
});

it('writes no copy of a board through a link that leads out of the copies', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'loupe-copy-'));
  const outside = join(mkdtempSync(join(tmpdir(), 'loupe-out-')), 'theirs');
  writeFileSync(outside, 'theirs');
  writeFileSync(join(dir, 'a.dc.html'), '<p>mine</p>');
  mkdirSync(copiesOf(dir), { recursive: true });
  symlinkSync(outside, join(copiesOf(dir), 'a.dc.html'));

  expect(await numberJob(dir, dir)).toMatchObject({
    failed: [{ board: 'a.dc.html' }],
  });
  expect(readFileSync(outside, 'utf8')).toBe('theirs');
});

it('puts no old board through a link made after the round, and lives on', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'loupe-late-'));
  const outside = mkdtempSync(join(tmpdir(), 'loupe-out-'));
  writeFileSync(join(dir, 'a.dc.html'), '<p>mine</p>');
  vi.useFakeTimers({ toFake: [ 'setTimeout' ] });
  const warn = vi.spyOn(console, 'warn').mockReturnValue();
  const round = numberJob(dir, dir);

  while (vi.getTimerCount() < 1) await new Promise(setImmediate);
  await vi.advanceTimersByTimeAsync(200);
  await round;
  symlinkSync(outside, join(copiesOf(dir), 'kept'));
  // a throw in here has nobody to catch it: the server would end
  await vi.advanceTimersByTimeAsync(6000);
  vi.useRealTimers();

  expect(readdirSync(outside)).toEqual([]);
  expect(warn).toHaveBeenCalledOnce();
  warn.mockRestore();
});

describe('a board whose numbering was cut off half way', () => {
  it('is back in its place', () => {
    const dir = mkdtempSync(join(tmpdir(), 'loupe-cut-'));
    const path = join(dir, 'a.dc.html');
    writeFileSync(path, '<p>mine</p>');
    // the kill comes between the old file moving aside and the new one going in
    const { signal } = spawnSync(process.execPath, [
      '--input-type=module',
      '-e',
      `import fs from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
fs.linkSync = () => process.kill(process.pid, 'SIGKILL');
syncBuiltinESMExports();
const { swapFile } = await import(${ JSON.stringify(new URL('./swap-file.ts', import.meta.url).href) });
await swapFile(${ JSON.stringify(path) }, () => 'new', () => {});`,
    ]);

    expect(signal).toBe('SIGKILL');
    expect(existsSync(path)).toBe(false);
    restoreBoards(dir, dir);
    expect(readFileSync(path, 'utf8')).toBe('<p>mine</p>');
    expect(readdirSync(dir)).toEqual([ 'a.dc.html' ]);
  });

  it('gets the end of a slow save, and stays deleted once it was deleted', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'loupe-cut-'));
    const [ slow, gone ] = [ 'a.dc.html', 'b.dc.html' ].map((name) =>
      join(dir, name),
    ) as [string, string];

    for (const path of [ slow, gone ]) writeFileSync(path, '<p>half</p>');
    const save = openSync(slow, 'a');
    // the process ends before anybody looks at the old files again
    vi.useFakeTimers({ toFake: [ 'setTimeout' ] });
    const swaps = [ slow, gone ].map((path) =>
      swapFile(path, (now) => now.replace('<p>', '<p n>'), unlinkSync),
    );

    while (vi.getTimerCount() < 2) await new Promise(setImmediate);
    await vi.advanceTimersByTimeAsync(200);
    await Promise.all(swaps);
    vi.useRealTimers();
    // some disks count time in steps
    await new Promise((resolve) => {
      setTimeout(resolve, 20);
    });
    writeSync(save, '<p>whole</p>');
    closeSync(save);
    unlinkSync(gone);
    const later = vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 60_000);
    restoreBoards(dir, dir);
    later.mockRestore();

    expect(readdirSync(dir)).toEqual([ 'a.dc.html' ]);
    expect(readFileSync(slow, 'utf8')).toBe('<p>half</p><p>whole</p>');
  });
});

const numbered = (text: string) =>
  [ ...text.matchAll(/<(\w+) data-vellum="(\w+)"/gu) ].map(
    ([ , tag = '', number = '' ]) => [ tag, number ] as const,
  );

/** each number → the words that stand on its element alone */
const wordsOfNumbers = (text: string) =>
  new Map(
    [ ...text.matchAll(/ data-vellum="(\w+)"[^>]*>([^<]*)/gu) ].map(
      ([ , number = '', words = '' ]) => [ number, words ] as const,
    ),
  );

/** each number → its row by name and its tag */
const placesOf = (text: string) =>
  new Map(
    text.split('<li').flatMap((part, index) => {
      const row = index === 0 ? '' : `${ /<b[^>]*>(\w+)/u.exec(part)?.[ 1 ] } `;

      return numbered(index === 0 ? part : `<li${ part }`).map(
        ([ tag, number ]) => [ number, `${ row }${ tag }` ] as const,
      );
    }),
  );
