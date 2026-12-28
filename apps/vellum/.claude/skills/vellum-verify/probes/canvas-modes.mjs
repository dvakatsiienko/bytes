/**
 * What his mouse means with no tool that draws: `node canvas-modes.mjs <port> hand|frame|several [folder for pictures]`. `hand`: `h` and its button,
 * a drag that moves the view and no part wherever it begins, and a finger with either. `frame`: the frame that picks, `⇧` with a press and
 * `⌘A`. `several`: what he does to all he picked is one edit, beside an agent too. In its own temp folder. Exit 1 on a miss.
 */
import { holdOf, middle, near, openHandRoom, same } from './hand-room.mjs';

const [ , , port, part, shots ] = process.argv;
if (!Number(port) || ![ 'frame', 'hand', 'several' ].includes(part)) {
  console.error('canvas-modes: <port> hand|frame|several');
  process.exit(2);
}
const room = await openHandRoom(Number(port), `modes-${ part }`);
const {
  ab,
  check,
  edit,
  filed,
  hand,
  hisEdits,
  id,
  look,
  open,
  settled,
  until,
} = room;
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
  hand.js(([ x, y ]) => {
    const on = document.elementFromPoint(x, y);
    // the library lays one over the bare desk, with a cursor of its own
    const over = on.matches('.react-flow__pane') ? '::before' : undefined;

    return getComputedStyle(on, over).cursor;
  }, at);
/** a place on the line of the first arrow, off its words */
const onArrow = () =>
  hand.js(() => {
    const path = document.querySelector('.react-flow__edge path.arrow');
    const { x, y } = path
      .getPointAtLength(path.getTotalLength() / 5)
      .matrixTransform(path.getScreenCTM());

    return [ x, y ];
  });
const low = ([ , y, , h ]) => y + h - 14;
const pressTool = (name) =>
  hand.js((one) => {
    [ ...document.querySelectorAll('[role=toolbar] button') ]
      .find(
        (button) =>
          button.offsetParent !== null &&
          button.getAttribute('aria-label') === one,
      )
      .click();
  }, name);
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
  const spots = {
    'the bare desk':          [ 1300, 700 ],
    'the room of a section':  [ now.parts[ shop ][ 0 ] + 14, low(now.parts[ shop ]) ],
    'the title of a section': holdOf.title(now.parts[ shop ]),
    ...Object.fromEntries(
      [
        'where you are now',
        'it goes well',
        'some words to be selected',
        'page',
        'the list',
        'the store',
      ].map((words) => [ words, middle(now.parts[ id(words) ]) ]),
    ),
    'an arrow':          await onArrow(),
    'words on an arrow': await hand.js(() => {
      const { height, width, x, y } = document
        .querySelector('.react-flow__edgelabel-renderer [data-words]')
        .getBoundingClientRect();

      return [ x + width / 2, y + height / 2 ];
    }),
  };
  const cursors = async () => {
    const all = [];

    for (const at of Object.values(spots)) all.push(await cursorAt(at));

    return all;
  };
  const allAre = (all, cursor) => all.every((one) => one === cursor);
  // the mouse stands still from here on: the key alone changes it
  await hand.mouse('mouseMoved', spots[ 'where you are now' ]);
  const opened = await cursors();
  const rimInHand = await cursorAt(holdOf.edge(now.parts[ shop ]));
  await tap('v');
  const plain = await cursors();
  const rim = await cursorAt(holdOf.edge(now.parts[ shop ]));
  await pressTool('hand');
  const byButton = await cursors();
  await pressTool('select');
  const plainAgain = await cursors();
  check(
    'h is an open hand over the desk and every kind of part, v the plain arrow, by the key and by the button; the rim of a section keeps its own with v',
    allAre(opened, 'grab') &&
      allAre(plain, 'default') &&
      allAre(byButton, 'grab') &&
      allAre(plainAgain, 'default') &&
      rim === 'move' &&
      rimInHand === 'grab',
    Object.keys(spots),
    opened,
    plain,
    byButton,
    plainAgain,
    rim,
    rimInHand,
  );
  await tap('h');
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
    const pressed = await cursorAt(from);
    await hand.go([ from[ 0 ] + 40, from[ 1 ] + 25 ]);
    const during = await cursorAt([ from[ 0 ] + 40, from[ 1 ] + 25 ]);
    await hand.up();
    const then = await cursorAt([ from[ 0 ] + 40, from[ 1 ] + 25 ]);
    const after = await settled();
    const by = gone(now.parts[ box ], after.parts[ box ]);
    // the library begins to pan after a px or so
    if (
      cursor !== 'grab' ||
      pressed !== 'grabbing' ||
      during !== 'grabbing' ||
      then !== 'grab' ||
      !near(by, [ 40, 25 ], 8) ||
      after.path !== now.path
    )
      misses.push([ name, cursor, pressed, during, then, by, after.path ]);
    await hand.drag([ 1300, 700 ], [ 1260, 675 ]);
  }
  check(
    'a drag moves the view and no part, wherever it begins, with a hand for a cursor, closed from the press to the release',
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

const SHIFT = 8;
/** what is drawn as picked */
const litNow = () =>
  hand.js(() =>
    [ ...document.querySelectorAll('.react-flow__node [data-selected]') ]
      .map((one) => one.closest('[data-id]').dataset.id)
      .toSorted()
      .join(),
  );
const listOf = (...ids) => ids.toSorted().join();
const press = async (at, modifiers = 0) => {
  await hand.mouse('mousePressed', at, { modifiers });
  await hand.mouse('mouseReleased', at, { modifiers });
  await hand.frame();
};

const frames = async () => {
  let now = await open();
  const [ box, ok, note, shop, one, cart, store ] = [
    'where you are now',
    'it goes well',
    'some words to be selected',
    'the shop',
    'the list',
    'the cart',
    'the store',
  ].map(id);
  const count = hisEdits();
  const [ x, y, w, h ] = now.parts[ box ];
  const [ okX, , okW ] = now.parts[ ok ];
  const desk = [ x - 30, y - 30 ];
  const cursor = await cursorAt(desk);
  await hand.down(desk);
  await hand.go([ okX + okW / 2, y + h / 2 ]);
  const during = {
    frame: await hand.js(() => {
      const it = document
        .querySelector('[data-frame]')
        ?.getBoundingClientRect();

      return it && [ it.x, it.y, it.width, it.height ];
    }),
    lit: await litNow(),
  };
  if (shots) ab('screenshot', `${ shots }/frame.png`);
  await hand.up();
  let after = await settled();
  check(
    'with v a drag over empty room draws a frame, under an arrow cursor, and the view stands still; what it touches is lit while he drags and picked once he lets go',
    cursor === 'default' &&
      near(
        during.frame ?? [ 0, 0, 0, 0 ],
        [ ...desk, okX + okW / 2 - desk[ 0 ], y + h / 2 - desk[ 1 ] ],
        1.5,
      ) &&
      during.lit === listOf(box, ok) &&
      (await litNow()) === listOf(box, ok) &&
      after.view === now.view &&
      after.path === '' &&
      (await hand.js(() => !document.querySelector('[data-frame]'))),
    cursor,
    during,
    await litNow(),
    after.path,
  );
  if (shots) ab('screenshot', `${ shots }/picked.png`);
  await press(middle(now.parts[ note ]), SHIFT);
  const more = await litNow();
  await press(middle(now.parts[ box ]), SHIFT);
  const less = await litNow();
  await press([ 1300, 750 ], SHIFT);
  const beside = await litNow();
  await press(middle(now.parts[ note ]), SHIFT);
  after = await settled();
  check(
    '⇧ and a press adds one or drops one, beside all of them it changes nothing, and the last one left is the picked part',
    more === listOf(box, note, ok) &&
      less === listOf(note, ok) &&
      beside === less &&
      after.path === `/${ ok }`,
    more,
    less,
    beside,
    after.path,
  );
  await press(middle(now.parts[ box ]), SHIFT);
  const two = await litNow();
  await tap('Escape');
  const none = await litNow();
  await tap('a', 4);
  const all = await litNow();
  await press([ 1300, 750 ]);
  check(
    '⇧ begins with the one he had, esc lets go of all, ⌘A picks all of the whole and a press on the desk lets go',
    two === listOf(box, ok) &&
      none === '' &&
      all === listOf(...Object.keys(now.parts).filter((it) => it[ 0 ] !== 'a')) &&
      (await litNow()) === '',
    two,
    none,
    all,
    await litNow(),
  );
  const [ sx, sy, sw, sh ] = now.parts[ shop ];
  const [ lx, ly, , lh ] = now.parts[ one ];
  const room = [ sx + 14, sy + sh - 14 ];
  const roomCursor = await cursorAt(room);
  await hand.drag(room, [ lx + 20, ly + lh / 2 ]);
  const inner = await settled();
  await tap('Escape');
  await tap('Escape');
  await hand.drag([ sx - 20, sy + sh + 20 ], [ lx + 20, ly + lh / 2 ]);
  const over = await litNow();
  check(
    'a frame in the room of a section means what stands there, one over its edge the section too; no edit was made',
    roomCursor === 'default' &&
      inner.path === `/${ one }` &&
      over === listOf(shop, one) &&
      hisEdits() === count,
    roomCursor,
    inner.path,
    over,
    [ sw, cart ],
  );
  await tap('Escape');
  await hand.down(desk);
  await hand.go([ x + w / 2, y + h / 2 ]);
  await tap('Escape');
  await hand.up();
  const dropped = await litNow();
  await press(middle(now.parts[ store ]), SHIFT);
  await press(middle(now.parts[ box ]), SHIFT);
  now = await settled();
  const closed = await litNow();
  await press(middle(now.parts[ store ]));
  await settled();
  await press(middle((await settled()).parts[ id('number one') ]));
  await tap('a', 4);
  const inLevel = await litNow();
  check(
    'esc drops a frame; ⇧ on a closed level picks and does not open it; ⌘A in an open level picks what stands in that one',
    dropped === '' &&
      closed === listOf(store, box) &&
      inLevel === listOf(id('number one'), id('number two')),
    dropped,
    closed,
    inLevel,
  );
};

const severals = async () => {
  let now = await open();
  const [ box, ok, shop, one, cart ] = [
    'where you are now',
    'it goes well',
    'the shop',
    'the list',
    'the cart',
  ].map(id);
  const was = await filed();
  const pickAll = async (...ids) => {
    await press([ 1300, 750 ]);
    now = await settled();

    for (const it of ids)
      await press(
        it === shop ? holdOf.title(now.parts[ it ]) : middle(now.parts[ it ]),
        SHIFT,
      );
  };
  const far = (all, it) => gone(was[ it ].at, all[ it ].at);
  const back = async () => {
    await tap('z', 4);
    await settled();

    return same(was, await filed(), []);
  };
  let count = hisEdits();
  await pickAll(box, shop, one);
  const from = middle(now.parts[ box ]);
  await hand.down(from);
  await hand.go([ from[ 0 ] + 50, from[ 1 ] + 90 ]);
  const mid = await look();
  if (shots) ab('screenshot', `${ shots }/several-held.png`);
  await hand.up();
  const after = await settled();
  let file = await filed();
  const by = [ 50 / now.zoom, 90 / now.zoom ];
  const moves = {
    asOne:  hisEdits() === count + 1,
    box:    near(far(file, box), by, 1),
    inner:  far(file, one).join() === '0,0' && far(file, cart).join() === '0,0',
    lit:    await litNow(),
    others: same(was, file, [ box, shop ]),
    seen:   [ box, shop, one, cart ].every((it) =>
      near(gone(now.parts[ it ], mid.parts[ it ]), [ 50, 90 ], 1),
    ),
    shop: near(far(file, shop), by, 1),
    view: after.view === now.view,
  };
  const undone = await back();
  check(
    'a section and a part in it picked with a box move once, as he sees them, in one edit; they stay picked, and one ⌘Z takes it back',
    moves.asOne &&
      moves.box &&
      moves.inner &&
      moves.lit === listOf(box, shop, one) &&
      moves.others.length === 0 &&
      moves.seen &&
      moves.shop &&
      moves.view &&
      undone.length === 0,
    moves,
    undone,
  );
  count = hisEdits();
  await pickAll(box, ok);
  await hand.hold('ArrowRight', 1, 3);
  await hand.key('keyUp', 'ArrowRight', 1);
  await settled();
  file = await filed();
  const [ boxBy, okBy ] = [ far(file, box), far(file, ok) ];
  const keysBack = await back();
  check(
    '⌥ and an arrow key moves them all, the whole hold in one edit',
    boxBy[ 0 ] >= 4 &&
      boxBy.join() === okBy.join() &&
      // the undo is one of his too
      hisEdits() === count + 2 &&
      keysBack.length === 0,
    boxBy,
    okBy,
    hisEdits() - count,
    keysBack,
  );
  count = hisEdits();
  await pickAll(box, ok, one);
  const choices = await hand.js(() =>
    [ ...document.querySelectorAll('[data-panel] button') ].map((button) =>
      button.getAttribute('aria-label'),
    ),
  );
  if (shots) ab('screenshot', `${ shots }/several-panel.png`);
  await press(
    middle(
      await hand.js(() => {
        const { height, width, x, y } = document
          .querySelector('[data-panel] button[aria-label=red]')
          .getBoundingClientRect();

        return [ x, y, width, height ];
      }),
    ),
  );
  await settled();
  file = await filed();
  const reds = [ box, ok, one ].filter((it) => file[ it ].colour === 'red');
  const pressed = await hand.js(() =>
    document
      .querySelector('[data-panel] [aria-pressed=true]')
      ?.getAttribute('aria-label'),
  );
  const colourBack = await back();
  check(
    'their panel has the colours alone, and one press colours all of them in one edit',
    choices.join() === 'none,blue,green,yellow,red' &&
      reds.length === 3 &&
      pressed === 'red' &&
      colourBack.length === 0 &&
      hisEdits() === count + 2,
    choices,
    reds,
    pressed,
    colourBack,
  );
  count = hisEdits();
  await pickAll(ok, shop, cart);
  await tap('Backspace');
  await settled();
  file = await filed();
  const left = Object.keys(file);
  const says = await hand.js(
    () => document.querySelector('[data-drawing]').textContent,
  );
  const deletedBack = await back();
  check(
    '⌫ deletes them, all in the section too, in one edit, and says so',
    ![ ok, shop, one, cart ].some((it) => left.includes(it)) &&
      left.includes(box) &&
      says.includes('deleted') &&
      deletedBack.length === 0 &&
      hisEdits() === count + 2,
    left,
    deletedBack,
    hisEdits() - count,
  );

  /** he is told that the part was changed, and sees its new colour: his next press goes by what the page shows */
  const toldOf = async (part, words, colour) => {
    const { told } = await until(
      () =>
        hand.js((one) => {
          const node = document.querySelector(
            `.react-flow__node[data-id="${ one }"]`,
          );

          return {
            colour: (node?.querySelector('[data-colour]') ?? node)?.dataset
              .colour,
            told: document.body.innerText,
          };
        }, part),
      (now) =>
        now.colour === colour &&
        now.told.includes(`${ part } «${ words }» was changed`),
      20_000,
    );

    return told;
  };
  // an agent's edit lands while his is on the way: the server goes by what he saw
  await pickAll(box, ok);
  await hand.isAway(true);
  const at = middle(now.parts[ box ]);
  await hand.drag(at, [ at[ 0 ] + 40, at[ 1 ] + 40 ]);
  await edit({ does: 'change', part: ok, set: { colour: 'green' } });
  await hand.isAway(false);
  const told = await toldOf(ok, 'it goes well', 'green');
  await look();
  file = await filed();
  const isNone = same(was, file, [ ok ]).length === 0;
  const isOkStill = file[ ok ].at.join() === was[ ok ].at.join();
  if (shots) ab('screenshot', `${ shots }/several-refused.png`);
  check(
    'with one of them changed by an agent meanwhile none is moved, and a line names that part',
    isNone && isOkStill && told.includes(`${ ok } «it goes well» was changed`),
    isNone,
    isOkStill,
    told.slice(0, 900),
  );
  await hand.drag(at, [ at[ 0 ] + 40, at[ 1 ] + 40 ]);
  await settled();
  file = await filed();
  check(
    'and pressed again it goes, over the agent’s colour',
    file[ box ].at.join() !== was[ box ].at.join() &&
      file[ ok ].at.join() !== was[ ok ].at.join() &&
      file[ ok ].colour === 'green',
    file[ box ],
    file[ ok ],
    await litNow(),
  );
  await edit({ does: 'change', part: box, set: { text: 'said by clio' } });
  await settled();
  await tap('z', 4);
  await settled();
  file = await filed();
  check(
    'an undo after an agent’s later edit takes back his alone',
    file[ box ].at.join() === was[ box ].at.join() &&
      file[ box ].text === 'said by clio' &&
      file[ ok ].at.join() === was[ ok ].at.join(),
    file[ box ],
    file[ ok ],
  );

  // one that would go with its section was picked too, so what becomes of it counts
  await pickAll(shop, one);
  await hand.isAway(true);
  await tap('Backspace');
  const isGone = !(shop in (await look()).parts);
  await edit({ does: 'change', part: one, set: { colour: 'blue' } });
  await hand.isAway(false);
  const why = await toldOf(one, 'the list', 'blue');
  const still = await litNow();
  await tap('.');
  const hasFocus = await hand.js(() =>
    document.activeElement?.closest('[data-panel]') ? 'panel' : 'none',
  );
  await tap('Escape');
  await tap('Backspace');
  await settled();
  check(
    'a delete refused for a part inside a picked section names it and leaves both picked; «.» leads to their colours, and ⌫ again deletes them',
    isGone &&
      still === listOf(shop, one) &&
      why.includes(`${ one } «the list» was changed`) &&
      hasFocus === 'panel' &&
      !(shop in (await filed())),
    isGone,
    still,
    hasFocus,
    why.slice(0, 600),
  );
};

try {
  await { frame: frames, hand: hands, several: severals }[ part ]();
} finally {
  await room.close();
}
room.tally(`canvas-modes ${ part }`);
