/**
 * How wide words are with no page, against the page: `node canvas-words.mjs <port>`.
 * the table's own letters and fonts, 200 lines of words on one line each, and 300
 * parts of the sizes the layout gives them, drawn: no word cut, none past its
 * edge. And the sample drawings, each level closed: each arrow runs on the page as `routesOf` says.
 * In its own temp folder. Exit 1 on a miss.
 */
import {
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import {
  drawParts,
  FACES,
  routesOf,
  seenWith,
  sizeFor,
  widthOf,
} from '../../../../layout/index.ts';
import { randomFrom } from '../../../../layout/random.ts';
import { FONTS, LETTERS } from '../../../../layout/widths.ts';
import {
  ALL_LETTERS,
  fontsOn,
  openPage,
  widthsOn,
} from '../../../../scripts/words-measure.ts';
import { textOf } from '../../../../server/canvas/canvas-file.ts';
import { serveCanvas } from './canvas-server.mjs';
import { app, drive } from './drive.mjs';

const port = Number(process.argv[ 2 ]);
if (!port) {
  console.error('canvas-words: <port>');
  process.exit(2);
}
const root = mkdtempSync(join(tmpdir(), 'vellum-canvas-words-'));

for (const dir of [ 'frame/vellum', 'jobs' ])
  mkdirSync(join(root, dir), { recursive: true });
const session = `canvas-words-${ port }`;
const { ab, check, js, tally, until } = drive(
  port,
  join(root, 'jobs/none'),
  session,
);

// the same words on every run
const random = randomFrom(62);
const pick = (from) => from[ random(from.length) ];
const some = (from, count) =>
  Array.from({ length: count }, () => pick(from)).join(' ');
const PLAIN =
  'the agent draws a canvas and dima reads it fjord AVATAR Type To. illicit WWW Wave, (yes) 10:45 100% «quote» it’s — e.g. a/b/c left-to-right x=y+1 server/canvas/edit.ts'.split(
    ' ',
  );
const UKRAINIAN =
  'щоб їжак ґанок з’їв сьогодні ЩЕ Європа відповідь, Київ малюнок ШЛЮЗ стрілка частина'.split(
    ' ',
  );
const MARKS = '🙂 🚀 ✅ 👩‍💻 🇺🇦 ❤️ 👍🏽 → ⌘K ⇧F4 ✓ ★ ≤20 № €9'.split(' ');
const ASIAN = [ '語', '日本語', '한국어', 'ア', '図面を描く', '矢印。' ];
const LONG = [
  'Donaudampfschifffahrtsgesellschaftskapitän',
  'https://github.com/dvakatsiienko/bytes/pull/253',
  'WWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWW',
  'частина'.repeat(8),
  'a-b_c.d'.repeat(9),
];
const KINDS = [
  [ 'plain', PLAIN ],
  [ 'Ukrainian', UKRAINIAN ],
  [ 'emoji and signs', [ ...MARKS, ...PLAIN ]],
  [ 'wide letters', [ ...ASIAN, ...PLAIN ]],
  [ 'long words', [ ...LONG, ...PLAIN, ...UKRAINIAN ]],
];

const server = await serveCanvas({
  ...process.env,
  PORT:         String(port),
  VELLUM_DATA:  join(root, 'data'),
  VELLUM_JOBS:  join(root, 'jobs'),
  VELLUM_REPOS: join(root, 'frame'),
});
try {
  // parts as the layout would size them, in the canvas file by hand: it is the page that is asked
  const parts = {};
  let y = 0;

  for (let index = 1; index <= 300; index += 1) {
    const [ , from ] = KINDS[ index % KINDS.length ];
    const kind = [ 'box', 'box', 'box', 'circle', 'text' ][ random(5) ];
    const look = kind === 'box' ? pick([ undefined, 'card', 'pill' ]) : undefined;
    const lines = Array.from({ length: 1 + random(3) }, () =>
      some(from, 1 + random(7)),
    );
    const text = lines.join('\n');
    const sized = sizeFor(kind, { look, text });
    if (!('size' in sized)) continue;
    const id = `${ kind === 'text' ? 't' : kind[ 0 ] }${ index }`;
    parts[ id ] = {
      at:   [ (index % 8) * 360, y ],
      ...(look ? { look } : {}),
      size: sized.size,
      text,
    };
    if (index % 8 === 7) y += 400;
  }
  writeFileSync(
    join(root, 'frame/vellum/words.canvas.json'),
    JSON.stringify({ ...parts, version: 1 }),
  );

  const page = await openPage(`http://localhost:${ port }/canvas/words`, session);
  check(
    'the mac draws with the fonts the table was taken from',
    JSON.stringify(await fontsOn(page, ALL_LETTERS)) === JSON.stringify(FONTS),
    await fontsOn(page, ALL_LETTERS),
    FONTS,
  );
  const off = [];

  for (const [ key, widths ] of Object.entries(LETTERS)) {
    const cut = key.lastIndexOf(' ');
    const [ face, first ] = [ key.slice(0, cut), key.slice(cut + 1) ];
    const from = Number.parseInt(first, 16);
    const known = widths.split(' ').map(Number);
    const seen = await widthsOn(
      page,
      face,
      known.map((_, index) => String.fromCodePoint(from + index)),
    );

    for (const [ index, width ] of known.entries())
      if (Math.abs(width - seen[ index ]) > 1)
        off.push(
          `${ face } ${ String.fromCodePoint(from + index) } ${ width } → ${ seen[ index ] }`,
        );
  }
  check(
    'every letter is as wide as the table says',
    off.length === 0,
    off.length,
    off.slice(0, 20),
  );

  for (const [ name, from ] of KINDS) {
    const lines = Array.from({ length: 40 }, () => some(from, 1 + random(9)));
    const ratios = [];

    for (const face of Object.keys(FACES)) {
      const seen = await widthsOn(page, face, lines);

      for (const [ index, line ] of lines.entries())
        ratios.push({
          face,
          line,
          ratio: seen[ index ] / 64 / widthOf(line, face),
          spare: widthOf(line, face) - seen[ index ] / 64,
        });
    }
    ratios.sort((a, b) => a.ratio - b.ratio);
    // letters that move together, as in «AVATAR», do it by their size
    const isFar = ({ face, ratio, spare }) =>
      ratio < 0.9 && spare > (8 * FACES[ face ].size) / 14;
    check(
      `${ name }: 40 lines in every face need no more than the table says, and at most a tenth less, or 8 px of 14 px letters on a short one (${ ratios[ 0 ].ratio.toFixed(3) } to ${ ratios.at(-1).ratio.toFixed(3) })`,
      ratios.at(-1).ratio <= 1 && !ratios.some(isFar),
      ratios.find(isFar) ?? ratios[ 0 ],
      ratios.at(-1),
    );
  }
  page.close();

  ab('open', `http://localhost:${ port }/canvas/words`);
  ab('set', 'viewport', '1400', '900');
  const drawn = () =>
    js(() => document.querySelectorAll('.react-flow__node').length);
  const count = Object.keys(parts).length;
  await until(drawn, (nodes) => nodes === count);
  const cut = js(() =>
    [ ...document.querySelectorAll('.react-flow__node') ].flatMap((node) => {
      const words = node.querySelector('span');
      const shape = node.querySelector('[data-id]');
      const range = document.createRange();
      range.selectNodeContents(words);
      const zoom = shape.getBoundingClientRect().width / shape.offsetWidth;
      const box = shape.getBoundingClientRect();
      const isRound = node.dataset.id.startsWith('c');
      const past = [ ...range.getClientRects() ].filter(
        ({ bottom, left, right, top, width }) => {
          if (width === 0) return false;
          if (!isRound) return left < box.left - 1 || right > box.right + 1;
          const x =
            Math.max(
              box.x + box.width / 2 - left,
              right - box.x - box.width / 2,
            ) /
            (box.width / 2);
          const middle = box.y + box.height / 2;
          // the letters stand in the middle 14 of a line's 20 px
          const y =
            Math.max(0, Math.max(middle - top, bottom - middle) - 3 * zoom) /
            (box.height / 2);

          return x * x + y * y > 1;
        },
      );

      return words.scrollHeight > words.clientHeight + 1 || past.length > 0
        ? [
            [
              node.dataset.id,
              shape.offsetWidth,
              shape.offsetHeight,
              words.scrollHeight,
              words.clientHeight,
              past.length,
              words.textContent,
            ],
          ]
        : [];
    }),
  );
  check(
    `${ count } parts of the layout's sizes: no word cut, none past its edge`,
    drawn() === count && count > 200 && cut.length === 0,
    drawn(),
    cut.length,
    cut.slice(0, 6),
  );

  for (const sample of readdirSync(join(app, 'layout/samples'))) {
    const { canvas } = drawParts(
      readFileSync(join(app, 'layout/samples', sample), 'utf8'),
    );
    const name = sample.replace('.parts', '');
    writeFileSync(
      join(root, 'frame/vellum', `${ name }.canvas.json`),
      textOf(canvas),
    );
    const routes = [ ...routesOf(seenWith(canvas, new Set()).parts) ];
    ab('open', `http://localhost:${ port }/canvas/${ name }`);
    const seen = await until(
      () =>
        js(() =>
          [ ...document.querySelectorAll('.react-flow__edge') ].map((edge) => {
            const { id } = edge.dataset;
            const words = document.querySelector(
              `.react-flow__edgelabel-renderer [data-id="${ id }"]`,
            );
            const d = edge
              .querySelector('.react-flow__edge-path')
              .getAttribute('d');
            // its corners are the first point, the one each bend turns round, and the last
            const corners = [
              ...d.matchAll(
                /[MQ](?<x>[-\d.]+) (?<y>[-\d.]+)|L(?<lastX>[-\d.]+) (?<lastY>[-\d.]+)$/gu,
              ),
            ].map(
              ({ groups }) =>
                `${ groups.x ?? groups.lastX },${ groups.y ?? groups.lastY }`,
            );

            // what stands right before each line's end in the middle of a word
            const ends = [];
            const letters = [ ...(words?.childNodes ?? []) ].flatMap((node) =>
              [ ...(node.data ?? '') ].map((letter, at) => {
                const range = document.createRange();
                range.setStart(node, at);
                range.setEnd(node, at + 1);

                return { letter, top: range.getBoundingClientRect().top };
              }),
            );

            for (const [ at, { letter, top }] of letters.entries()) {
              const next = letters[ at + 1 ];
              if (next && /^\S\S$/u.test(letter + next.letter))
                if (next.top - top > 1) ends.push(letter);
            }

            return [
              id,
              corners.join(' '),
              words
                ? [
                    words.offsetHeight,
                    words.scrollWidth - words.offsetWidth,
                    ends.join(''),
                  ]
                : null,
            ];
          }),
        ),
      (edges) => edges.length === routes.length,
    );
    const said = routes.map(([ id, { corners }]) => [
      id,
      corners.map(({ x, y }) => `${ x },${ y }`).join(' '),
    ]);
    const wrong = said.filter(([ id, way ]) => {
      const [ , drawn, words ] = seen.find(([ one ]) => one === id) ?? [];
      const asked = routes.find(([ one ]) => one === id)[ 1 ].words;

      return (
        drawn !== way ||
        (words &&
          (words[ 0 ] > asked.h || words[ 1 ] > 0 || !/^[-/]*$/u.test(words[ 2 ])))
      );
    });
    check(
      `${ name }: ${ routes.length } arrows run on the page as the command says, their words in the room they were given, and a path ends a line after a slash`,
      seen.length === routes.length && wrong.length === 0,
      wrong,
      seen,
    );
  }
  if (process.argv[ 3 ]) ab('screenshot', process.argv[ 3 ]);
} finally {
  ab('close');
  server.kill();
  rmSync(root, { force: true, recursive: true });
}
tally('canvas words');
