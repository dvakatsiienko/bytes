/**
 * A closed level shows that it opens: `node blueprint-peek.mjs <port>`. A closed one, an open one, a box, a circle, a section and a
 * design's screen under the mouse: the finger, the lift and the picture of what it holds on the first alone, by keys with the
 * pick; none of it with the hand, a tool, the comment pointer or a drag; an empty level; reduced motion. In its own temp folder.
 * Exit 1 on a miss.
 */
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { DRAW, holdOf, middle, openHandRoom } from './hand-room.mjs';

const {
  ab,
  check,
  close,
  hand,
  id,
  made,
  open,
  port,
  rest,
  settled,
  tally,
  tap,
} = await openHandRoom({ draw: `${ DRAW }\nnext\nlevel bare: nothing yet` });
/** what a part shows under the mouse, or picked */
const shown = (one) =>
  hand.js((part) => {
    const node = document.querySelector(`.react-flow__node[data-id="${ part }"]`);
    const body = node.querySelector('[data-id]');
    const peek = document.querySelector('[data-peek]');
    const rect = (it) => {
      const { bottom, left, right, top } = it.getBoundingClientRect();

      return { bottom, left, right, top };
    };
    const [ own, at ] = [ rect(node), peek && rect(peek) ];

    return {
      cursor: getComputedStyle(body).cursor,
      isApart:
        at &&
        (at.left >= own.right ||
          at.right <= own.left ||
          at.top >= own.bottom ||
          at.bottom <= own.top),
      isWhole:
        at &&
        at.left >= 0 &&
        at.top >= 0 &&
        at.right <= innerWidth &&
        at.bottom <= innerHeight,
      lift:   getComputedStyle(body).transform,
      of:     peek?.dataset.peek,
      shapes: peek?.querySelectorAll(
        '.sketch-shape, .sketch-section, .sketch-words',
      ).length,
      words: peek?.textContent,
    };
  }, one);
const isBare = ({ lift, of }) => of === undefined && lift === 'none';
const over = async (one, now, grip = middle) => {
  await hand.go([ 720, 860 ], 1);
  await hand.go(grip(now.parts[ one ]), 2);
  await rest(350);

  return shown(one);
};

try {
  const ids = {
    bare:    id('nothing yet'),
    box:     id('where you are now'),
    circle:  id('it goes well'),
    level:   id('the store'),
    page:    Object.keys(made).find((one) => one.startsWith('d')),
    section: id('the shop'),
  };
  const now = await open();
  const level = await over(ids.level, now);
  ab('screenshot', join(tmpdir(), `vellum-peek-${ port }.png`));
  const others = {};

  for (const name of [ 'box', 'circle', 'page', 'section' ])
    others[ name ] = await over(
      ids[ name ],
      now,
      name === 'section' ? holdOf.title : middle,
    );
  const bare = await over(ids.bare, now);
  check(
    'only a closed level has the finger, the lift and a picture of what it holds, whole beside its tile and with no words',
    level.cursor === 'pointer' &&
      level.lift !== 'none' &&
      level.of === ids.level &&
      level.shapes === 2 &&
      level.words === '' &&
      level.isApart &&
      level.isWhole &&
      Object.values(others).every(
        (one) => isBare(one) && one.cursor === 'default',
      ),
    level,
    others,
  );
  check(
    'an empty one has the finger and the lift, and no picture',
    bare.cursor === 'pointer' && bare.lift !== 'none' && bare.of === undefined,
    bare,
  );

  await hand.go(middle(now.parts[ ids.box ]), 1);
  await hand.down(middle(now.parts[ ids.box ]));
  await hand.up();
  await settled();
  const beside = await over(ids.level, now);
  const panel = await hand.js(() => {
    const [ bar, peek ] = [ '[data-panel]', '[data-peek]' ].map((one) =>
      document.querySelector(one)?.getBoundingClientRect(),
    );

    return {
      isOff:
        !!bar &&
        !!peek &&
        (bar.right <= peek.left ||
          bar.left >= peek.right ||
          bar.bottom <= peek.top ||
          bar.top >= peek.bottom),
      isOpen: !!bar,
    };
  });
  await tap('Escape');
  check(
    'with the colours of another part open it shows what it holds too, clear of them',
    beside.of === ids.level && panel.isOpen && panel.isOff,
    beside,
    panel,
  );

  const modes = {};

  for (const [ name, key, cursor ] of [
    [ 'the hand', 'h', 'grab' ],
    [ 'a tool', 'r', 'crosshair' ],
    [ 'the comment pointer', 'c', 'url' ],
  ]) {
    await tap(key);
    const one = await over(ids.level, now);
    modes[ name ] = { ...one, isRight: one.cursor.startsWith(cursor) };
    await tap(name === 'the hand' ? 'v' : 'Escape');
  }
  const again = await over(ids.level, now);
  check(
    'with the hand, a tool and the comment pointer the cursor is theirs, with no lift and no picture; with `v` they are back',
    Object.values(modes).every((one) => one.isRight && isBare(one)) &&
      again.of === ids.level,
    modes,
    again,
  );

  const from = middle(now.parts[ ids.level ]);
  await hand.go(from, 1);
  await hand.down(from);
  await hand.go([ from[ 0 ] + 40, from[ 1 ] + 40 ]);
  await rest(300);
  const dragged = await shown(ids.level);
  await tap('Escape');
  await hand.up();
  check('a drag takes the picture away', dragged.of === undefined, dragged);

  await open(`/${ ids.section }`);
  await hand.go([ 1300, 700 ], 1);
  let picked;

  for (let step = 0; step < 4 && picked?.of === undefined; step += 1) {
    await tap('ArrowDown');
    await settled();
    await rest(300);
    picked = await shown(ids.level);
  }
  const { path } = await settled();
  const gone = [];

  // out of the window by its own side, and back
  for (const by of [ 1600, -1600 ]) {
    await hand.wheel(by, 0);
    await rest(300);
    gone.push((await shown(ids.level)).of);
  }
  check(
    'with its tile scrolled out of the window the picture is gone too, and back with it',
    gone[ 0 ] === undefined && gone[ 1 ] === ids.level,
    gone,
  );
  await tap('Enter');
  await rest(300);
  const entered = await shown(ids.level);
  check(
    'by keys the lift and the picture come with the pick, and `⏎` opens it',
    path === `/${ ids.level }` &&
      picked.of === ids.level &&
      picked.lift !== 'none' &&
      isBare(entered) &&
      entered.cursor === 'default',
    path,
    picked,
    entered,
  );

  const opened = await open(`/${ ids.level }`);
  const title = await over(ids.level, opened, holdOf.title);
  check(
    'an open one has none of it',
    isBare(title) && title.cursor === 'default',
    title,
  );

  ab('set', 'media', 'light', 'reduced-motion');
  await open();
  // he had it open, and that is kept
  await tap('x');
  await tap('Escape');
  const still = await over(ids.level, await settled());
  check(
    'with reduced motion nothing moves: the finger and the picture alone',
    still.cursor === 'pointer' &&
      still.lift === 'none' &&
      still.of === ids.level,
    still,
  );
} finally {
  await close();
}
tally('blueprint peek');
