// still.mjs all <port> <design> <pid> <session> — the view in every frame: a refresh opens in place, and a trip shows nothing between. One `✅` or `🐞` line a check.
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';

import { app, drive, fromKit } from './drive.mjs';

const { design, port, session } = fromKit('all');
const { ab, check, js, move, page, rest, tally } = drive(port, design, session);

const moves = () => js(() => window.moves);
const isRung = () => js(() => !!document.querySelector('[data-ring]'));
/** its screens run and have told where the element is */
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
    design,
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
move('');
await rest(900);
ab('mouse', 'wheel', '200', '100');
await rest(300);
const [ whole ] = (await moves()).slice(-1);
ab('reload');
ab('wait', '[data-screen]');
await rest(1200);
const again = await moves();
check(
  'and on all the screens, with an ask still open',
  !isRung() &&
    again.length === 1 &&
    again[ 0 ].every((one, index) => Math.abs(one - whole[ index ]) < 0.1),
  again,
  whole,
);

ab('open', 'about:blank');
ab('open', page);
ab('wait', '[data-ring]');
const [ first ] = await moves();
check(
  'a design’s bare link begins at its first ask, not at all the screens',
  first[ 0 ] > 0.3,
  first,
);

/** the places the view had on the way there, none of them drawn while the screens were out of sight */
const trip = async (path) => {
  js(() => {
    window.moves.length = 0;
  });
  if (path) move(path);
  // the same link once more
  else
    js(() =>
      window.dispatchEvent(
        new CustomEvent('lens:reframe', { detail: { isInPlace: false } }),
      ),
    );
  await rest(1800);
  const all = await moves();

  return { all, places: new Set(all.map(([ , x ]) => x)).size };
};
const SCREENS = await js(() =>
  [ ...document.querySelectorAll('[data-screen]') ]
    .map((one) => ({ left: one.offsetLeft, name: one.dataset.screen }))
    .toSorted((a, b) => a.left - b.left)
    .map(({ name }) => name),
);
const screenPath = (name) => `/screen/${ encodeURIComponent(name) }`;
await trip(screenPath(SCREENS[ 0 ]));
const far = await trip(screenPath(SCREENS.at(-1)));
check(
  'a far screen fades over in place: no frame between the two',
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
// where he is now is a glide away from its screen
ab('mouse', 'wheel', '100', '300');
await rest(300);
js(() => {
  window.moves.length = 0;
});
js(
  (to) => {
    window.dispatchEvent(
      new CustomEvent('lens:reframe', { detail: { isInPlace: false } }),
    );
    setTimeout(() => {
      history.pushState(null, '', to);
      window.dispatchEvent(new PopStateEvent('popstate'));
    }, 100);
  },
  new URL(`${ page }${ screenPath(SCREENS[ 0 ]) }`).pathname,
);
await rest(1500);
const quick = await moves();
await trip(screenPath(SCREENS.at(-1)));
const asked = await trip(screenPath(SCREENS[ 0 ]));
check(
  'a far screen asked for in the middle of a glide is where he ends',
  quick.length > 3 &&
    [ 0, 1, 2 ].every(
      (axis) => Math.abs(quick.at(-1)[ axis ] - asked.all.at(-1)[ axis ]) < 0.1,
    ),
  { asked: asked.all.at(-1), quick },
);
await trip(screenPath(SCREENS.at(-1)));
ab('set', 'media', 'light', 'reduced-motion');
const cut = await trip(screenPath(SCREENS[ 0 ]));
check(
  'with reduced motion it is there at once',
  cut.places === 2 &&
    cut.all.length === 2 &&
    cut.all.every(([ , , , opacity ]) => opacity === 1),
  cut,
);

ab('close');
tally('still');
