/**
 * The pictures of the design boards on a canvas: `node canvas-pictures.mjs <port>`.
 * Nine boards, among them one that never rests, one with a broken script and one
 * 6,000 px high; a stylesheet two of them share, saved ten times; a file that was
 * missing; a server killed while a picture is taken. Then the page,
 * where each comes by itself. All in its own temp folder. Exit 1 on a miss.
 */
import { spawnSync } from 'node:child_process';
import {
  mkdirSync,
  mkdtempSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { faultsOf, sizeFor } from '../../../../layout/index.ts';
import { textOf } from '../../../../server/canvas/canvas-file.ts';
import { serveCanvas } from './canvas-server.mjs';
import { drive } from './drive.mjs';

const port = Number(process.argv[ 2 ]);
if (!port) {
  console.error('canvas-pictures: <port>');
  process.exit(2);
}
const root = mkdtempSync(join(tmpdir(), 'vellum-canvas-pictures-'));
const takes = join(root, 'jobs/own/takes');
const { ab, check, js, rest, tally, until } = drive(
  port,
  join(root, 'none'),
  `canvas-pictures-${ port }`,
);
const browser = 'agent-browser';
const url = `http://localhost:${ port }/api/canvases`;
const canvas = `${ url }/map`;

mkdirSync(takes, { recursive: true });
mkdirSync(join(root, 'frame'));
mkdirSync(join(root, 'jobs/own/replies'));
const page = (body, head = '') =>
  `<!doctype html><html><head><style>body{margin:0;background:rgb(200,0,0)}@media (prefers-color-scheme:dark){body{background:rgb(0,0,200)}}</style>${ head }</head><body>${ body }</body></html>`;
const shared = '<link rel="stylesheet" href="shared.css">';
const boards = {
  'broken.dc.html':  [ 900, 600, page('<script>throw new Error("no")</script>') ],
  'high.dc.html':    [ 1440, 6000, page('<p>high</p>') ],
  'missing.dc.html': [
    800,
    600,
    page('m', '<link rel="stylesheet" href="late.css">'),
  ],
  'one.dc.html':      [ 1440, 900, page('one', shared) ],
  'p1.dc.html':       [ 1440, 900, page('1') ],
  'p2.dc.html':       [ 1440, 900, page('2') ],
  'p3.dc.html':       [ 900, 1200, page('3') ],
  'restless.dc.html': [
    900,
    600,
    page(
      '<i id="i"></i><script>setInterval(()=>{i.textContent=Date.now()},20)</script>',
    ),
  ],
  'two.dc.html': [ 1440, 900, page('two', shared) ],
};
writeFileSync(join(takes, 'shared.css'), 'p{color:red}');

for (const [ file, [ , , text ]] of Object.entries(boards))
  writeFileSync(join(takes, file), text);
writeFileSync(join(takes, 'low.dc.html'), page('low'));
writeFileSync(
  join(takes, 'canvas.json'),
  JSON.stringify({
    boards: Object.fromEntries(
      Object.entries({ ...boards, 'low.dc.html': [ 1440, 420 ] }).map(
        ([ file, [ w, h ]]) => [ file, { h, w, x: 0, y: 0 }],
      ),
    ),
  }),
);
writeFileSync(
  join(root, 'jobs/own/asks.json'),
  JSON.stringify({ asks: [], boards: 'takes', round: 1 }),
);
const serve = () =>
  serveCanvas({
    ...process.env,
    PORT:         String(port),
    VELLUM_DATA:  join(root, 'data'),
    VELLUM_JOBS:  join(root, 'jobs'),
    VELLUM_REPOS: join(root, 'frame'),
  });
const post = async (path, body) =>
  (
    await fetch(`${ url }${ path }`, {
      body:    JSON.stringify(body),
      headers: { 'content-type': 'application/json' },
      method:  'POST',
    })
  ).json();
const now = async () => {
  const said = await (await fetch(`${ canvas }/boards`)).json();

  return Object.fromEntries(
    Object.entries(said).map(([ id, one ]) => [
      one.file,
      { id, ...one.pictures },
    ]),
  );
};
const png = async (id, theme) =>
  Buffer.from(
    await (await fetch(`${ canvas }/boards/${ id }/${ theme }.png`)).arrayBuffer(),
  );
/** width and height, as the file says */
const sizeOf = (bytes) => [ bytes.readUInt32BE(16), bytes.readUInt32BE(20) ];
const isWhole = (bytes) =>
  bytes.subarray(1, 4).toString() === 'PNG' &&
  bytes.subarray(-8, -4).toString() === 'IEND';
let server;
let looking;

try {
  server = await serve();
  await post('', {
    draw: Object.keys(boards)
      .map((file, n) => `board b${ n } own/${ file }: ${ file }`)
      .join('\n'),
    name: 'map',
    repo: 'frame',
  });
  const before = readdirSync(join(root, 'jobs/own'), {
    recursive: true,
  }).length;
  const all = await now();
  const ids = Object.values(all).map(({ id }) => id);
  await rest(1500);
  check(
    'no picture is taken of what nobody looks at',
    Object.values(await now()).every(({ dark, light }) => !dark && !light),
  );
  let theme = 'light';
  const look = () =>
    post('/map/boards/in-view', { ids, theme }).catch(() => undefined);
  looking = setInterval(look, 4000);
  const started = Date.now();
  await look();
  const first = async (wanted) => {
    let seen = await now();

    while (
      Object.values(seen).some((one) => !one[ wanted ]) &&
      Date.now() - started < 60_000
    ) {
      await rest(300);
      seen = await now();
    }

    return seen;
  };
  const light = await first('light');
  const took = Date.now() - started;
  check(
    `nine boards have their picture within 30 s: ${ (took / 1000).toFixed(1) } s`,
    took < 30_000 &&
      Object.values(light).every((one) => one.light && !one.dark),
    light,
  );
  const sizes = {};

  for (const file of [ 'one.dc.html', 'p3.dc.html', 'high.dc.html' ])
    sizes[ file ] = sizeOf(await png(light[ file ].id, 'light'));
  check(
    'a picture has the page’s own shape, the whole of it',
    sizes[ 'one.dc.html' ].join() === '1440,900' &&
      sizes[ 'p3.dc.html' ].join() === '900,1200' &&
      // the long side is held to 2,400
      sizes[ 'high.dc.html' ].join() === '576,2400',
    sizes,
  );

  for (let save = 0; save < 10; save += 1) {
    writeFileSync(join(takes, 'shared.css'), `p{color:rgb(${ save },0,0)}`);
    await rest(1000);
  }
  const saved = Date.now();
  writeFileSync(join(takes, 'late.css'), 'body{color:red}');
  const seen = new Map();

  while (Date.now() - saved < 13_000) {
    for (const [ file, one ] of Object.entries(await now()))
      seen.set(file, (seen.get(file) ?? new Set()).add(one.light));
    await rest(250);
  }
  const news = Object.fromEntries(
    [ ...seen ].map(([ file, times ]) => [ file, times.size - 1 ]),
  );
  check(
    'a stylesheet saved ten times gives the two boards that share it one new picture each, a file that was missing gives its board one, and the others get none',
    Object.entries(news).every(
      ([ file, count ]) => count === (/^(?:one|two|missing)/u.test(file) ? 1 : 0),
    ),
    news,
  );

  theme = 'dark';
  await look();
  const killed = await until(now, (is) =>
    Object.values(is).some((one) => one.dark),
  );
  server.kill('SIGKILL');
  await rest(300);
  server = await serve();
  const whole = [];

  for (const { id } of Object.values(killed))
    whole.push(isWhole(await png(id, 'light')));
  await look();
  const again = await first('dark');

  for (const { dark, id } of Object.values(again))
    whole.push(dark !== undefined && isWhole(await png(id, 'dark')));
  check(
    'a server killed while it takes them leaves each old picture whole, and goes on with the rest',
    whole.length === 18 && whole.every(Boolean),
    whole,
  );
  const { id } = again[ 'p1.dc.html' ];
  check(
    'light and dark are two pictures',
    !(await png(id, 'light')).equals(await png(id, 'dark')),
  );
  check(
    'nothing is written in the job or the repo',
    readdirSync(join(root, 'jobs/own'), { recursive: true }).length ===
      before + 1 &&
      readdirSync(join(root, 'frame'), { recursive: true }).length === 2,
    readdirSync(join(root, 'frame'), { recursive: true }),
  );
  // the page itself: it tells what is in view, and each name gives way to its picture
  await post('', {
    draw: Object.keys(boards)
      .map((file, n) => `board b${ n } own/${ file }: board ${ file }`)
      .join('\n'),
    name: 'seen',
    repo: 'frame',
  });
  const opened = Date.now();
  ab('set', 'viewport', '1440', '900');
  ab('open', `http://localhost:${ port }/canvas/seen`);
  const drawn = () =>
    js(() => ({
      names:    document.querySelectorAll('.react-flow__node-board').length,
      pictures: [ ...document.querySelectorAll('.react-flow__node img') ]
        .filter((image) => image.complete && image.naturalWidth > 0)
        .map((image) => {
          const { height, width } = image.getBoundingClientRect();

          return Math.abs(
            width / height / (image.naturalWidth / image.naturalHeight) - 1,
          );
        }),
    }));
  const atFirst = await until(drawn, ({ names }) => names === 9);
  let there = atFirst;

  while (there.pictures.length < 9 && Date.now() - opened < 30_000) {
    ab('mouse', 'wheel', '4');
    await rest(200);
    there = drawn();
  }
  check(
    `on the page nine names give way to their pictures while it pans, each in its page’s own shape: ${ ((Date.now() - opened) / 1000).toFixed(1) } s`,
    atFirst.names === 9 &&
      there.pictures.length === 9 &&
      // the high one stands in a part no narrower than its title needs
      there.pictures.filter((off) => off < 0.03).length >= 8,
    atFirst,
    there,
  );

  // on a low wide page a title takes its lines from the picture, and the command says of each size what the page shows
  const shape = [ 1440, 420 ];
  const texts = [
    'the overview of every round he answered this week',
    'the overview of every round he answered this week, with all that he took back since then and the words he gave for it',
  ].map((text) => ({ board: 'own/low.dc.html', text }));
  const parts = new Map();

  for (const [ row, part ] of texts.entries()) {
    const { size } = sizeFor('board', part, new Map([[ part.board, shape ]]));

    for (const [ column, high ] of [ size[ 1 ], 100, 80, 60 ].entries())
      parts.set(`d${ parts.size + 1 }`, {
        at:   [ column * 360, row * 260 ],
        size: [ size[ 0 ], high ],
        ...part,
      });
  }
  writeFileSync(join(root, 'frame/vellum/titles.canvas.json'), textOf(parts));
  ab('open', `http://localhost:${ port }/canvas/titles`);
  const titles = () =>
    js(() =>
      [ ...document.querySelectorAll('.react-flow__node-board') ].map((node) => {
        const words = node.querySelector('[data-words]');
        const image = node.querySelector('img');

        return {
          id:    node.dataset.id,
          isCut: words.scrollHeight > words.clientHeight + 1,
          lines: Math.round(words.scrollHeight / 20),
          strip: image?.naturalWidth > 0 ? image.offsetHeight : 0,
        };
      }),
    );
  const shown = await until(
    titles,
    (all) => all.filter(({ strip }) => strip > 0).length >= 3,
    30_000,
  );
  const cut = new Set(
    faultsOf(parts)
      .filter(({ is }) => is === 'words cut')
      .map((one) => one.parts[ 0 ]),
  );
  check(
    `titles of ${ shown[ 0 ]?.lines } and ${ shown[ 4 ]?.lines } lines on a page of 1,440 by 420 stand whole over it, and in lower parts the page cuts the ${ cut.size } the command names`,
    shown.length === 8 &&
      [ 0, 4 ].every((at) => !shown[ at ].isCut && shown[ at ].strip > 80) &&
      shown[ 0 ].lines === 2 &&
      shown[ 4 ].lines === 3 &&
      cut.size > 0 &&
      shown.every(({ id, isCut }) => isCut === cut.has(id)),
    shown,
    [ ...cut ],
  );
  ab('close');
  await rest(2500);
  const open = spawnSync(browser, [ 'session', 'list' ], {
    encoding: 'utf8',
  }).stdout;
  check(
    'its browser is closed once all are taken',
    !open.includes(`vellum-boards-${ server.pid }`),
    open,
  );
} catch (error) {
  check(
    'the check itself ran to its end',
    false,
    String(error?.stack ?? error),
  );
} finally {
  clearInterval(looking);
  server?.kill('SIGKILL');
  rmSync(root, { force: true, recursive: true });
}
tally('canvas-pictures');
