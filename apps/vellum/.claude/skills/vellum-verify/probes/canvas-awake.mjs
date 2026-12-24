/**
 * A design board that is woken on a canvas: `node canvas-awake.mjs <port>`. By a
 * press and by Enter; words typed in it while the canvas is panned and zoomed
 * round it, an agent edits, deletes the part and a new picture comes; a board
 * that tries to move the canvas; Esc, a press beside it, another board. All in
 * its own temp folder. Exit 1 on a miss.
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { serveCanvas } from './canvas-server.mjs';
import { app, drive } from './drive.mjs';

const port = Number(process.argv[ 2 ]);
if (!port) {
  console.error('canvas-awake: <port>');
  process.exit(2);
}
const root = mkdtempSync(join(tmpdir(), 'vellum-canvas-awake-'));
const takes = join(root, 'jobs/own/takes');
const { ab, check, inBoard, js, pressButton, press, rest, tally, type, until } =
  drive(port, join(root, 'none'), `canvas-awake-${ port }`);
const canvas = `http://localhost:${ port }/api/canvases/map`;

/** it tells the page all it holds, so the check knows without a look inside */
const TELLS = `<script>
const tell = () => parent.postMessage({ clicks, name, scroll: Math.round(scrollY), words: line.value }, '*');
let clicks = 0;
document.addEventListener('input', tell);
document.addEventListener('scroll', tell);
document.addEventListener('click', () => { clicks += 1; tell(); });
</script>`;
const page = (name, more = '') =>
  `<!doctype html><html><body style="margin:0;height:2400px;background:#fff"><textarea id="line" autofocus style="position:absolute;left:300px;top:200px;width:600px;height:200px;font-size:30px"></textarea><p id="low" tabindex="0" style="position:absolute;top:2300px">low</p><script>name = '${ name }'</script>${ TELLS }${ more }</body></html>`;
/** it pulls at the page round it with all that can move a page */
const PULLS =
  "<script>setInterval(() => { low.scrollIntoView(); low.focus(); location.hash = '#low'; scrollBy(0, 400); }, 150)</script>";
const boards = {
  'a.dc.html':     [ 1440, 900, page('a') ],
  'b.dc.html':     [ 900, 1200, page('b') ],
  'pulls.dc.html': [ 1440, 900, page('pulls', PULLS) ],
};
mkdirSync(takes, { recursive: true });
mkdirSync(join(root, 'frame'));
mkdirSync(join(root, 'jobs/own/replies'));

for (const [ file, [ , , text ]] of Object.entries(boards))
  writeFileSync(join(takes, file), text);
writeFileSync(
  join(takes, 'canvas.json'),
  JSON.stringify({
    boards: Object.fromEntries(
      Object.entries(boards).map(([ file, [ w, h ]]) => [
        file,
        { h, title: file, w, x: 0, y: 0 },
      ]),
    ),
  }),
);
writeFileSync(
  join(root, 'jobs/own/asks.json'),
  JSON.stringify({ asks: [], boards: 'takes', round: 1 }),
);
const post = async (url, body) =>
  (
    await fetch(url, {
      body:    JSON.stringify(body),
      headers: { 'content-type': 'application/json' },
      method:  'POST',
    })
  ).json();
/** how the drawing lies, what is awake and what was heard from it */
const now = () =>
  js(() => {
    const sheet = document.querySelector('[data-awake]');
    const { height, width, x, y } = sheet?.getBoundingClientRect() ?? {};

    return {
      awake:    document.querySelectorAll('[data-awake] iframe').length,
      box:      sheet && { height, width, x, y },
      focus:    document.activeElement?.tagName,
      heard:    globalThis.heard?.at(-1),
      path:     location.pathname,
      // nothing round it may be scrolled, however it was asked for
      scrolled: [ ...document.querySelectorAll('*') ]
        .filter((one) => one.scrollTop !== 0 || one.scrollLeft !== 0)
        .map(
          (one) =>
            `${ one.tagName }.${ one.className } ${ one.scrollTop } ${ one.scrollLeft }`,
        ),
      src:  sheet?.querySelector('iframe')?.getAttribute('src'),
      view: document.querySelector('.react-flow__viewport').style.transform,
    };
  });
const middle = (id) =>
  js((it) => {
    const { height, width, x, y } = document
      .querySelector(`.react-flow__node[data-id="${ it }"]`)
      .getBoundingClientRect();

    return [ x + width / 2, y + height / 2 ];
  }, id);
const status = async (path) =>
  (await fetch(`http://localhost:${ port }${ path }`)).status;
const wheel = ([ x, y ], dy) => {
  ab('mouse', 'move', String(x), String(y));
  ab('mouse', 'wheel', String(dy));
};
let server;

try {
  server = await serveCanvas({
    ...process.env,
    PORT:         String(port),
    VELLUM_DATA:  join(root, 'data'),
    VELLUM_JOBS:  join(root, 'jobs'),
    VELLUM_REPOS: join(root, 'frame'),
  });
  await post(`http://localhost:${ port }/api/canvases`, {
    draw: 'board a own/a.dc.html: the first\nboard b own/b.dc.html: the second\nboard p own/pulls.dc.html: it pulls\nboard n own/none.dc.html: not there\nbox x: beside them\na -> b\n',
    name: 'map',
    repo: 'frame',
  });
  const [ a, b, pulls, none ] = [ 'd1', 'd2', 'd3', 'd4' ];
  ab('set', 'viewport', '1440', '900');
  ab('open', `http://localhost:${ port }/canvas/map`);
  await until(
    () => js(() => document.querySelectorAll('.react-flow__node').length),
    (count) => count === 5,
  );
  js(() => {
    globalThis.heard = [];
    addEventListener('message', ({ data }) => {
      if (data?.name) globalThis.heard.push(data);
    });
  });
  await rest(400);
  const isUp = (one) => one.awake === 1 && one.focus === 'IFRAME';
  const isDown = (one) => one.awake === 0 && !one.box;
  const isStill = async () => {
    let last = now();

    for (let tries = 0; tries < 15; tries += 1) {
      await rest(150);
      const next = now();
      if (next.view === last.view) return next;
      last = next;
    }

    return last;
  };

  press(middle(a));
  await rest(400);
  const picked = await isStill();
  check(
    'a press picks a board and wakes none',
    picked.path === `/canvas/map/${ a }` && isDown(picked),
    picked,
  );
  const isPressed = await pressButton('wake it');
  await until(now, isUp);
  await rest(500);
  const woken = await isStill();
  check(
    'one press on «wake it» and it fills the window, with the keys in it',
    isPressed &&
      isUp(woken) &&
      woken.box.height > 700 &&
      woken.box.x >= 0 &&
      woken.box.y >= 0 &&
      woken.box.y + woken.box.height <= 900,
    woken,
  );
  press([
    woken.box.x + (woken.box.width * 600) / 1440,
    woken.box.y + (woken.box.height * 300) / 900,
  ]);
  type('kept');
  const typed = await until(now, (one) => one.heard?.words === 'kept');
  check(
    'it takes a click and what he types',
    typed.heard?.words === 'kept' && typed.heard.clicks === 1,
    typed,
  );

  wheel([ 720, 450 ], 200);
  const inside = await until(now, (one) => one.heard?.scroll > 0);
  wheel([ 720, 450 ], 9000);
  wheel([ 720, 450 ], 900);
  await rest(400);
  check(
    'a wheel in it scrolls it alone, past its end too',
    inside.heard.scroll > 0 &&
      now().view === woken.view &&
      now().scrolled.length === 0,
    inside,
    now(),
  );
  const edge = [ 12, 450 ];
  wheel(edge, 60);
  await rest(300);
  ab('mouse', 'move', ...edge.map(String));
  ab('mouse', 'down');
  ab('mouse', 'move', '200', '500');
  ab('mouse', 'move', '700', '520');
  ab('mouse', 'up');
  await rest(300);
  const panned = now();
  js(() => document.querySelector('[aria-label="zoom out"]').click());
  js(() => document.querySelector('[aria-label="zoom out"]').click());
  const zoomed = await isStill();
  const edit = (change) => post(`${ canvas }/edit`, change);
  const said = await edit({
    at:   [ 2000, 2000 ],
    does: 'move',
    id:   'one',
    part: a,
  });
  writeFileSync(join(takes, 'a.dc.html'), `${ page('a') }<!-- saved -->`);
  await rest(1500);
  const moved = now();
  // he was beside it since: one press, and it is his again
  press([ moved.box.x + 300, moved.box.y + 300 ]);
  const isAgain = await until(now, (one) => one.focus === 'IFRAME');
  wheel([ moved.box.x + 300, moved.box.y + 300 ], -9000);
  await until(now, (one) => one.heard?.scroll === 0);
  const gone = await edit({ does: 'delete', id: 'two', part: a });
  await rest(1200);
  const left = now();
  press([ left.box.x + left.box.width / 2, left.box.y + left.box.height / 3 ]);
  type('!');
  const still = await until(now, (one) => one.heard?.words.includes('!'));
  check(
    'a drag and a wheel beside it, a zoom, an agent that moves its part, saves its file and deletes the part: it runs on, his words in it and it does not move',
    Math.abs(panned.box.x - woken.box.x - 688) < 20 &&
      zoomed.view !== panned.view &&
      moved.view === zoomed.view &&
      JSON.stringify(left.box) === JSON.stringify(zoomed.box) &&
      left.src === woken.src &&
      panned.focus === 'SECTION' &&
      isAgain.focus === 'IFRAME' &&
      said.is === 'saved' &&
      gone.is === 'saved' &&
      still.heard?.words === 'kept!',
    { gone, left, moved, panned, said, still, woken, zoomed },
  );
  // its part is gone by now, and its button is not
  await pressButton('let it go');
  const let1 = await until(now, isDown);
  await rest(300);
  check(
    '«let it go» lets it go, its address is dead and his own place stays',
    isDown(let1) &&
      (await status(woken.src)) === 404 &&
      now().view === left.view,
    let1,
  );
  await edit({ does: 'undo', id: 'three' });

  ab('open', `http://localhost:${ port }/canvas/map/${ b }`);
  await until(
    () => js(() => document.querySelectorAll('.react-flow__node').length),
    (count) => count >= 4,
  );
  js(() => {
    globalThis.heard = [];
    addEventListener('message', ({ data }) => {
      if (data?.name) globalThis.heard.push(data);
    });
  });
  await rest(800);
  const before = await isStill();
  ab('press', 'Enter');
  await until(now, isUp);
  await rest(500);
  const second = await isStill();
  // a browser gives no frame of another origin its autofocus
  ab('press', 'Tab');
  type('by keys');
  const keyed = await until(now, (one) => one.heard?.words === 'by keys');
  check(
    'Enter wakes the one he picked, and he types at once',
    isUp(second) &&
      keyed.heard?.words === 'by keys' &&
      keyed.heard.name === 'b',
    second,
    keyed,
  );
  await pressButton('comment');
  press([ second.box.x + 200, second.box.y + 300 ]);
  const line = await until(
    () => js(() => document.activeElement?.tagName),
    (tag) => tag === 'TEXTAREA',
  );
  const talked = now();
  check(
    'with the comment pointer a press on it opens a line, and it runs on',
    line === 'TEXTAREA' && talked.awake === 1 && talked.src === second.src,
    line,
    talked,
  );
  ab('press', 'Escape');
  await rest(200);
  if (js(() => document.querySelector('.drawing').dataset.pointing) === '')
    await pressButton('comment');
  await rest(200);
  press(
    js(() => {
      for (let y = 100; y < 800; y += 20)
        for (let x = 5; x < 1435; x += 20)
          if (document.elementFromPoint(x, y)?.matches('.react-flow__pane'))
            return [ x, y ];
    }),
  );
  const let2 = await until(now, isDown);
  const back = await isStill();
  check(
    'a press beside it lets it go, and he is back where he was, the board still picked',
    isDown(let2) &&
      back.view === before.view &&
      back.path === `/canvas/map/${ b }`,
    before,
    back,
  );
  press(middle(pulls));
  await rest(500);
  await pressButton('wake it');
  await until(now, isUp);
  await rest(600);
  const quiet = await isStill();
  await rest(1200);
  const pulled = now();
  check(
    'a board that scrolls, focuses and leads to its own end moves nothing round it',
    isUp(quiet) &&
      pulled.heard?.scroll > 0 &&
      pulled.view === quiet.view &&
      pulled.scrolled.length === 0 &&
      JSON.stringify(pulled.box) === JSON.stringify(quiet.box),
    quiet,
    pulled,
  );
  ab('open', `http://localhost:${ port }/canvas/map`);
  await rest(1200);
  check(
    'a page that goes lets its board go',
    (await status(pulled.src)) === 404,
  );
  press(middle(pulls));
  await rest(300);
  ab('press', 'Enter');
  await until(now, isUp);
  ab('set', 'viewport', '900', '700');
  await rest(400);
  ab('press', 'Escape');
  await until(now, isDown);
  await isStill();
  const out = js(
    () =>
      [ ...document.querySelectorAll('.react-flow__node[data-id="d3"]') ].filter(
        (node) => {
          const { bottom, left, right, top } = node.getBoundingClientRect();

          return (
            left < 0 || top < 0 || right > innerWidth || bottom > innerHeight
          );
        },
      ).length,
  );
  check(
    'in a window made smaller meanwhile the board he let go is whole in sight',
    out === 0,
    out,
    now(),
  );
  ab('open', `http://localhost:${ port }/canvas/map/${ none }`);
  await rest(1200);
  ab('press', 'Enter');
  await rest(300);
  const bar = js(() => document.querySelector('.drawing output')?.innerText);
  check(
    'one that is not there says why, and does not wake',
    isDown(now()) && bar === 'own has no board none.dc.html',
    bar,
    now(),
  );

  // a comment that asks is open beside it, and the board says his Esc itself while he types
  const asked = execFileSync(
    process.execPath,
    [
      'cli/vellum.ts',
      'canvas',
      'map',
      'comments',
      'open',
      '--as',
      'clio',
      '--ask',
      a,
      'Shall I delete it?',
    ],
    {
      cwd:      app,
      encoding: 'utf8',
      env:      {
        ...process.env,
        VELLUM_DATA:  join(root, 'data'),
        VELLUM_JOBS:  join(root, 'jobs'),
        VELLUM_REPOS: join(root, 'frame'),
        VELLUM_URL:   `http://localhost:${ port }`,
      },
    },
  );
  const number = Number(/#(\d+) is on/u.exec(asked)?.[ 1 ]);
  ab('set', 'viewport', '1440', '900');
  ab('open', `http://localhost:${ port }/canvas/map/${ a }`);
  await rest(1200);
  // the list of comments is away until he asks for it
  js(() => {
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'p' }));
  });
  await rest(300);
  ab('press', 'Enter');
  await until(now, isUp);
  press(
    js((one) => {
      const { height, width, x, y } = document
        .querySelector(`[data-comment="${ one }"] [data-topic]`)
        .getBoundingClientRect();

      return [ x + width / 2, y + height / 2 ];
    }, number),
  );
  await rest(700);
  const { box } = now();
  press([ Math.max(box.x, 0) + 60, box.y + 60 ]);
  await until(now, isUp);
  js(() => {
    const look = setInterval(() => {
      if (document.querySelector('[data-awake]')) return;
      clearInterval(look);
      setTimeout(() => {
        window.isTyped = true;

        for (const key of [ 'a', 'r', 'Enter' ])
          document.body.dispatchEvent(
            new KeyboardEvent('keydown', {
              bubbles:    true,
              cancelable: true,
              key,
              shiftKey:   key !== 'Enter',
            }),
          );
      }, 200);
    }, 20);
  });
  inBoard('[data-awake] iframe', () => parent.postMessage('vellum: esc', '*'));
  await rest(900);
  const { comments } = await (await fetch(canvas)).json();
  const isOpen = js(
    (one) =>
      document.querySelector(`[data-comment="${ one }"] textarea`) !== null,
    number,
  );
  check(
    'let go by its own word while he types, his next keys answer no comment that is open',
    isOpen &&
      js(() => window.isTyped === true) &&
      comments.find((one) => one.number === number).words.length === 1,
    isOpen,
    comments,
    now(),
  );
  // and once his hands rested a moment they are the page's again
  await rest(1000);
  js(() => {
    document.body.dispatchEvent(
      new KeyboardEvent('keydown', {
        bubbles:    true,
        cancelable: true,
        key:        'Enter',
      }),
    );
  });
  const { words } = await until(
    async () =>
      (await (await fetch(canvas)).json()).comments.find(
        (one) => one.number === number,
      ),
    (one) => one.words.length === 2,
  );
  check('a second of rest later his Enter ticks it', words.length === 2, words);

  // the same with no comment open: what changes the drawing
  ab('open', `http://localhost:${ port }/canvas/map/${ a }`);
  await rest(1200);
  const parts = async () =>
    JSON.stringify((await (await fetch(canvas)).json()).parts);
  const was = await parts();
  ab('press', 'Enter');
  await until(now, isUp);
  js(() => {
    window.wasHeard = 0;
    const look = setInterval(() => {
      if (document.querySelector('[data-awake]')) return;
      clearInterval(look);
      // he types on, by keys that do nothing here, for longer than the rest takes
      const walk = setInterval(() => {
        document.body.dispatchEvent(
          new KeyboardEvent('keydown', {
            bubbles:    true,
            cancelable: true,
            key:        'Shift',
          }),
        );
      }, 200);
      setTimeout(() => {
        clearInterval(walk);

        for (const [ key, more ] of [
          [ 'ArrowRight', { altKey: true }],
          [ 'z', { metaKey: true }],
          [ 'Delete', {}],
          [ 'Backspace', {}],
        ]) {
          const event = new KeyboardEvent('keydown', {
            bubbles:    true,
            cancelable: true,
            key,
            ...more,
          });
          document.body.dispatchEvent(event);
          window.wasHeard += 1;
        }
        document.body.dispatchEvent(
          new KeyboardEvent('keyup', { bubbles: true, key: 'Alt' }),
        );
      }, 1500);
    }, 20);
  });
  inBoard('[data-awake] iframe', () => parent.postMessage('vellum: esc', '*'));
  await rest(2600);
  check(
    'let go by its own word while he types, his next keys move, delete and take back nothing',
    js(() => window.wasHeard === 4) && (await parts()) === was,
    now(),
  );
} catch (error) {
  check(
    'the check itself ran to its end',
    false,
    String(error?.stack ?? error),
  );
} finally {
  ab('close');
  server?.kill('SIGKILL');
  rmSync(root, { force: true, recursive: true });
}
tally('canvas-awake');
