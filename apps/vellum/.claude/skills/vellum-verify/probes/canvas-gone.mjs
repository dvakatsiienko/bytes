/**
 * A design board that is gone from its job, and the way from a drawing to the
 * loupe: `node canvas-gone.mjs <port>`. A file taken away, a job taken away and a
 * server that never had the job, each over a restart; then all is back. A comment
 * on a board, and «open in the loupe». All in its own temp folder. Exit 1 on a miss.
 */
import {
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { serveCanvas } from './canvas-server.mjs';
import { drive } from './drive.mjs';

const port = Number(process.argv[ 2 ]);
if (!port) {
  console.error('canvas-gone: <port>');
  process.exit(2);
}
const root = mkdtempSync(join(tmpdir(), 'vellum-canvas-gone-'));
const jobs = join(root, 'jobs');
const { ab, check, js, press, rest, tally, type, until } = drive(
  port,
  join(root, 'none'),
  `canvas-gone-${ port }`,
);
const url = `http://localhost:${ port }`;
const canvas = `${ url }/api/canvases/map`;
const TOKEN = 'zebra-0614';

for (const [ job, files ] of [
  [ 'own', [ 'one.dc.html', 'low.dc.html' ]],
  [ 'other', [ 'far.dc.html' ]],
]) {
  mkdirSync(join(jobs, job, 'takes'), { recursive: true });
  mkdirSync(join(jobs, job, 'replies'));
  writeFileSync(
    join(jobs, job, 'asks.json'),
    JSON.stringify({ asks: [], boards: 'takes', round: 1 }),
  );
  writeFileSync(
    join(jobs, job, 'takes/canvas.json'),
    JSON.stringify({
      boards: Object.fromEntries(
        files.map((file) => [
          file,
          { h: file.startsWith('low') ? 420 : 900, w: 1440, x: 0, y: 0 },
        ]),
      ),
    }),
  );

  for (const file of files)
    writeFileSync(
      join(jobs, job, 'takes', file),
      `<!doctype html><html><body style="background:teal"><h1>${ file }</h1></body></html>`,
    );
}
mkdirSync(join(root, 'frame'));
mkdirSync(join(root, 'none'));
const serve = (folder = jobs) =>
  serveCanvas({
    ...process.env,
    PORT:         String(port),
    VELLUM_DATA:  join(root, 'data'),
    VELLUM_JOBS:  folder,
    VELLUM_REPOS: join(root, 'frame'),
  });
const post = async (path, body) =>
  (
    await fetch(path, {
      body:    JSON.stringify(body),
      headers: { 'content-type': 'application/json' },
      method:  'POST',
    })
  ).json();
const open = () => {
  ab('open', `${ url }/canvas/map`);
};
/** each board as the page shows it, by its id, and what stands round them */
const now = () =>
  js(() => ({
    arrows: document.querySelectorAll('.react-flow__edge').length,
    boards: Object.fromEntries(
      [ ...document.querySelectorAll('.react-flow__node-board') ].map((node) => {
        const image = node.querySelector('img');

        return [
          node.dataset.id,
          {
            at:      node.style.transform,
            gone:    /gone since \d+ \w+/u.exec(node.innerText)?.[ 0 ],
            picture: Boolean(image?.complete && image.naturalWidth > 0),
          },
        ];
      }),
    ),
    marks: document.querySelectorAll('[data-bubble]').length,
  }));
const all = (seen, is) => {
  const boards = Object.values(seen?.boards ?? {});

  return boards.length === 3 && boards.every(is);
};
const filesIn = (dir) =>
  readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((one) => one.isFile())
    .map((one) => join(one.parentPath, one.name))
    .toSorted();
const said = async () => (await fetch(`${ canvas }/boards`)).json();
let server;

try {
  server = await serve();
  await post(`${ url }/api/canvases`, {
    draw: 'board a own/one.dc.html: the first\nboard b own/low.dc.html: a low one\nboard c other/far.dc.html: of another job\na -> b\nb -> c\n',
    name: 'map',
    repo: 'frame',
  });
  ab('set', 'viewport', '1440', '900');
  open();
  const first = await until(now, (seen) => all(seen, ({ picture }) => picture));
  const before = filesIn(jobs);

  // a comment by his hand: it holds to the whole part
  js(() =>
    dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, key: 'c' })),
  );
  const spot = js(() => {
    const { height, width, x, y } = document
      .querySelector('.react-flow__node[data-id="d1"]')
      .getBoundingClientRect();

    return [ x + width / 2, y + height * 0.7 ];
  });
  await rest(200);
  press(spot);
  await until(
    () => js(() => document.activeElement?.tagName),
    (tag) => tag === 'TEXTAREA',
  );
  type(TOKEN);
  js(() => document.activeElement.blur());
  const comments = async () => (await (await fetch(canvas)).json()).comments;
  const kept = await until(comments, (list) => list.length === 1);
  check(
    'a comment on a board holds to its part',
    kept[ 0 ]?.spot?.part === 'd1' && kept[ 0 ]?.place.is === 'here',
    kept,
  );
  js(() =>
    dispatchEvent(
      new KeyboardEvent('keydown', { bubbles: true, key: 'Escape' }),
    ),
  );
  await rest(200);
  press(spot);
  const link = await until(
    () =>
      js(() =>
        [ ...document.querySelectorAll('.drawing a') ]
          .find((one) => one.innerText.includes('open in the loupe'))
          ?.getAttribute('href'),
      ),
    Boolean,
  );
  js(() =>
    [ ...document.querySelectorAll('.drawing a') ]
      .find((one) => one.innerText.includes('open in the loupe'))
      ?.click(),
  );
  const loupe = await until(
    () =>
      js(() => ({
        frame: document
          .querySelector('#board-one iframe')
          ?.contentDocument?.querySelector('h1')?.innerText,
        path: location.pathname,
      })),
    ({ frame }) => frame !== undefined,
  );
  await rest(500);
  const texts = [ ...filesIn(jobs), ...filesIn(join(root, 'frame')) ];
  check(
    '«open in the loupe» leads to that board there, and no job and no repo holds a new file or a word of his',
    link === '/own/board/one' &&
      loupe.path === link &&
      loupe.frame === 'one.dc.html' &&
      filesIn(jobs).join() === before.join() &&
      filesIn(join(root, 'frame')).length === 1 &&
      !texts.some((file) => readFileSync(file, 'utf8').includes(TOKEN)),
    link,
    loupe,
    texts,
  );

  open();
  await until(now, (seen) => all(seen, ({ picture }) => picture));
  const away = join(root, 'away');
  mkdirSync(away);
  renameSync(join(jobs, 'own/takes/one.dc.html'), join(away, 'one'));
  renameSync(join(jobs, 'own/takes/low.dc.html'), join(away, 'low'));
  renameSync(join(jobs, 'other'), join(away, 'other'));
  const isGone = ({ gone, picture }) => gone !== undefined && picture;
  const same = (seen) =>
    seen.arrows === 2 &&
    seen.marks === 1 &&
    Object.entries(seen.boards).every(
      ([ id, { at }]) => at === first.boards[ id ].at,
    );
  const gone = await until(now, (seen) => all(seen, isGone));
  check(
    'two files and a job that go: each board keeps its picture, its place, its arrows and its comment, and says since when, with no reload',
    all(gone, isGone) && same(gone),
    first,
    gone,
  );
  const since = await said();
  server.kill('SIGKILL');
  await rest(1100);
  server = await serve();
  open();
  const again = await until(now, (seen) => all(seen, isGone));
  const sinceThen = await said();
  check(
    'and so after a restart, since the same moment',
    all(again, isGone) &&
      same(again) &&
      Object.keys(since).every((id) => since[ id ].since === sinceThen[ id ].since),
    since,
    sinceThen,
  );
  const tidied = await post(`${ canvas }/edit`, { does: 'tidy', id: 'x2' });
  const { parts } = await (await fetch(canvas)).json();
  check(
    'a tidy leaves each its shape, the low one too',
    tidied.is === 'saved' &&
      parts.d1.size.join() === '320,240' &&
      parts.d2.size.join() === '320,136',
    tidied,
    parts,
  );

  renameSync(join(away, 'one'), join(jobs, 'own/takes/one.dc.html'));
  renameSync(join(away, 'low'), join(jobs, 'own/takes/low.dc.html'));
  renameSync(join(away, 'other'), join(jobs, 'other'));
  const isBack = ({ gone: is, picture }) => is === undefined && picture;
  const back = await until(now, (seen) => all(seen, isBack));
  check('each comes back by itself', all(back, isBack) && same(back), back);

  server.kill('SIGKILL');
  await rest(300);
  server = await serve(join(root, 'none'));
  open();
  const lacking = await until(now, (seen) => all(seen, isGone));
  await post(`${ canvas }/edit`, {
    does: 'add',
    id:   'x4',
    kind: 'board',
    part: { board: 'own/never.dc.html', text: 'never there' },
  });
  const never = Object.values(await said()).find(
    ({ pictures }) => Object.keys(pictures).length === 0,
  );
  check(
    'a server without the jobs shows all three as gone, and one that never was there is not called so',
    all(lacking, isGone) && same(lacking) && never?.why && !never.since,
    lacking,
    never,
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
tally('canvas-gone');
