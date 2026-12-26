// still.mjs all <port> <job> <pid> <session> — the view in every frame: a refresh opens in place, and a trip shows nothing between. One `✅` or `🐞` line a check.
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';

import { app, drive } from './drive.mjs';

const [ part, port, job, pid, session ] = process.argv.slice(2);
if (!(part && port && job && pid && session)) {
  console.error('still: all <port> <job> <pid> <session>');
  process.exit(2);
}
const { ab, check, js, move, page, rest, tally } = drive(port, job, session);

const moves = () => js(() => window.moves);
const isRung = () => js(() => !!document.querySelector('[data-ring]'));
/** its boards run and have told where the element is */
const opened = async (path) => {
  ab('open', `${ page }${ path }`);
  ab('wait', '[data-ring]');
  await rest(1200);
};
const refreshed = async () => {
  const before = (await moves()).at(-1);
  ab('reload');
  ab('wait', '[data-ring]');
  await rest(1200);
  const after = await moves();

  return {
    after,
    before,
    isStill:
      isRung() &&
      after.length === 1 &&
      after[ 0 ].every((one, index) => Math.abs(one - before[ index ]) < 0.1),
  };
};

ab(
  '--init-script',
  join(import.meta.dirname, 'moves.js'),
  'open',
  'about:blank',
);
ab('set', 'viewport', '1440', '900');
spawnSync(
  'node',
  [
    'cli/vellum.ts',
    'comments',
    job,
    'open',
    '--as',
    'clio',
    'admin-900',
    'save',
    'is this right?',
  ],
  { cwd: app },
);

await opened('/ask/2');
let seen = await refreshed();
check('a refresh on an ask draws its first frame in place', seen.isStill, seen);

ab('mouse', 'move', '500', '400');
ab('mouse', 'wheel', '300', '200');
await rest(300);
seen = await refreshed();
check('a view he panned to is there again', seen.isStill, seen);

await opened('/comment/1');
seen = await refreshed();
check('so it is on a comment', seen.isStill, seen);

ab('open', page);
ab('wait', '[data-ring]');
const [ first ] = await moves();
check(
  'a job’s bare link begins at its first ask, not at all the boards',
  first[ 0 ] > 0.3,
  first,
);

/** the places the view had on the way there, none of them drawn while the boards were out of sight */
const trip = async (path) => {
  js(() => {
    window.moves.length = 0;
  });
  if (path) move(path);
  // the same link once more
  else
    js(() =>
      window.dispatchEvent(
        new CustomEvent('loupe:reframe', { detail: { isInPlace: false } }),
      ),
    );
  await rest(1800);
  const all = await moves();

  return { all, places: new Set(all.map(([ , x ]) => x)).size };
};
const BOARDS = await js(() =>
  [ ...document.querySelectorAll('[data-board]') ]
    .map((one) => ({ left: one.offsetLeft, name: one.dataset.board }))
    .toSorted((a, b) => a.left - b.left)
    .map(({ name }) => name),
);
const boardPath = (name) => `/board/${ encodeURIComponent(name) }`;
await trip(boardPath(BOARDS[ 0 ]));
const far = await trip(boardPath(BOARDS.at(-1)));
check(
  'a far board fades over in place: no frame between the two',
  far.places <= 2 && far.all.some(([ , , , opacity ]) => opacity < 0.5),
  far,
);
ab('mouse', 'move', '500', '400');
ab('mouse', 'wheel', '100', '300');
await rest(300);
const near = await trip();
check(
  'back to what stands near, it glides',
  near.places > 3 && near.all.every(([ , , , opacity ]) => opacity === 1),
  near,
);
ab('set', 'media', 'light', 'reduced-motion');
const cut = await trip(boardPath(BOARDS[ 0 ]));
check(
  'with reduced motion it is there at once',
  cut.places === 2 &&
    cut.all.length === 2 &&
    cut.all.every(([ , , , opacity ]) => opacity === 1),
  cut,
);

ab('close');
tally('still');
