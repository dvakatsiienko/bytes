import { mkdtempSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

import { numberBoard } from './number-board.ts';
import { swapFile } from './swap-file.ts';

describe('the hidden numbers', () => {
  it('change nothing else in a board, and nothing at all the second time', () => {
    const board = `<!doctype html><body><x-dc><helmet><style>a>b{}</style></helmet>
<!-- <i>not</i> <u>drawn</u> --><h1 title="a > b">Work</h1>
<sc-for list="{{rows}}" as="row"><li class='x'>{{row.name}}</li></sc-for>
<svg><path d="M0"/></svg><IMG src=a.png><p>1 < 2</p></x-dc>
<script>"<b>code</b>"</script></body>`;
    const { text } = numberBoard(board);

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
    expect(numberBoard(text, text).text).toBe(text);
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
    ).text;
    // a year on, with a new row in front
    const now = numberBoard(
      page('Years with', [
        row('AI', 2),
        row('React', 11),
        row('TypeScript', 10),
        row('Vite', 9),
      ]),
      before,
    ).text;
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

  it('stay with the element when its block is copied', () => {
    const card = '<section><h2>Bio</h2><p>Ten years</p></section>';
    const before = numberBoard(`<body>${ card }<footer>end</footer></body>`).text;
    const block = /<section.*<\/section>/u.exec(before)?.[ 0 ] ?? '';
    const copy = block.replace('Bio', 'Life').replace('Ten', 'Two');
    const after = numberBoard(before.replace(block, copy + block), before).text;

    expect(after).toContain(block);
    expect(new Set(numbered(after).map(([ , number ]) => number)).size).toBe(7);
  });
});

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
  ])('keeps that save, made %s', async (_how, save) => {
    const path = join(mkdtempSync(join(tmpdir(), 'loupe-swap-')), 'a.dc.html');
    writeFileSync(path, '<p>first</p>');
    let isSaved = false;
    const text = await swapFile(path, (now) => {
      if (!isSaved) save(path, '<p>second</p>');
      isSaved = true;

      return now.replace('<p>', '<p n>');
    });

    expect(text).toBe('<p n>second</p>');
    expect(readFileSync(path, 'utf8')).toBe('<p n>second</p>');
  });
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
