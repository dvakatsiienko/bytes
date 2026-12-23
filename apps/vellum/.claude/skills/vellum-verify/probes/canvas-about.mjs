/**
 * More about a part, and the way back to the whole: `node canvas-about.mjs <port>`. The sample map of nine: the card of a picked
 * part at 1440 and at 390, with the list folded and open, by mouse and by keys; «close all» beside the zoom. In its own temp
 * folder. Exit 1 on a miss.
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { app, drive } from './drive.mjs';

const port = Number(process.argv[ 2 ]);
if (!port) {
  console.error('canvas-about: <port>');
  process.exit(2);
}
const root = mkdtempSync(join(tmpdir(), 'vellum-canvas-about-'));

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
const { ab, check, js, key, press, rest, tally } = drive(
  port,
  join(root, 'jobs/none'),
  `canvas-about-${ port }`,
);
const look = () =>
  js(() => {
    const boxOf = (one) => {
      const { bottom, left, right, top } = one.getBoundingClientRect();

      return [ left, top, right, bottom ].map(Math.round);
    };
    const card = document.querySelector('[aria-label="about the picked part"]');
    const picked = document
      .querySelector('[data-selected]')
      ?.closest('[data-id]');
    const close = document.querySelector(
      '[aria-label="close all that is open"]',
    );

    return {
      card:   card && { box: boxOf(card.closest('aside')), says: card.innerText },
      close:  close && { box: boxOf(close), isOff: close.disabled },
      parts:  document.querySelectorAll('.react-flow__node').length,
      path:   location.pathname,
      picked: picked && { box: boxOf(picked), id: picked.dataset.id },
      view:   document.querySelector('.react-flow__viewport')?.style.transform,
    };
  });
const settled = async () => {
  await rest(350);
  let before = '';

  for (let tries = 0; tries < 20; tries += 1) {
    const now = JSON.stringify(look());
    if (now === before) break;
    before = now;
    await rest(150);
  }

  return JSON.parse(before);
};
const open = async (path) => {
  ab('open', `${ url }${ path }`);
  ab('wait', '.react-flow__node');

  return settled();
};
const inkey = (name) => {
  key(name);

  return settled();
};
const middleOf = ([ left, top, right, bottom ]) => [
  (left + right) / 2,
  (top + bottom) / 2,
];
const pressOn = (id) => {
  press(
    middleOf(
      js((part) => {
        const { bottom, left, right, top } = document
          .querySelector(`.react-flow__node [data-id="${ part }"]`)
          .getBoundingClientRect();

        return [ left, top, right, bottom ];
      }, id),
    ),
  );

  return settled();
};
const isApart = ({ card, picked }) =>
  card.box[ 0 ] >= picked.box[ 2 ] ||
  card.box[ 2 ] <= picked.box[ 0 ] ||
  card.box[ 1 ] >= picked.box[ 3 ] ||
  card.box[ 3 ] <= picked.box[ 1 ];

try {
  const said = execFileSync(
    process.execPath,
    [
      'cli/vellum.ts',
      'canvas',
      'mods',
      'draw',
      'frame',
      'layout/samples/mods.parts',
    ],
    { cwd: app, encoding: 'utf8', env, stdio: [ 'ignore', 'pipe', 'ignore' ] },
  );
  const idOf = Object.fromEntries(
    [ ...said.matchAll(/^(?<id>[bcs]\d+) (?<name>\S+)$/gmu) ].map(
      ({ groups }) => [ groups.name, groups.id ],
    ),
  );
  ab('set', 'viewport', '1440', '900');

  const whole = await open('/canvas/mods');
  check(
    'the map shows nine tiles, no card, and nothing to close',
    whole.parts === 9 && !whole.card && whole.close?.isOff === true,
    whole,
  );
  const guard = await pressOn(idOf.guard);
  check(
    'a press on a part shows what it is about, beside it',
    guard.card?.says.includes('lose work') && isApart(guard),
    guard,
  );
  const next = await pressOn(idOf.stash);
  check(
    'a press on a level opens it with its card, and the level is not under it',
    next.parts === 14 &&
      next.card?.says.includes('What a thread wants') &&
      isApart(next) &&
      next.close?.isOff === false,
    next,
  );
  const inner = await inkey('Enter');
  const other = await inkey('ArrowRight');
  check(
    'by keys: Enter goes in, an arrow goes on, and the card tells of each',
    inner.card?.says !== next.card?.says &&
      other.card?.says !== inner.card?.says &&
      isApart(inner) &&
      isApart(other),
    inner,
    other,
  );
  const listed = await inkey('p');
  check(
    'with the list open the card stands over the list, and is the same',
    listed.card?.says === other.card?.says &&
      js(
        () =>
          document
            .querySelector('[aria-label="about the picked part"]')
            .closest('[data-about]') === null,
      ),
    listed,
  );
  await inkey('p');
  await inkey('Escape');
  const left = await inkey('Escape');
  check(
    'Esc goes out step by step, and with nothing picked there is no card',
    !left.card && !left.picked && left.parts === 14,
    left,
  );
  // with a part inside one picked, too
  await pressOn(idOf.herdr);
  await inkey('Enter');
  press(middleOf((await settled()).close.box));
  const back = await settled();
  check(
    'one press beside the zoom closes all of it and shows the whole',
    back.parts === 9 &&
      back.close.isOff &&
      !back.card &&
      back.view === whole.view,
    back,
    whole.view,
  );

  ab('screenshot', join(tmpdir(), `vellum-about-whole-${ port }.png`));
  await pressOn(idOf.herdr);
  await inkey('x');
  const again = await pressOn(idOf.herdr);
  check(
    'a level closed and opened again stands beside its card too',
    again.parts === 13 && isApart(again),
    again,
  );
  await inkey('Escape');

  ab('set', 'viewport', '390', '844');
  const phone = await open(`/canvas/mods/${ idOf.redact }`);
  check(
    'at 390 the card stands below, inside the window, and the part over it',
    phone.card &&
      isApart(phone) &&
      phone.card.box[ 0 ] >= 0 &&
      phone.card.box[ 2 ] <= 390 &&
      phone.card.box[ 3 ] <= 844 &&
      phone.close.box[ 2 ] <= 390,
    phone,
  );
  ab('screenshot', join(tmpdir(), `vellum-about-390-${ port }.png`));
  ab('set', 'viewport', '1440', '900');
  await open(`/canvas/mods/${ idOf.stash }`);
  ab('screenshot', join(tmpdir(), `vellum-about-${ port }.png`));
  ab('set', 'media', 'dark');
  await settled();
  ab('screenshot', join(tmpdir(), `vellum-about-dark-${ port }.png`));
  console.log(`   ${ join(tmpdir(), `vellum-about*-${ port }.png`) }`);
} finally {
  const { pid } = await fetch(`${ url }/api/health`).then(
    (answer) => answer.json(),
    () => ({}),
  );
  if (pid) process.kill(pid, 'SIGKILL');
  ab('close');
  rmSync(root, { force: true, recursive: true });
}
tally('canvas about');
