/**
 * What his mouse means with no tool that draws: `node canvas-modes.mjs <port> hand [folder for pictures]`. `hand`: `h` and its button,
 * a drag that moves the view and no part wherever it begins, and a finger with either. In its own temp folder. Exit 1 on a miss.
 */
import { middle, near, openHandRoom, same } from './hand-room.mjs';

const [ , , port, part, shots ] = process.argv;
if (!Number(port) || part !== 'hand') {
  console.error('canvas-modes: <port> hand');
  process.exit(2);
}
const room = await openHandRoom(Number(port), `modes-${ part }`);
const { ab, check, filed, hand, hisEdits, id, look, open, settled } = room;
const tap = async (key, modifiers = 0) => {
  await hand.key('keyDown', key, modifiers);
  await hand.key('keyUp', key, modifiers);
  await hand.frame();
};
const isOn = () =>
  hand.js(() =>
    [ ...document.querySelectorAll('[role=toolbar] button[aria-pressed=true]') ]
      .filter((one) => one.offsetParent !== null)
      .map((one) => one.getAttribute('aria-label'))
      .join(),
  );
const cursorAt = (at) =>
  hand.js(
    ([ x, y ]) => getComputedStyle(document.elementFromPoint(x, y)).cursor,
    at,
  );
const gone = (was, is) => [ 0, 1 ].map((axis) => is[ axis ] - was[ axis ]);
const finger = async (from, by) => {
  const touch = (type, at) =>
    hand.send('Input.dispatchTouchEvent', {
      touchPoints: at ? [{ x: at[ 0 ], y: at[ 1 ] }] : [],
      type,
    });
  await touch('touchStart', from);

  for (let step = 1; step <= 6; step += 1) {
    await touch(
      'touchMove',
      from.map((one, axis) => one + (by[ axis ] * step) / 6),
    );
    await hand.frame();
  }
  await touch('touchEnd');
};

const hands = async () => {
  let now = await open();
  const [ box, shop, one ] = [
    id('where you are now'),
    id('the shop'),
    id('the list'),
  ];
  const was = await filed();
  const count = hisEdits();
  await tap('h');
  check('h turns on the hand', (await isOn()) === 'hand', await isOn());
  const misses = [];

  for (const [ name, from ] of [
    [ 'a box', middle(now.parts[ box ]) ],
    [ 'a part in a section', middle(now.parts[ one ]) ],
    [
      'the title of a section',
      [ now.parts[ shop ][ 0 ] + 30, now.parts[ shop ][ 1 ] + 20 ],
    ],
    [ 'the bare desk', [ 1300, 700 ]],
  ]) {
    now = await settled();
    const cursor = await cursorAt(from);
    await hand.down(from);
    await hand.go([ from[ 0 ] + 40, from[ 1 ] + 25 ]);
    const during = await cursorAt([ from[ 0 ] + 40, from[ 1 ] + 25 ]);
    await hand.up();
    const after = await settled();
    const by = gone(now.parts[ box ], after.parts[ box ]);
    // the library begins to pan after a px or so
    if (
      cursor !== 'grab' ||
      during !== 'grabbing' ||
      !near(by, [ 40, 25 ], 8) ||
      after.path !== now.path
    )
      misses.push([ name, cursor, during, by, after.path ]);
    await hand.drag([ 1300, 700 ], [ 1260, 675 ]);
  }
  check(
    'a drag moves the view and no part, wherever it begins, with a hand for a cursor',
    misses.length === 0 &&
      hisEdits() === count &&
      same(was, await filed(), []).length === 0,
    misses,
  );
  now = await settled();
  await hand.down(middle(now.parts[ box ]));
  await hand.up();
  const picked = await settled();
  const hasHandles = await hand.js(
    () => document.querySelector('[data-handle]') !== null,
  );
  if (shots) ab('screenshot', `${ shots }/hand.png`);
  await tap('Escape');
  const then = await settled();
  check(
    'a press alone picks, with no handles on it; esc puts the hand down first and the pick stays',
    picked.path === `/${ box }` &&
      !hasHandles &&
      (await isOn()) === 'select' &&
      then.path === `/${ box }`,
    picked.path,
    hasHandles,
    then.path,
  );
  await tap('h');
  await tap('v');
  const from = middle((await settled()).parts[ box ]);
  await hand.drag(from, [ from[ 0 ] + 40, from[ 1 ] + 40 ]);
  await settled();
  check(
    'and v is the way back: a drag moves the part again',
    (await filed())[ box ].at.join() !== was[ box ].at.join(),
  );
  const fingers = [];

  for (const key of [ 'v', 'h' ]) {
    await open();
    // the page asks as it loads whether there are fingers
    await hand.send('Emulation.setTouchEmulationEnabled', {
      enabled:        true,
      maxTouchPoints: 2,
    });
    await hand.send('Page.reload');
    await room.rest(1000);
    await settled();
    await tap(key);
    now = await settled();
    const edits = hisEdits();

    for (const at of [ middle(now.parts[ box ]), [ 1300, 700 ]]) {
      const before = await settled();
      await finger(at, [ -60, 30 ]);
      const after = await look();
      const by = gone(before.parts[ shop ], after.parts[ shop ]);
      if (!near(by, [ -60, 30 ], 14) || hisEdits() !== edits)
        fingers.push([ key, at, by ]);
    }
  }
  check(
    'one finger moves the view with either, on a part too',
    fingers.length === 0,
    fingers,
  );
};

try {
  await { hand: hands }[ part ]();
} finally {
  await room.close();
}
room.tally(`canvas-modes ${ part }`);
