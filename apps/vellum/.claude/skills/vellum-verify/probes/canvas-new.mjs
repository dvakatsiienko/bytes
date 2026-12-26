/**
 * «new canvas» on the list: `node canvas-new.mjs <port> [folder for pictures]`. A name and a repo make an empty drawing he draws on at once; a name that is
 * taken in either repo, that is none, or that git brought meanwhile makes nothing, and says why. In its own temp folder. Exit 1 on a miss.
 */
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { serveCanvas } from './canvas-server.mjs';
import { drive } from './drive.mjs';
import { handOn } from './hand.mjs';

const port = Number(process.argv[ 2 ]);
const shots = process.argv[ 3 ];
if (!port) {
  console.error('canvas-new: <port>');
  process.exit(2);
}
const root = mkdtempSync(join(tmpdir(), 'vellum-canvas-new-'));
const url = `http://localhost:${ port }`;

for (const dir of [ 'frame/vellum', 'bytes/vellum', 'jobs' ])
  mkdirSync(join(root, dir), { recursive: true });
const fileOf = (repo, name) =>
  join(root, repo, 'vellum', `${ name }.canvas.json`);
const all = () =>
  [ 'frame', 'bytes' ].flatMap((repo) =>
    readdirSync(join(root, repo, 'vellum')).map((one) => `${ repo }/${ one }`),
  );
const { ab, check, rest, tally } = drive(
  port,
  join(root, 'jobs/none'),
  `canvas-new-${ port }`,
);
const server = await serveCanvas({
  ...process.env,
  PORT:         String(port),
  VELLUM_DATA:  join(root, 'data'),
  VELLUM_JOBS:  join(root, 'jobs'),
  VELLUM_REPOS: `${ join(root, 'frame') }:${ join(root, 'bytes') }`,
  VELLUM_URL:   url,
});
let hand;
const until = async (read, isWanted) => {
  for (let tries = 0; tries < 40; tries += 1) {
    const value = await read();
    if (isWanted(value)) return value;
    await rest(100);
  }

  return read();
};
const tap = async (key) => {
  await hand.key('keyDown', key, 0);
  await hand.key('keyUp', key, 0);
  await hand.frame();
};
const seen = () =>
  hand.js(() => ({
    can:   document.querySelector('form [type=submit]')?.disabled === false,
    field: document.activeElement?.getAttribute('aria-label') ?? '',
    names: [ ...document.querySelectorAll('main li a') ].map(
      (one) => one.innerText,
    ),
    path: location.pathname,
    repo: document.querySelector('form [type=radio]:checked')?.value,
    why:  document.querySelector('form output')?.innerText ?? '',
  }));
const press = (words) =>
  hand.js(
    (text) =>
      [ ...document.querySelectorAll('main button, main label') ]
        .find((one) => one.innerText.trim() === text)
        ?.click(),
    words,
  );
const open = async () => {
  ab('open', `${ url }/canvas`);
  hand?.close?.();
  hand = await handOn(ab, url);
  await until(
    () =>
      hand.js(() =>
        [ ...document.querySelectorAll('main button') ].some(
          (one) => one.innerText.trim() === 'new canvas',
        ),
      ),
    Boolean,
  );
  await press('new canvas');
  await hand.frame();
};
const type = async (words) => {
  await hand.js(() => document.querySelector('form input').select());
  await hand.type(words);
  await hand.frame();

  return seen();
};

try {
  ab('set', 'viewport', '1440', '900');
  await fetch(`${ url }/api/canvases`, {
    body:    JSON.stringify({ draw: 'box one: one', name: 'old', repo: 'bytes' }),
    headers: { 'content-type': 'application/json' },
    method:  'POST',
  });
  const old = readFileSync(fileOf('bytes', 'old'), 'utf8');
  await open();
  const bare = await seen();
  check(
    'the line is open for the name, and the first repo is picked',
    bare.field === 'name of the new canvas' &&
      bare.repo === 'frame' &&
      !bare.can,
    bare,
  );
  const taken = await type('old');
  await tap('Enter');
  check(
    'a name the other repo has is told at once, and makes nothing',
    taken.why.includes('old is in bytes already') &&
      !taken.can &&
      all().join() === 'bytes/old.canvas.json',
    { all: all(), taken },
  );
  if (shots) ab('screenshot', `${ shots }/new-taken.png`);

  for (const name of [ 'My Page', '../out', 'ä', '-a', 'a.b' ]) {
    const no = await type(name);
    await tap('Enter');
    check(
      `«${ name }» is no name, and that is told`,
      no.why.includes('lower-case letters') && !no.can && all().length === 1,
      no,
    );
  }

  // git brings one of that name after the page looked
  await type('page');
  const git = '{"vellum":1,"parts":{}}\n';
  writeFileSync(fileOf('bytes', 'page'), git);
  // a form hears a whole key alone
  ab('press', 'Enter');
  const late = await until(seen, ({ why }) => why !== '');
  check(
    'one that git brought meanwhile stays as it is, none is made, and the reason stands there',
    late.why.includes('page is in bytes already') &&
      late.path === '/canvas' &&
      readFileSync(fileOf('bytes', 'page'), 'utf8') === git &&
      !existsSync(fileOf('frame', 'page')),
    { all: all(), late },
  );

  await type('my-page');
  await press('bytes');
  await press('make it');
  const made = await until(seen, ({ path }) => path !== '/canvas');
  await until(
    () =>
      hand.js(() => document.querySelector('.react-flow__viewport') !== null),
    Boolean,
  );
  const desk = await hand.js(
    () => document.querySelector('.drawing').innerText,
  );
  check(
    'a free name makes an empty drawing in the repo he picked, and leads there; the desk says how to start',
    made.path === '/canvas/my-page' &&
      existsSync(fileOf('bytes', 'my-page')) &&
      !existsSync(fileOf('frame', 'my-page')) &&
      desk.includes('take a tool below'),
    { desk, made },
  );
  if (shots) ab('screenshot', `${ shots }/new-desk.png`);
  await tap('t');
  await tap('Enter');
  await hand.type('first');
  await tap('Escape');
  const text = await until(
    () => readFileSync(fileOf('bytes', 'my-page'), 'utf8'),
    (words) => words.includes('first'),
  );
  check('and he draws on it at once', text.includes('first'), text);
  check(
    'the other drawing is as it was',
    readFileSync(fileOf('bytes', 'old'), 'utf8') === old,
  );

  for (const [ scheme, wide ] of [
    [ 'light', 1440 ],
    [ 'dark', 390 ],
  ]) {
    ab('set', 'viewport', String(wide), '900');
    ab('set', 'media', scheme);
    await open();
    await type('one-more');
    if (shots) ab('screenshot', `${ shots }/new-${ scheme }-${ wide }.png`);
    const wideNow = await hand.js(() => document.documentElement.scrollWidth);
    check(`${ scheme }, ${ wide } px: nothing is cut`, wideNow <= wide, wideNow);
  }
} finally {
  hand?.close?.();
  ab('close');
  server.kill('SIGKILL');
  rmSync(root, { force: true, recursive: true });
}
tally('canvas-new');
