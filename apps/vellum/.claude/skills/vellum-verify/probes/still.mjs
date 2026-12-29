// still.mjs all <port> <design> <pid> <session> — the view in every frame: a refresh opens in place, and a trip shows nothing between. One `✅` or `🐞` line a check.
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';

import { connect } from './chrome.mjs';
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

await opened('/decision/2');
let seen = await refreshed();
check(
  'a refresh on a decision draws its first frame in place',
  seen.isStill,
  seen,
);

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
  'and on all the screens, with a decision still open',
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
  'a design’s bare link begins at its first decision, not at all the screens',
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
// a scroll whose coast runs on through a trip he asks for, a step a frame, and one of his own once it is over
const chrome = await connect(ab('get', 'cdp-url'), (url) =>
  url.startsWith(page),
);
const COMMAND = 4;
/** by the clock, as a trackpad does: the page is busy with the trip, and its answers would slow the coast */
const scroll = async (steps, px, zooming = 0) => {
  const from = Date.now();
  const sent = [];

  for (let step = 0; step < steps; step += 1) {
    sent.push(
      chrome.send('Input.dispatchMouseEvent', {
        deltaX:    0,
        deltaY:    Math.max(1, Math.round(px * (1 - step / steps))),
        modifiers: step < zooming ? COMMAND : 0,
        type:      'mouseWheel',
        x:         500,
        y:         400,
      }),
    );
    await rest(Math.max(0, from + (step + 1) * 16 - Date.now()));
  }
  await Promise.all(sent);
};
js(() => {
  window.wheels = [];
  window.addEventListener(
    'wheel',
    ({ timeStamp }) => window.wheels.push(timeStamp),
    { capture: true, passive: true },
  );
});
/** a scroll that runs on through a trip which begins `after` ms from now; one the mac itself held up is two scrolls, and is made again */
const through = async (from, to, after, ...given) => {
  let seen;

  for (let tries = 0; tries < 4; tries += 1) {
    await trip(from);
    js(
      (path, ms) => {
        window.wheels.length = 0;
        setTimeout(() => {
          window.trip = performance.now();
          history.pushState(null, '', path);
          window.dispatchEvent(new PopStateEvent('popstate'));
        }, ms);
      },
      new URL(`${ page }${ to }`).pathname,
      after,
    );
    await rest(500);
    await scroll(...given);
    await rest(600);
    seen = js(() => {
      const { moves: all, trip: began, wheels } = window;

      return {
        after:  wheels.filter((at) => at > began).length,
        before: wheels.filter((at) => at < began).length,
        gap:    Math.max(
          ...wheels.slice(1).map((at, index) => at - wheels[ index ]),
        ),
        moves: all,
      };
    });
    if (seen.gap < PAUSE_MS) break;
  }

  return seen;
};
/** `src/geometry/wheel-run.ts` takes a longer one for the end of a scroll */
const PAUSE_MS = 100;
const { moves: coasted, ...coast } = await through(
  screenPath(SCREENS.at(-1)),
  screenPath(SCREENS[ 0 ]),
  900,
  110,
  40,
);
const ended = coasted.at(-1);
check(
  'a scroll that coasts through a far trip leaves it alone',
  coast.before > 5 &&
    coast.after > 20 &&
    [ 0, 1, 2 ].every(
      (axis) => Math.abs(ended[ axis ] - asked.all.at(-1)[ axis ]) < 0.1,
    ),
  { asked: asked.all.at(-1), coast, ended },
);
await scroll(10, 40);
await rest(300);
const own = (await moves()).at(-1);
check('and a scroll of his after it moves the view', own[ 2 ] < ended[ 2 ] - 50, {
  ended,
  own,
});
// he zooms as a trip begins, lets go of ⌘ and scrolls on with no pause
const { moves: zoomed, ...zoom } = await through(
  screenPath(SCREENS[ 0 ]),
  screenPath(SCREENS.at(-1)),
  700,
  90,
  40,
  45,
);
const plain =
  zoomed.length -
  zoomed.findLastIndex(([ by ], index) => by !== zoomed[ index - 1 ]?.[ 0 ]);
check(
  'a zoom ends the trip, and a scroll right after it moves the view',
  plain > 10,
  { plain, zoom },
);
chrome.close();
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
