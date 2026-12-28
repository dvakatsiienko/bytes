import {
  mkdirSync,
  mkdtempSync,
  openSync,
  readFileSync,
  renameSync,
  symlinkSync,
  writeFileSync,
  writeSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

import { addressOf, resolve } from '../../wire/index.ts';
import type { Part } from '../../wire/index.ts';
import { copiesOf } from './copies.ts';
import { readMarkup } from './markup.ts';
import { numberDesign, writeNumbers } from './number-design.ts';
import { numberScreen } from './number-screen.ts';

describe('the hidden numbers', () => {
  it('change nothing else in a screen, and nothing at all the second time', () => {
    const screen = `<!doctype html><script>"<body><b>code</b>"</script><body><x-dc><helmet><style>a>b{}</style></helmet>
<!-- <i>not</i> <u>drawn</u> --><h1 title="a > b">Work</h1>
<sc-for list="{{rows}}" as="row"><li class='x'>{{row.name}}</li></sc-for>
<svg><path d="M0"/></svg><IMG src=a.png><p>1 < 2</p></x-dc>
<script>"<b>code</b>"</script></body>`;
    const text = numberScreen(screen);

    expect(text.replaceAll(/ data-vellum="[a-z][a-z0-9]{5}"/gu, '')).toBe(
      screen,
    );
    expect(numbered(text).map(([ tag ]) => tag)).toEqual([
      'h1',
      'li',
      'svg',
      'IMG',
      'p',
    ]);
    expect(new Set(numbered(text).map(([ , number ]) => number)).size).toBe(5);
    expect(numberScreen(text, text)).toBe(text);
  });

  it('go back to a screen written anew without them, and never onto another element', () => {
    const row = (name: string, years: number) =>
      `<li><b>${ name }</b><span>${ years }</span></li>`;
    const page = (heading: string, rows: string[]) =>
      `<body><section><h2>${ heading }</h2><ul>${ rows.join('') }</ul></section></body>`;
    const before = numberScreen(
      page('Years with', [
        row('React', 10),
        row('TypeScript', 9),
        row('Vite', 8),
      ]),
    );
    // a year on, with a new row in front
    const now = numberScreen(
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
    const before = numberScreen(`<body>${ was }</body>`);
    const after = numberScreen(`<body>${ is }</body>`, before);
    const [ , first = '' ] =
      numbered(before).find(([ name ]) => name === tag) ?? [];

    expect(first).not.toBe('');
    expect(after).not.toContain(first);
  });

  it('stay with the element when its block is copied', () => {
    const card = '<section><h2>Bio</h2><p>Ten years</p></section>';
    const before = numberScreen(`<body>${ card }<footer>end</footer></body>`);
    const block = /<section.*<\/section>/u.exec(before)?.[ 0 ] ?? '';
    const copy = block.replace('Bio', 'Life').replace('Ten', 'Two');
    const after = numberScreen(before.replace(block, copy + block), before);

    expect(after).toContain(block);
    expect(new Set(numbered(after).map(([ , number ]) => number)).size).toBe(7);
  });
});

describe('a comment on a numbered screen', () => {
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
      'moved',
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
        : 'moved';

    expect(said).toMatch(expected);
  });
});

/** the elements a screen draws, `n1` for `data-vellum="n1"` */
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
  if (!part) throw new Error('an empty screen');

  return part;
};

describe('a screen the designer saves while its numbers are written', () => {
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
    const path = join(mkdtempSync(join(tmpdir(), 'lens-swap-')), 'a.dc.html');
    writeFileSync(path, '<p>first</p>');
    let isSaved = false;
    const { text } = await writeNumbers(path, (now) => {
      if (!isSaved) save(path, '<p>second</p>');
      isSaved = true;

      return now.replace('<p>', '<p n>');
    });

    expect(text).toBe('<p n>second</p>');
    expect(readFileSync(path, 'utf8')).toBe('<p n>second</p>');
  });
});

it('writes no copy of a screen through a link that leads out of the copies', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'lens-copy-'));
  const outside = join(mkdtempSync(join(tmpdir(), 'lens-out-')), 'theirs');
  writeFileSync(outside, 'theirs');
  writeFileSync(join(dir, 'a.dc.html'), '<p>mine</p>');
  mkdirSync(copiesOf(dir), { recursive: true });
  symlinkSync(outside, join(copiesOf(dir), 'a.dc.html'));

  expect(await numberDesign(dir, dir)).toMatchObject({
    failed: [{ screen: 'a.dc.html' }],
  });
  expect(readFileSync(outside, 'utf8')).toBe('theirs');
});

const numbered = (text: string) =>
  [ ...text.matchAll(/<(\w+) data-vellum="(\w+)"/gu) ].map(
    ([ , tag = '', number = '' ]) => [ tag, number ] as const,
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
