/**
 * An open level lies over the drawing: `node blueprint-over.mjs <port>`. Nine tiles, three of them levels: one opened, drawn in, a part
 * moved in it, closed, with every frame on the way read; a second one opened beside it; three that an older page left open; a level
 * at the right edge and one in a level; presses, a tool and keys beside it. In its own temp folder. Exit 1 on a miss.
 */
import { readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { holdOf, middle, openHandRoom, same } from './hand-room.mjs';

const {
  ab,
  call,
  check,
  close,
  file,
  filed,
  hand,
  hisEdits,
  id,
  levelsKey,
  made,
  open,
  port,
  rest,
  settled,
  tally,
  tap,
} = await openHandRoom({
  draw: `level stash: the stash
  box one: number one
  box two: number two
  next
  box three: number three
  box four: number four
box guard: the guard
level far: far right
  box east: goes east
  box west: goes west
next
box holds: one writer
box redact: hidden keys
box orbit: his orbit
next
level house: the house
  box door: a door
  level cellar: the cellar
    box wine: the wine
    box coal: the coal
box wind: a fresh start
box quiet: no noise
stash -> guard: asks
guard -> far
holds -> redact: hides
one -> redact
orbit -> far`,
});
const ids = Object.fromEntries(
  [
    [ 'stash', 'the stash' ],
    [ 'far', 'far right' ],
    [ 'house', 'the house' ],
    [ 'cellar', 'the cellar' ],
    [ 'one', 'number one' ],
    [ 'two', 'number two' ],
    [ 'four', 'number four' ],
    [ 'redact', 'hidden keys' ],
    [ 'wind', 'a fresh start' ],
    [ 'wine', 'the wine' ],
  ].map(([ name, words ]) => [ name, id(words) ]),
);
const tiles = Object.keys(made).filter(
  (one) => !made[ one ].from && made[ one ].in === undefined,
);
const press = async (at) => {
  await hand.go(at, 2);
  await hand.down(at);
  await hand.up();
};
/** each place, size and way that is drawn, in the drawing's own px, at every frame from now on */
const startFrames = () =>
  hand.js(() => {
    const seen = {};
    const note = (key, value) => {
      seen[ key ] ??= [];
      if (seen[ key ].at(-1) !== value) seen[ key ].push(value);
    };
    window.framesRead = { count: 0, isOn: true, seen };

    const read = () => {
      for (const node of document.querySelectorAll('.react-flow__node'))
        note(
          node.dataset.id,
          `${ node.style.transform } ${ node.offsetWidth } ${ node.offsetHeight }`,
        );

      for (const edge of document.querySelectorAll('.react-flow__edge'))
        note(
          edge.dataset.id,
          edge.querySelector('path.arrow')?.getAttribute('d'),
        );
      window.framesRead.count += 1;
      if (window.framesRead.isOn) requestAnimationFrame(read);
    };
    read();
  });
const stopFrames = () =>
  hand.js(() => {
    window.framesRead.isOn = false;

    return window.framesRead;
  });
/** what of these stood in more than one way */
const movedIn = ({ seen }, of) =>
  of.filter((one) => seen[ one ]?.length !== 1).map((one) => [ one, seen[ one ] ]);
const openNow = () =>
  hand.js(() =>
    [ ...document.querySelectorAll('.react-flow__node [data-fold]') ].map(
      (fold) => fold.closest('.react-flow__node').dataset.id,
    ),
  );
const veilNow = () =>
  hand.js(() => document.querySelector('[data-veil]')?.dataset.veil);
/** a spot in the window where a part, or the room of a level, is on top, with so much of it free around */
const spotOf = (part, wide = 4, high = 4) =>
  hand.js(
    (one, w, h) => {
      const isIt = (x, y) =>
        document.elementFromPoint(x, y)?.closest('[data-id]')?.dataset.id ===
        one;
      const { bottom, left, right, top } = document
        .querySelector(`.react-flow__node[data-id="${ one }"]`)
        .getBoundingClientRect();

      for (let y = top + 50; y + h < bottom - 6; y += 6)
        for (let x = left + 8; x + w < right - 8; x += 6)
          if (
            [ 0, 0.25, 0.5, 0.75, 1 ].every((along) =>
              [ 0, 0.5, 1 ].every((down) => isIt(x + w * along, y + h * down)),
            )
          )
            return [ x, y ];

      return null;
    },
    part,
    wide,
    high,
  );
/** a spot of a dimmed part, where the open level leaves it in sight */
const dimmedSpot = (part) =>
  hand.js((one) => {
    const { bottom, left, right, top } = document
      .querySelector(`.react-flow__node[data-id="${ one }"]`)
      .getBoundingClientRect();

    for (
      let y = Math.max(4, top + 6);
      y < Math.min(bottom, innerHeight - 90);
      y += 6
    )
      for (
        let x = Math.max(4, left + 6);
        x < Math.min(right, innerWidth);
        x += 6
      )
        if (document.elementFromPoint(x, y)?.closest('[data-veil=on]'))
          return [ x, y ];

    return null;
  }, part);
const isWhole = ([ x, y, w, h ]) =>
  x >= 0 && y >= 0 && x + w <= 1440 && y + h <= 900;
const others = (level) =>
  Object.keys(made).filter(
    (one) =>
      one !== level &&
      (made[ one ].from
        ? [ made[ one ].from, made[ one ].to ].every((end) => tiles.includes(end))
        : tiles.includes(one)),
  );

try {
  const start = await open('');
  const before = await filed();
  const count = hisEdits();
  await startFrames();
  await press(middle(start.parts[ ids.stash ]));
  const opened = await settled();
  const veil = await veilNow();
  const shot = join(tmpdir(), `vellum-over-${ port }.png`);
  ab('screenshot', shot);
  console.log(`   ${ shot }`);
  await tap('r');
  const free = await spotOf(ids.stash, 44, 24);
  await hand.drag(free, [ free[ 0 ] + 44, free[ 1 ] + 24 ]);
  await tap('v');
  const drawn = await settled();
  const from = holdOf.low(drawn.parts[ ids.four ]);
  await hand.drag(from, [ from[ 0 ] + 26, from[ 1 ] + 18 ]);
  await settled();
  const beside = await dimmedSpot(ids.wind);
  await press(beside);
  const shut = await settled();
  await rest(300);
  const frames = await stopFrames();
  const after = await filed();
  const fresh = Object.keys(after).filter((one) => !(one in before));
  check(
    'a level opens over the drawing, whole in the window, and the rest is dimmed under it',
    ids.one in opened.parts &&
      isWhole(opened.parts[ ids.stash ]) &&
      veil === 'on',
    opened.parts[ ids.stash ],
    veil,
  );
  check(
    'opened, drawn in, a part moved in it and closed: no other tile and no arrow between them moved by a px at any frame',
    frames.count > 30 && movedIn(frames, others(ids.stash)).length === 0,
    frames.count,
    movedIn(frames, others(ids.stash)),
  );
  check(
    'it closes into its own tile, by a press beside it, which does nothing else there',
    !(ids.one in shut.parts) &&
      frames.seen[ ids.stash ].at(-1) === frames.seen[ ids.stash ][ 0 ] &&
      (await veilNow()) === 'off' &&
      shut.path !== `/${ ids.wind }`,
    frames.seen[ ids.stash ],
    shut.path,
  );
  check(
    'the file changed by his two edits alone',
    hisEdits() === count + 2 &&
      fresh.length === 1 &&
      after[ fresh[ 0 ] ].in === ids.stash &&
      after[ ids.four ].at.join() !== before[ ids.four ].at.join() &&
      same(before, after, [ ids.four ]).length === 0,
    fresh,
    same(before, after, [ ids.four ]),
    hisEdits() - count,
  );

  // one he opens beside it closes the first
  await press(middle((await settled()).parts[ ids.stash ]));
  await settled();
  await tap('r');
  const room = await spotOf(ids.stash, 44, 24);
  await hand.drag(room, [ room[ 0 ] + 44, room[ 1 ] + 24 ]);
  await tap('v');
  await settled();
  let second = await dimmedSpot(ids.far);

  // it may stand out of his sight
  for (let tries = 0; tries < 6 && !second; tries += 1) {
    await tap('-');
    await settled();
    second = await dimmedSpot(ids.far);
  }
  await startFrames();
  await press(second);
  const two = await settled();
  const change = await stopFrames();
  const kept = await filed();
  check(
    'a press on a dimmed closed level opens that one, and the first closes into its tile with what he drew in it',
    (await openNow()).join() === ids.far &&
      two.path === `/${ ids.far }` &&
      Object.values(kept).filter((part) => part.in === ids.stash).length ===
        6 &&
      isWhole(two.parts[ ids.far ]) &&
      movedIn(
        change,
        others(ids.stash).filter((one) => one !== ids.far),
      ).length === 0,
    await openNow(),
    two.path,
    two.parts[ ids.far ],
  );

  // a press beside it with a tool, and on a part that is no level
  const edits = hisEdits();
  const at = await dimmedSpot(ids.redact);
  await tap('r');
  await press(at);
  await settled();
  const byTool = [ await openNow(), hisEdits() - edits ];
  await tap('v');
  check(
    'a press beside it with a tool on closes it, and draws nothing',
    byTool[ 0 ].length === 0 && byTool[ 1 ] === 0,
    byTool,
  );
  await open(`/${ ids.far }`);
  await tap('Enter');
  await settled();
  const near = await dimmedSpot(ids.redact);
  await hand.drag(near, [ near[ 0 ] + 60, near[ 1 ] + 40 ]);
  await settled();
  check(
    'a drag that begins beside it takes no part along',
    hisEdits() === edits,
    hisEdits() - edits,
  );

  // by keys he stays in it, from the level itself too, as right after he opened it
  await open(`/${ ids.stash }`);
  await tap('a', 4);
  const all = await hand.js(() =>
    [ ...document.querySelectorAll('.react-flow__node [data-selected]') ].map(
      (one) => one.closest('.react-flow__node')?.dataset.id,
    ),
  );
  await open(`/${ ids.one }`);
  const walked = [];

  for (const key of [
    'ArrowDown',
    'ArrowDown',
    'ArrowDown',
    'ArrowRight',
    'ArrowRight',
  ]) {
    await tap(key);
    walked.push((await settled()).path.slice(1));
  }
  const now = await filed();
  check(
    'the arrow keys and ⌘A stay in the open level',
    all.length === 6 &&
      [ ...walked, ...all ].every((one) => now[ one ]?.in === ids.stash),
    walked,
    all,
  );

  // a step back takes the picked part away, and he is still in the level
  await open(`/${ ids.stash }`);
  await tap('r');
  const spare = await spotOf(ids.stash, 44, 24);
  await hand.drag(spare, [ spare[ 0 ] + 44, spare[ 1 ] + 24 ]);
  await tap('v');
  const withNew = (await settled()).path;
  const many = Object.keys(await filed()).length;
  await tap('z', 4);
  await settled();
  await rest(300);
  check(
    'a step back of what he drew in the open level leaves it open',
    Object.keys(await filed()).length === many - 1 &&
      (await openNow()).join() === ids.stash,
    withNew,
    await openNow(),
  );

  // `esc` on the level itself, by its motion: its ground goes small step by step
  await open(`/${ ids.stash }`);
  const highNow = () =>
    hand.js((one) => {
      window.highs = [];
      window.moves = 0;
      const read = () => {
        const part = document.querySelector(
          `.react-flow__node [data-id="${ one }"]`,
        );
        window.highs.push(Math.round(part.offsetHeight));
        if (
          part.getAnimations().some((is) => is.transitionProperty === 'height')
        )
          window.moves += 1;
        if (window.highs.length < 40) requestAnimationFrame(read);
      };
      read();
    }, ids.stash);
  await highNow();
  await tap('Escape');
  await settled();
  await rest(700);
  // how many steps he gets hangs on how busy the Mac is; that its height is on its way does not
  const stepsNow = () =>
    hand.js(() => ({ highs: [ ...new Set(window.highs) ], moves: window.moves }));
  const byEsc = await stepsNow();
  const isClosed = (await openNow()).length === 0;
  await highNow();
  await press(middle((await settled()).parts[ ids.stash ]));
  await settled();
  await rest(700);
  const byPress = await stepsNow();
  check(
    '`esc` on the open level closes it, and it goes small and large again by steps',
    isClosed &&
      [ byEsc, byPress ].every(
        ({ highs, moves }) => moves > 1 && highs.length > 2,
      ),
    isClosed,
    byEsc,
    byPress,
  );

  // one in the other
  await open(`/${ ids.wine }`);
  const deep = await openNow();
  const inner = (await settled()).parts;
  await startFrames();
  const over = await hand.js((outer) => {
    const rect = document
      .querySelector(`.react-flow__node[data-id="${ outer }"]`)
      .getBoundingClientRect();

    for (let y = rect.top + 4; y < rect.bottom; y += 4)
      for (let x = rect.left + 4; x < rect.right; x += 4)
        if (
          x < innerWidth &&
          y < innerHeight &&
          document.elementFromPoint(x, y)?.closest('[data-veil=on]')
        )
          return [ x, y ];

    return null;
  }, ids.house);
  await press(over);
  const outer = await settled();
  const nested = await stopFrames();
  check(
    'a level in a level: both are open, a press in the room of the outer one closes the inner alone, and nothing else moves',
    [ ...deep ].toSorted().join() === [ ids.house, ids.cellar ].toSorted().join() &&
      (await openNow()).join() === ids.house &&
      ids.cellar in outer.parts &&
      movedIn(nested, others(ids.house)).length === 0,
    deep,
    over,
    inner[ ids.house ],
    await openNow(),
  );

  // three an older page left open
  const bytes = readFileSync(file, 'utf8');
  await open('');
  await hand.js(
    (key, text) => localStorage.setItem(key, text),
    await levelsKey('map'),
    JSON.stringify({ drawing: 0, ids: [ ids.far, ids.house, ids.stash ] }),
  );
  const old = await open('');
  check(
    'three open ones of an older page: one is open, the others are tiles, and the file is as it was',
    (await openNow()).join() === ids.stash &&
      tiles.every((one) => one in old.parts) &&
      readFileSync(file, 'utf8') === bytes,
    await openNow(),
  );

  // a part he drags out of it, and a comment he reads in it
  await open(`/${ ids.stash }`);
  await tap('-');
  const full = await settled();
  const beyond = await hand.js(() => {
    for (let y = innerHeight - 120; y > 80; y -= 10)
      for (let x = 40; x < innerWidth - 200; x += 10)
        if (
          [ 0, 160 ].every((off) =>
            document.elementFromPoint(x + off, y)?.closest('[data-veil=on]'),
          )
        )
          return [ x + 80, y ];

    return null;
  });
  await hand.drag(holdOf.low(full.parts[ ids.one ]), beyond);
  await settled();
  const out = (await filed())[ ids.one ];
  check(
    'a part he drags out of the open level lies on the desk, and the level closes',
    out.in === undefined && (await openNow()).length === 0,
    out,
    await openNow(),
  );
  await tap('z', 4);
  await settled();

  // two of them, or a copy of the two: the path leads to none, so nothing else would close it
  for (const [ what, alt ] of [
    [ 'two parts', 0 ],
    [ 'a copy of two parts', 1 ],
  ]) {
    await open(`/${ ids.stash }`);
    await settled();

    for (const [ index, part ] of [ ids.one, ids.two ].entries()) {
      const at = holdOf.low((await settled()).parts[ part ]);
      const shift = { modifiers: index * 8 };
      await hand.mouse('mousePressed', at, shift);
      await hand.mouse('mouseReleased', at, shift);
    }
    const from = holdOf.low((await settled()).parts[ ids.one ]);
    const old = await filed();
    const held = { modifiers: alt };
    await hand.mouse('mousePressed', from, held);

    for (let step = 1; step <= 8; step += 1)
      await hand.mouse(
        'mouseMoved',
        from.map((one, axis) => one + ((beyond[ axis ] - one) * step) / 8),
        { buttons: 1, ...held },
      );
    await hand.mouse('mouseReleased', beyond, held);
    await settled();
    const now = await filed();
    const landed = alt
      ? Object.keys(now).filter((one) => !(one in old))
      : [ ids.one, ids.two ];
    check(
      `${ what } he drags out of the open level: on the desk, and the level closes`,
      landed.length === 2 &&
        landed.every((one) => now[ one ].in === undefined) &&
        (await openNow()).length === 0,
      landed.map((one) => now[ one ]),
      await openNow(),
    );
    await tap('z', 4);
    await settled();
  }
  await open(`/${ ids.stash }`);
  await call('/map/comments', {
    by:     'dima',
    writes: [
      {
        id:   'over-1',
        kind: 'open',
        spot: { part: ids.four },
        text: 'this one',
      },
    ],
  });
  await open('/comment/1');
  await press(await dimmedSpot(ids.far));
  await settled();
  const why = await hand.js(() =>
    [ ...document.querySelectorAll('.drawing > output') ]
      .map((one) => one.innerText)
      .join(),
  );
  check(
    'with a comment open in it a press on another level beside it opens none, and a line says why',
    (await openNow()).join() === ids.stash && why === 'a comment is open here',
    await openNow(),
    why,
  );

  // a window as narrow as a phone, with less motion asked for
  ab('set', 'viewport', '390', '844');
  ab('set', 'media', 'light', 'reduced-motion');
  await open(`/${ ids.stash }`);
  await tap('Escape');
  const narrow = await settled();
  await startFrames();
  await highNow();
  const isLess = await hand.js(
    () => matchMedia('(prefers-reduced-motion: reduce)').matches,
  );
  await press(middle(narrow.parts[ ids.stash ]));
  const wide = await settled();
  await rest(700);
  const byLess = await stepsNow();
  const isIn = (await openNow()).join() === ids.stash;
  await tap('Escape');
  await settled();
  await rest(300);
  const less = await stopFrames();
  const [ x, , w ] = wide.parts[ ids.stash ];
  check(
    'at 390 px and with less motion: it opens at once and inside the window, closes, and no other tile moves in the drawing',
    isIn &&
      (await openNow()).length === 0 &&
      isLess &&
      // css counts one of 0.01 ms as a motion for a frame: no height lies between the tile's and its own
      byLess.highs.length === 2 &&
      x >= 0 &&
      x + w <= 390 &&
      movedIn(less, others(ids.stash)).length === 0,
    { byLess, isIn, isLess, moved: movedIn(less, others(ids.stash)) },
    wide.parts[ ids.stash ],
  );
} finally {
  await close();
}
tally('blueprint-over');
