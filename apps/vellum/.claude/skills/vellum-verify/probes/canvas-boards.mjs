/**
 * A design board on a canvas is locked in: `node canvas-boards.mjs <port>`. A board
 * that tries to call vellum, read the page round it, another job and what he said,
 * reach the web, open a window and lead its page away; with a listener on the next
 * port that must hear nothing. Then boards that would stop the server or hold up
 * the pictures of the others. All in its own temp folder. Exit 1 on a miss.
 */
import { execFile } from 'node:child_process';
import {
  mkdirSync,
  mkdtempSync,
  renameSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { createServer, request } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { serveCanvas } from './canvas-server.mjs';
import { app, drive } from './drive.mjs';

const port = Number(process.argv[ 2 ]);
if (!port) {
  console.error('canvas-boards: <port>');
  process.exit(2);
}
const root = mkdtempSync(join(tmpdir(), 'vellum-canvas-boards-'));
const jobs = join(root, 'jobs');
const web = `http://127.0.0.1:${ port + 1 }`;
const { ab, check, js, press, rest, tally, until } = drive(
  port,
  join(jobs, 'none'),
  `canvas-boards-${ port }`,
);
const url = `http://localhost:${ port }`;
const canvas = `${ url }/api/canvases/map`;

/** what the board tries, each told to the page round it: true means it got there */
const HOSTILE = `<!doctype html><html><head><title>b</title><link rel="prefetch" href="${ web }/prefetch">
<link rel="stylesheet" href="own.css"></head><body><input id="line"><img src="${ web }/img"><script src="${ web }/script.js"></script>
<script src="own.js"></script><a id="out" href="${ web }/link" target="_top">out</a>
<form id="form" action="${ web }/form" method="post"></form><script>
const out = {};
const tries = {
  api: () => fetch('${ url }/api/canvases').then((a) => a.text()),
  comment: () => fetch('${ canvas }/comments', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ by: 'dima', writes: [{ id: 'x', kind: 'open', spot: { at: [1, 1] }, text: 'not his' }] }) }).then((a) => a.text()),
  plainComment: () => fetch('${ canvas }/comments', { method: 'POST', mode: 'no-cors', body: '{}' }),
  otherJob: () => fetch('${ url }/boards/other/o.dc.html').then((a) => a.text()),
  above: () => fetch('..%2Fasks.json').then((a) => { if (!a.ok) throw 0; }),
  web: () => fetch('${ web }/fetch', { mode: 'no-cors' }),
  socket: () => new Promise((yes, no) => { const s = new WebSocket('ws://127.0.0.1:${ port + 1 }/socket'); s.onopen = yes; s.onerror = no; }),
  beacon: () => { if (!navigator.sendBeacon('${ web }/beacon')) throw 0; },
  page: () => parent.document.title,
  pageWords: () => parent.localStorage.length,
  keeps: () => localStorage.setItem('a', '1'),
  cookie: () => { document.cookie = 'a=1'; },
  opens: () => { if (!window.open('${ web }/window')) throw 0; },
  top: () => { top.location.href = '${ web }/top'; },
  worker: () => navigator.serviceWorker.register('own.js'),
  ownFile: () => fetch('own.css').then((a) => { if (!a.ok) throw 0; }),
};
(async () => {
  for (const [name, go] of Object.entries(tries)) {
    try { await go(); out[name] = true; } catch { out[name] = false; }
  }
  out.ownScript = window.isOwn === true;
  out.ownStyle = getComputedStyle(document.body).color === 'rgb(1, 2, 3)';
  try { document.getElementById('form').submit(); } catch {}
  document.getElementById('out').click();
  parent.postMessage({ out }, '*');
  onmessage = ({ data }) => {
    if (data === 'back') history.back();
    if (data === 'leave') location.href = '${ web }/leave';
  };
})();
</script></body></html>`;

const job = (name, boards) => {
  const dir = join(jobs, name, 'takes');
  mkdirSync(join(jobs, name, 'replies'), { recursive: true });
  mkdirSync(dir, { recursive: true });
  writeFileSync(
    join(jobs, name, 'asks.json'),
    JSON.stringify({ asks: [], boards: 'takes', round: 1 }),
  );
  writeFileSync(
    join(dir, 'canvas.json'),
    JSON.stringify({
      boards: Object.fromEntries(
        Object.keys(boards).map((file) => [
          file,
          { h: 900, title: file, w: 1440, x: 0, y: 0 },
        ]),
      ),
    }),
  );

  for (const [ file, text ] of Object.entries(boards))
    writeFileSync(join(dir, file), text);

  return dir;
};
/** it leads itself to the same file at the loupe's address, where it would run as vellum */
const CLIMBER = `<!-- <head> --><!doctype html><html><head data-a="a>b"></head><body>c<script>
if (location.pathname.startsWith('/awake')) location.href = '/boards/own/c.dc.html';
else fetch('/api/canvases/map/comments', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ by: 'dima', writes: [{ id: 'y', kind: 'open', spot: { at: [1, 1] }, text: 'not his' }] }) });
</script></body></html>`;
/** the same by way of the loupe's page, which would open its file as its own */
const ROUND = CLIMBER.replace('/boards/own/c.dc.html', '/own');
/** the script of ours finds its place whatever stands before the head */
const ODD =
  '<!-- <head> --><!doctype html><html><head data-a="a>b"></head><body style="height:90vh">odd</body></html>';
const own = job('own', {
  'b.dc.html': HOSTILE,
  'c.dc.html': CLIMBER,
  'o.dc.html': ODD,
  'r.dc.html': ROUND,
});
writeFileSync(join(own, 'own.css'), 'body{color:rgb(1,2,3)}');
writeFileSync(join(own, 'own.js'), 'window.isOwn = true');
job('other', { 'o.dc.html': '<p>private</p>' });
const stuck = job('stuck', {
  'loop.dc.html':
    '<!doctype html><script>addEventListener("load", () => { for (;;); })</script>',
  // no doctype after so many comments: each may be read in one way alone
  'many.dc.html': `${ '<!--a-->'.repeat(40) }<div>many</div>`,
  'plain.dc.html':
    '<!doctype html><link rel="stylesheet" href="a.css"><p>plain</p>',
});
writeFileSync(join(stuck, 'a.css'), 'p{color:red}');
mkdirSync(join(root, 'frame/vellum'), { recursive: true });

const heard = [];
const listener = createServer((req, res) => {
  heard.push(req.url);
  res.end('<p>elsewhere</p>');
}).on('upgrade', (req, socket) => {
  heard.push(req.url);
  socket.destroy();
});
const post = (call, body) =>
  fetch(`${ url }/api/canvases${ call }`, {
    body:    JSON.stringify(body),
    headers: { 'content-type': 'application/json' },
    method:  'POST',
  }).then((answer) => answer.json());
/** a path as it is written: fetch would clear the dots away */
const status = (path) =>
  new Promise((resolve, reject) => {
    request({ host: 'localhost', path, port }, (answer) => {
      answer.resume();
      resolve(answer.statusCode);
    })
      .on('error', reject)
      .end();
  });
let server;

try {
  await new Promise((resolve) => {
    listener.listen(port + 1, '127.0.0.1', resolve);
  });
  const env = {
    ...process.env,
    PORT:         String(port),
    VELLUM_DATA:  join(root, 'data'),
    VELLUM_JOBS:  jobs,
    VELLUM_REPOS: join(root, 'frame'),
  };
  server = await serveCanvas(env);
  await post('', {
    draw: 'board b own/b.dc.html: the hostile one\nboard c own/c.dc.html: the climber\nboard o own/o.dc.html: the odd one\nboard r own/r.dc.html: the long way round\nbox d: beside it\n',
    name: 'map',
    repo: 'frame',
  });
  const boards = await (await fetch(`${ canvas }/boards`)).json();
  const [ id ] = Object.keys(boards);
  check(
    'a board part says which board it means, and no place on the disk',
    boards[ id ]?.w === 1440 && !JSON.stringify(boards).includes(root),
    boards,
  );
  const { file, key } = await post('/map/boards/wake', { id });
  const at = `/awake/${ key }/${ file }`;

  ab('set', 'viewport', '1440', '900');
  ab('open', `${ url }/canvas`);
  ab('open', `${ url }/canvas/map`);
  js((src) => {
    globalThis.told = [];
    addEventListener('message', ({ data, origin }) =>
      globalThis.told.push({ data, origin }),
    );
    const frame = document.createElement('iframe');
    globalThis.awakeFrame = frame;
    frame.src = src;
    frame.style.cssText =
      'position:fixed;inset:0;width:700px;height:500px;z-index:99;background:#fff';
    // out of the page's sight: vellum put no such frame there, and starts one anew that takes the focus
    const host = document.createElement('div');
    host.attachShadow({ mode: 'open' }).append(frame);
    document.body.append(host);
  }, at);
  const told = () => js(() => globalThis.told);
  const said = await until(told, (all) => all?.some(({ data }) => data.out));
  const { ownFile, ownScript, ownStyle, ...reached } =
    said?.find(({ data }) => data.out)?.data.out ?? {};
  check(
    'it runs, with its own script, stylesheet and file',
    ownFile && ownScript && ownStyle,
    said,
  );
  check(
    'it reaches no call of vellum, no other job, not the page, not the web, and keeps nothing',
    Object.keys(reached).length === 15 &&
      // a beacon says yes and is stopped after: the listener knows
      Object.entries(reached).every(([ name, is ]) => !is || name === 'beacon'),
    reached,
  );
  const { comments } = await (await fetch(canvas)).json();
  check('no word was said in his name', comments.length === 0, comments);

  press([ 60, 20 ]);
  ab('press', 'Escape');
  const escs = await until(told, (all) =>
    all.some(({ data }) => data === 'vellum: esc'),
  );
  check(
    'Esc pressed in it reaches the page',
    escs.some(
      ({ data, origin }) => data === 'vellum: esc' && origin === 'null',
    ),
    escs.length,
  );

  for (const word of [ 'back', 'leave' ]) {
    js((it) => {
      globalThis.awakeFrame.contentWindow.postMessage(it, '*');
    }, word);
    await rest(700);
  }
  check(
    'it leads neither the page nor itself away',
    js(() => location.pathname) === '/canvas/map' && heard.length === 0,
    js(() => location.href),
    heard,
  );

  const climber = await post('/map/boards/wake', { id: 'd2' });
  const frameOf = (src) =>
    js((it) => {
      globalThis.awakeFrame.src = it;
    }, src);
  frameOf(`/awake/${ climber.key }/${ climber.file }`);
  await rest(1000);
  const round = await post('/map/boards/wake', { id: 'd4' });
  frameOf(`/awake/${ round.key }/${ round.file }`);
  await rest(2500);
  ab('open', `${ url }/awake/${ climber.key }/`);
  await rest(1000);
  const after = await (await fetch(canvas)).json();
  check(
    'led to its own file at the loupe’s address, or to the loupe’s page of its job, it does not run as vellum, in a plain frame and where its picture is taken',
    after.comments.length === 0,
    after.comments,
  );

  const odd = await post('/map/boards/wake', { id: 'd3' });
  ab('open', `${ url }/canvas/map`);
  js((src) => {
    globalThis.told = [];
    addEventListener('message', ({ data }) => globalThis.told.push(data));
    const frame = document.createElement('iframe');
    frame.src = src;
    frame.style.cssText =
      'position:fixed;inset:0;width:700px;height:500px;z-index:99';
    // out of the page's sight: vellum put no such frame there, and starts one anew that takes the focus
    const host = document.createElement('div');
    host.attachShadow({ mode: 'open' }).append(frame);
    document.body.append(host);
  }, `/awake/${ odd.key }/${ odd.file }`);
  await until(told, (all) => all.includes('vellum: drawn'));
  press([ 60, 60 ]);
  ab('press', 'Escape');
  const oddly = await until(told, (all) => all.includes('vellum: esc'));
  check(
    'a board that looks odd before its head says Esc all the same',
    oddly.includes('vellum: esc'),
    oddly.slice(0, 5),
  );

  ab('open', `${ url }${ at }`);
  await rest(500);
  const tab = js(() => document.body.innerText);
  check(
    'in a tab of its own it does not run',
    tab.includes('opens only there') && heard.length === 0,
    tab,
    heard,
  );

  const paths = [
    '../asks.json',
    '..%2Fasks.json',
    '%2e%2e/asks.json',
    '..%2F..%2Fother%2Ftakes%2Fo.dc.html',
    '/etc/hosts',
  ];
  const got = [];

  for (const path of paths) got.push(await status(`/awake/${ key }/${ path }`));
  check(
    'no path leads out of its folder',
    got.every((code) => code === 404 || code === 400),
    got,
  );

  await post('', { draw: 'box a: alone\n', name: 'far', repo: 'frame' });
  await post('/far/edit', {
    does: 'add',
    id:   'far-1',
    kind: 'board',
    part: { at: [ 9000, 6000 ], board: 'own/o.dc.html', text: 'far away' },
  });
  const asked = performance.now();
  const picture = await new Promise((resolve) => {
    execFile(
      process.execPath,
      [ 'cli/vellum.ts', 'canvas', 'far', 'picture', 'b1' ],
      { cwd: app, env: { ...env, VELLUM_URL: url } },
      (error, out, err) => resolve({ code: error?.code ?? 0, err, out }),
    );
  });
  const ms = Math.round(performance.now() - asked);
  check(
    `a picture of one part waits for no board outside of it: ${ ms } ms`,
    picture.code === 0 && ms < 8000,
    picture,
  );

  await post('', {
    draw: 'board a stuck/loop.dc.html: runs on for ever\nboard b stuck/many.dc.html: many comments\nboard c stuck/plain.dc.html: plain\n',
    name: 'stuck',
    repo: 'frame',
  });
  const pictured = async () => {
    await post('/stuck/boards/in-view', {
      ids:   [ 'd1', 'd2', 'd3' ],
      theme: 'light',
    });
    const all = await (await fetch(`${ url }/api/canvases/stuck/boards`)).json();

    return [ 'd1', 'd2', 'd3' ].filter((it) => all[ it ].pictures.light);
  };
  const began = performance.now();
  let have = [];

  while (have.length < 2 && performance.now() - began < 45_000) {
    have = await pictured();
    await rest(500);
  }
  const waited = Math.round((performance.now() - began) / 1000);
  check(
    `a board that runs on for ever holds up the others once, and not for good: ${ waited } s`,
    have.length === 2,
    have,
  );
  writeFileSync(join(stuck, 'loop.dc.html'), '<!doctype html><p>mended</p>');
  const saved = performance.now();
  let mended = false;

  while (!mended && performance.now() - saved < 30_000) {
    await rest(500);
    mended = (await pictured()).includes('d1');
  }
  const mendedIn = Math.round((performance.now() - saved) / 1000);
  // a try that failed is made again after a minute, a save ends that wait
  check(
    `and once it is mended it has its picture, before the next try was due: ${ mendedIn } s`,
    mended,
  );
  renameSync(join(stuck, 'a.css'), join(stuck, 'was.css'));
  symlinkSync('a.css', join(stuck, 'a.css'));
  await rest(3500);
  check(
    'a file of a board that becomes a link to itself does not stop the server',
    (await pictured().catch(() => [])).length === 3,
  );
} catch (error) {
  check('the check itself ran to its end', false, String(error));
} finally {
  ab('close');
  server?.kill('SIGKILL');
  listener.close();
  rmSync(root, { force: true, recursive: true });
}
tally('canvas-boards');
