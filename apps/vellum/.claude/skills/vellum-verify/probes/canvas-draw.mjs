/**
 * A drawing from a parts file, by the real command: `node canvas-draw.mjs <port>`.
 * The samples with no server up; a file that can't be laid out, a name that
 * is taken; a server killed in the middle, twelve times: there whole or not there;
 * a drawing changed by hand, tidied and taken back, with two windows open; the words' size when all of it is in sight;
 * pictures of it, light and dark. All in its own temp folder. Exit 1 on a miss.
 */
import { execFile, execFileSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { rectsOf } from '../../../../layout/index.ts';
import { readCanvas } from '../../../../server/canvas/canvas-file.ts';
import { isFree, serveCanvas } from './canvas-server.mjs';
import { app, drive } from './drive.mjs';

const port = Number(process.argv[ 2 ]);
if (!port) {
  console.error('canvas-draw: <port>');
  process.exit(2);
}
// `stop` ends whatever answers there, so nobody else may from the start
if (!(await isFree(port))) throw new Error(`port ${ port } is taken`);
const root = mkdtempSync(join(tmpdir(), 'vellum-canvas-draw-'));

for (const dir of [ 'frame', 'bytes', 'jobs' ]) mkdirSync(join(root, dir));
const url = `http://localhost:${ port }`;
const { VELLUM_URL: _others, ...inherited } = process.env;
const env = {
  ...inherited,
  PORT:         String(port),
  VELLUM_DATA:  join(root, 'data'),
  VELLUM_JOBS:  join(root, 'jobs'),
  VELLUM_REPOS: `${ join(root, 'frame') }:${ join(root, 'bytes') }`,
};
const { ab, check, js, tally, until } = drive(
  port,
  join(root, 'jobs/none'),
  `canvas-draw-${ port }`,
);
const two = drive(port, join(root, 'jobs/none'), `canvas-draw-${ port }-two`);
const samples = join(app, 'layout/samples');
const fileOf = (name) => join(root, 'frame/vellum', `${ name }.canvas.json`);
const textOf = (name) => readFileSync(fileOf(name), 'utf8');

/** it means the server of its own port, and starts it when none is up */
const vellum = (args, { input } = {}) =>
  new Promise((resolve) => {
    const child = execFile(
      process.execPath,
      [ 'cli/vellum.ts', 'canvas', ...args ],
      { cwd: app, env },
      (error, out, err) =>
        resolve({ code: error?.code ?? 0, err: err.trim(), out: out.trim() }),
    );
    child.stdin.end(input ?? '');
  });
const health = () =>
  fetch(`${ url }/api/health`).then(
    (answer) => answer.json(),
    () => undefined,
  );
/** the server a command started is no child of this script; its health said its pid */
const stop = async () => {
  const { pid } = (await health()) ?? {};
  if (pid) process.kill(pid, 'SIGKILL');
  await until(health, (is) => is === undefined);
};

try {
  const names = readdirSync(samples).map((one) => one.replace('.parts', ''));

  // the first one starts the server
  for (const name of names) {
    const { code, err, out } = await vellum([
      name,
      'draw',
      'frame',
      join(samples, `${ name }.parts`),
    ]);
    const read = existsSync(fileOf(name))
      ? readCanvas(textOf(name))
      : { is: 'gone' };
    const checked = await vellum([ name, 'check' ]);
    const lengths =
      read.is === 'good'
        ? [ ...read.canvas.values() ].flatMap(({ at = [], size = [] }) => [
            ...at,
            ...size,
          ])
        : [ 1 ];
    check(
      `${ name }: drawn with one command, every place and size on the 4 px grid, nothing reads badly`,
      code === 0 &&
        out.includes(`/canvas/${ name }`) &&
        lengths.every((one) => one % 4 === 0) &&
        checked.code === 0,
      code,
      err,
      out,
      checked,
    );
  }

  const before = names.map(textOf);
  const bad = 'box a: one\nbox b: two\na -> c';
  const long = `box a: one\ncard b: ${ 'far too many words '.repeat(30) }`;
  const said = [
    await vellum([ 'bad', 'draw', 'frame', '-' ], { input: bad }),
    await vellum([ 'long', 'draw', 'frame', '-' ], { input: long }),
    await vellum([ 'chain', 'draw', 'frame', '-' ], { input: 'box a' }),
    await vellum([ 'chain', 'draw', 'bytes', '-' ], { input: 'box a' }),
    await vellum([ 'other', 'draw', 'nowhere', '-' ], { input: 'box a' }),
    await vellum([ 'other', 'draw', 'frame', join(root, 'none.parts') ]),
  ];
  check(
    'a file with a slip, one with too many words, a name that is taken, a repo or a file that is not there: refused, each with its reason, and no canvas changed or made',
    said.every(({ code, out }) => code !== 0 && out === '') &&
      said[ 0 ].err.includes('line 3, «a -> c»: no part has the name c') &&
      said[ 1 ].err.includes('line 2: the words of b take') &&
      said[ 2 ].err.includes('chain is in frame already') &&
      said[ 3 ].err.includes('chain is in frame already') &&
      names.map(textOf).join() === before.join() &&
      readdirSync(join(root, 'frame/vellum')).length === names.length,
    said,
    readdirSync(join(root, 'frame/vellum')),
  );

  // one part taken off the grid by hand: the answer says it, and so does the check
  const moved = await vellum([ 'chain', 'move', 'b2', '20,0' ]);
  const checked = await vellum([ 'chain', 'check' ]);
  check(
    'a part moved on another by hand is saved, the answer names what reads badly, and the check does with exit 1',
    moved.code === 0 &&
      moved.out.includes('b1 and b2 lie on each other') &&
      checked.code === 1 &&
      checked.err.includes('b1 and b2 lie on each other'),
    moved,
    checked,
  );

  // b2 lies on b1 now, by hand; more words in one, one with no place, and the check finds things to mend
  const partsNow = () => readCanvas(textOf('chain')).canvas;
  const wordsNow = () =>
    JSON.stringify(
      [ ...partsNow() ].map(([ id, { from, text, to }]) => [ id, from, to, text ]),
    );
  await vellum([ 'chain', 'change', 'b3', 'a lane '.repeat(12).trim() ]);
  const added = await vellum([ 'chain', 'add', 'box', 'nobody', 'placed', 'it' ]);
  const [ old, words, held ] = [
    textOf('chain'),
    wordsNow(),
    partsNow().get('b2').at,
  ];

  // each window writes down every drawing it shows, one a frame
  const watch = ({ ab: run, js: read, until: wait }) => {
    run('set', 'viewport', '1440', '900');
    run('open', `${ url }/canvas/chain/b2`);

    return wait(
      () =>
        read(() => {
          const now = () =>
            [ ...document.querySelectorAll('.react-flow__node') ]
              .map(({ dataset, style }) => `${ dataset.id } ${ style.transform }`)
              .toSorted()
              .join('; ');
          if (now() === '') return 0;
          globalThis.shown = [ now() ];
          const look = () => {
            if (globalThis.shown.at(-1) !== now()) globalThis.shown.push(now());
            requestAnimationFrame(look);
          };
          look();

          return document.querySelectorAll('.react-flow__node').length;
        }),
      (count) => count >= 7,
    );
  };
  const windows = [{ ab, js, until }, two ];

  for (const one of windows) await watch(one);
  const tidied = await vellum([ 'chain', 'tidy' ]);
  const sound = await vellum([ 'chain', 'check' ]);
  const seen = [];

  for (const { js: read, until: wait } of windows)
    seen.push(
      await wait(
        () => read(() => globalThis.shown),
        (shown) => shown?.length > 1,
      ),
    );
  check(
    'tidied: nothing reads badly, the part put there by hand stands where it was, every id, word and arrow is as before, and both windows show all the new places in one step',
    added.code === 0 &&
      tidied.code === 0 &&
      sound.code === 0 &&
      wordsNow() === words &&
      partsNow().get('b2').at.join() === held.join() &&
      textOf('chain') !== old &&
      seen.every((shown) => shown?.length === 2),
    added,
    tidied,
    sound,
    seen,
  );
  const inSight = two.js(() => {
    const box = document
      .querySelector('.react-flow__node[data-id="b2"]')
      ?.getBoundingClientRect();

    return (
      box &&
      box.x >= 0 &&
      box.right <= innerWidth &&
      box.y >= 0 &&
      box.bottom <= innerHeight
    );
  });
  const back = await vellum([ 'chain', 'undo' ]);
  const isOld = textOf('chain') === old;
  await vellum([ 'chain', 'tidy' ]);
  const tidy = textOf('chain');
  await vellum([ 'chain', 'change', 'b1', 'another wish' ]);
  const own = await vellum([ 'chain', 'undo' ]);
  const isTidy = textOf('chain') === tidy;
  check(
    'the link to it still shows it; one undo gives every old place back, the overlap too; after another edit the undo takes that one, and the tidy stands',
    inSight === true &&
      back.code === 0 &&
      isOld &&
      back.out.includes('b1 and b2 lie on each other') &&
      own.code === 0 &&
      isTidy,
    inSight,
    back,
    isOld,
    own,
  );
  await vellum([ 'chain', 'move', 'b4', partsNow().get('b2').at.join() ]);
  const heap = textOf('chain');
  const stuck = await vellum([ 'chain', 'tidy' ]);
  const isKept = textOf('chain') === heap;
  await vellum([ 'chain', 'free', 'b4' ]);
  const freed = await vellum([ 'chain', 'tidy' ]);
  check(
    'two put on each other by hand: nothing changes and both are named; one of them freed, it works',
    stuck.code === 1 &&
      stuck.err.includes('b2 covers the title of b4') &&
      isKept &&
      freed.code === 0 &&
      (await vellum([ 'chain', 'check' ])).code === 0,
    stuck,
    isKept,
    freed,
  );
  two.ab('close');

  // all of it in sight at 1,440 by 900: a part's words at least 11 px high on screen, an arrow's 10
  ab('set', 'viewport', '1440', '900');
  const small = [];

  for (const name of names.filter((one) => one !== 'chain')) {
    ab('open', `${ url }/canvas/${ name }`);
    const zoom = await until(
      () =>
        js(() =>
          Number(
            /scale\((?<zoom>[\d.]+)\)/u.exec(
              document.querySelector('.react-flow__viewport')?.style.transform,
            )?.groups?.zoom,
          ),
        ),
      (one) => one > 0,
    );
    if (!(14 * zoom >= 11 && 12 * zoom >= 10)) small.push([ name, zoom ]);
  }
  check(
    'the words are large enough to read when all of it is in sight at 1,440 by 900',
    small.length === 0,
    small,
  );

  // what the pictures show is read from their own pixels, by the parts of the file
  const tool = 'lsappinfo';
  const front = () =>
    process.platform === 'darwin'
      ? execFileSync(tool, [ 'front' ], { encoding: 'utf8' }).trim()
      : '';
  const atFront = front();
  const fronts = new Set();
  const watching = setInterval(() => fronts.add(front()), 100);
  const taken = [];

  for (const asked of [[], [ 'dark' ], [ 's1' ], [ 'b1', 'dark' ]]) {
    const start = performance.now();
    const said = await vellum([ 'two-sections', 'picture', ...asked ]);
    taken.push({ ...said, asked, ms: performance.now() - start });
  }
  clearInterval(watching);
  const drawing = readCanvas(textOf('two-sections')).canvas;
  const whole = rectsOf(drawing);
  // nothing of this drawing reaches further out than its parts
  const corner = [ 'x', 'y' ].map(
    (side) => Math.min(...[ ...whole.values() ].map((one) => one[ side ])) - 48,
  );
  ab('open', `${ url }/canvas`);
  const off = [];

  for (const { asked, out } of taken.slice(0, 2)) {
    const png = existsSync(out) ? readFileSync(out).toString('base64') : '';
    const inside = [ ...whole ].filter(([ id ]) => id.startsWith('b'));
    js((data) => {
      globalThis.picture = undefined;
      const image = new Image();
      image.addEventListener('load', () => {
        const canvas = new OffscreenCanvas(image.width, image.height);
        const ink = canvas.getContext('2d');
        ink.drawImage(image, 0, 0);
        globalThis.picture = { ink, w: image.width };
      });
      image.src = `data:image/png;base64,${ data }`;
    }, png);
    await until(
      () => js(() => globalThis.picture?.w ?? 0),
      (wide) => wide > 0,
    );
    const right =
      Math.max(...[ ...whole.values() ].map(({ w, x }) => x + w)) + 48;
    const steps = js(
      (parts, [ left, top ], end) => {
        const { ink, w } = globalThis.picture;
        const sharp = w / (end - left);
        const at = (x, y) =>
          [
            ...ink.getImageData((x - left) * sharp, (y - top) * sharp, 1, 1)
              .data,
          ].slice(0, 3);

        // from just outside its left edge to just inside
        return parts.map(([ id, { h, x, y }]) => {
          const [ out, own ] = [ at(x - 5, y + h * 0.7), at(x + 5, y + h * 0.7) ];

          return [
            id,
            Math.max(...own.map((one, index) => Math.abs(one - out[ index ]))),
          ];
        });
      },
      inside,
      corner,
      right,
    );
    off.push(
      ...steps.filter(([ , step ]) => step < 8).map((one) => [ asked, one ]),
    );
  }
  check(
    `pictures of all, a section and a part, light and dark: each a png within 5 s, ${ Math.round(Math.max(...taken.map(({ ms }) => ms))) } ms at most, its path alone, every box where the file has it, the window in front stays`,
    taken.every(
      ({ code, err, ms, out }) =>
        code === 0 &&
        !err.includes('px high') &&
        ms < 5000 &&
        /^\/\S+\.png$/u.test(out) &&
        readFileSync(out).subarray(1, 4).toString() === 'PNG',
    ) &&
      off.length === 0 &&
      [ ...fronts ].every((one) => one === atFront),
    taken,
    off,
    [ atFront, ...fronts ],
  );
  const none = await vellum([ 'two-sections', 'picture', 'b99' ]);
  // an id goes in as it was printed, on either side of the theme
  const marked = await vellum([ 'two-sections', 'picture', 'dark', 'b99~k3f9' ]);
  check(
    'a picture of a part that is not there: refused by its name, and no path',
    [ marked, none ].every(
      ({ code, err, out }) =>
        code === 1 && out === '' && /there is no b99(?!~)/u.test(err),
    ),
    marked,
    none,
  );

  ab('close');

  // a big one takes longest, so a kill meets it in the middle
  const big = Array.from(
    { length: 160 },
    (_, n) => `box n${ n }: part ${ n }${ n % 8 === 7 ? '\nnext' : '' }`,
  ).join('\n');
  await stop();
  const found = [];

  for (let time = 0; time < 12; time += 1) {
    const name = `kill-${ time }`;
    const server = await serveCanvas(env);
    // the command's own call, without the time a command takes to start
    const drawn = fetch(`${ url }/api/canvases`, {
      body:    JSON.stringify({ draw: big, name, repo: 'frame' }),
      headers: { 'content-type': 'application/json' },
      method:  'POST',
    }).catch(() => undefined);
    const gone = new Promise((resolve) => {
      server.on('exit', resolve);
    });
    // a new store looks for a late file for 300 ms first; the drawing and the write come after it
    setTimeout(() => server.kill('SIGKILL'), 320 + time * 9);
    await Promise.all([ drawn, gone ]);
    const read = existsSync(fileOf(name))
      ? readCanvas(textOf(name))
      : undefined;
    found.push(
      read === undefined
        ? 'none'
        : read.is === 'good' && read.canvas.size === 160
          ? 'whole'
          : 'torn',
    );
  }
  check(
    `a server killed twelve times while it draws 160 parts: ${ found.filter((one) => one === 'none').length } not there, ${ found.filter((one) => one === 'whole').length } whole, none torn`,
    !found.includes('torn') &&
      found.includes('none') &&
      found.includes('whole'),
    found,
  );
} finally {
  await stop();
  rmSync(root, { force: true, recursive: true });
}
tally('canvas draw');
