/**
 * A new build under a drawing he reads: `node canvas-back.mjs <port>`. It loads itself, and the place and zoom he found, his open
 * level and the part he picked are as they were; it waits while he draws a shape and writes in it. In its own temp folder. Exit 1 on a miss.
 */
import { holdOf, middle, near, openHandRoom } from './hand-room.mjs';

const port = Number(process.argv[ 2 ]);
if (!port) {
  console.error('canvas-back: <port>');
  process.exit(2);
}
const room = await openHandRoom(port, 'back');
const { check, filed, hand, id, look, open, rest, settled } = room;
const tap = async (key) => {
  await hand.key('keyDown', key);
  await hand.key('keyUp', key);
  await hand.frame();
};
/** the server says from now on that a newer page is built */
const build = (page) =>
  hand.js((next) => {
    window.isOldPage = true;
    const real = window.fetch;
    window.fetch = async (path, init) =>
      String(path).endsWith('/api/health')
        ? Response.json({
            ...(await (await real(path, init)).json()),
            page: next,
          })
        : real(path, init);
  }, page);
const isOld = () => hand.js(() => window.isOldPage === true).catch(() => true);
const saysNew = () =>
  hand.js(() => document.body.innerText.includes('a new version is here'));
const until = async (isSo, most) => {
  for (let tries = 0; tries < most * 5; tries += 1) {
    if (await isSo()) return true;
    await rest(200);
  }

  return false;
};

try {
  const { parts } = await open();
  const level = parts[ id('the store') ];
  await hand.down(middle(level));
  await hand.up();
  await hand.down(middle(level), 2);
  await hand.up(2);
  await settled();
  await hand.mouse('mouseMoved', [ 700, 450 ], { button: 'none', buttons: 0 });
  await hand.wheel(0, 130, 4);
  await hand.wheel(170, 90);
  await settled();
  const one = (await look()).parts[ id('number one') ];
  await hand.down([ one[ 0 ] + 8, one[ 1 ] + 8 ]);
  await hand.up();
  await hand.wheel(-60, 40);
  const was = await settled();
  await build('next');
  const isLoaded = await until(async () => !(await isOld()), 25);
  await until(
    () => hand.js(() => document.querySelector('.react-flow__node') !== null),
    5,
  );
  const is = await settled();
  const ids = Object.keys(was.parts);
  check(
    'a new build loads itself: his place, his zoom, the open level and the picked part are as he left them',
    isLoaded &&
      is.path === `/${ id('number one') }` &&
      is.path === was.path &&
      Math.abs(is.zoom - was.zoom) < 0.001 &&
      id('number one') in was.parts &&
      ids.length === Object.keys(is.parts).length &&
      ids.every((part) => near(was.parts[ part ], is.parts[ part ], 1)),
    { is, isLoaded, was },
  );

  // a part he puts beside the open level: how the rest stands aside for it is in no file
  const { parts: now } = await settled();
  const within = [ 'number one', 'number two' ].map(id);
  const put = Object.keys(now).find((part) => {
    const [ x, y, w, h ] = now[ part ];

    return (
      ![ id('the store'), id('the shop') ].includes(part) &&
      !within.includes(part) &&
      x > 40 &&
      y > 100 &&
      x + w < 1100 &&
      y + h < 780
    );
  });
  const from = holdOf.low(now[ put ]);
  await hand.drag(from, [ from[ 0 ] + 30, from[ 1 ] + 24 ]);
  await settled();
  const isStanding = await hand.js(
    () => document.querySelector('[data-stands-aside]') !== null,
  );
  await build('one between');
  const isTold = await until(saysNew, 14);
  await rest(4500);
  const isAside = await isOld();
  await hand.js(
    (path) => {
      history.pushState({ isLed: true }, '', path);
      window.dispatchEvent(new PopStateEvent('popstate'));
    },
    `/canvas/map/${ id('the store') }`,
  );
  await settled();
  await tap('x');
  const isFree = await until(async () => !(await isOld()), 12);
  // the new page is there before its drawing is
  await until(
    () => hand.js(() => document.querySelector('.react-flow__node') !== null),
    5,
  );
  await settled();
  check(
    'it waits while the rest stands aside for a part he put beside an open level, and loads once that is closed',
    isStanding && isTold && isAside && isFree,
    { isAside, isFree, isStanding, isTold, now, put },
  );

  await build('the one after');
  await tap('r');
  await hand.down([ 60, 700 ]);
  await hand.go([ 200, 790 ]);
  const isSaid = await until(saysNew, 14);
  await rest(4500);
  const whileDrawn = await isOld();
  await hand.up();
  await hand.type('drawn meanwhile');
  // his hand is off the line, and its words are in no file yet
  await hand.js(() => document.activeElement.blur());
  const isWaiting = whileDrawn && (await isOld());
  await tap('Escape');
  const loaded = await until(async () => !(await isOld()), 12);
  await settled();
  const made = Object.values(await filed()).filter(
    ({ text }) => text === 'drawn meanwhile',
  );
  check(
    'it waits while a shape is under his pen, and what he wrote in it is there once it has loaded',
    isSaid && isWaiting && loaded && made.length === 1,
    { isSaid, isWaiting, loaded, made, whileDrawn },
  );
} finally {
  await room.close();
}
room.tally('canvas-back');
