/**
 * What meets what under his hand: `node canvas-round.mjs <port> round|covers|long [folder for pictures]`. `round`: a section drawn
 * round parts that are there, a level open and an agent beside him. `covers`: a part let go of over others. `long`: an arrow key
 * held down, for a move and for a size, at the speed of a mac's keys. In its own temp folder. Exit 1 on a miss.
 */
import { holdOf, near, openHandRoom, same } from './hand-room.mjs';

const port = Number(process.argv[ 2 ]);
const [ , , , part, shots ] = process.argv;
if (!port || ![ 'covers', 'long', 'round' ].includes(part)) {
  console.error('canvas-round: <port> round|covers|long');
  process.exit(2);
}
const {
  ab,
  call,
  check,
  close,
  edit,
  filed,
  hand,
  hisEdits,
  id,
  look,
  open,
  rest,
  settled,
  tally,
  until,
} = await openHandRoom(port, `round-${ part }`);
const [ ALT, COMMAND, SHIFT ] = [ 1, 4, 8 ];
const tap = async (key, modifiers = 0) => {
  await hand.key('keyDown', key, modifiers);
  await hand.key('keyUp', key, modifiers);
  await hand.frame();
};
const says = () =>
  hand.js(() => document.querySelector('.drawing > output')?.innerText ?? '');
const newIn = (was, is) => Object.keys(is).filter((one) => !(one in was));
const shoot = (name) => {
  if (shots) ab('screenshot', `${ shots }/${ name }.png`);
};
const inOf = (parts, section) =>
  Object.keys(parts)
    .filter((one) => parts[ one ].in === section)
    .toSorted();
/** round these, with some air, as they stand in his window */
const roundOf = (parts, ids, air = 24) => {
  const all = ids.map((one) => parts[ one ]);

  return [
    [ 0, 1 ].map(
      (axis) => Math.min(...all.map((one) => one[ axis ])) - air * (axis + 1),
    ),
    [ 0, 1 ].map(
      (axis) => Math.max(...all.map((one) => one[ axis ] + one[ axis + 2 ])) + air,
    ),
  ];
};
const boxAt = async (text, at, more = {}) =>
  (
    await edit({
      does: 'add',
      kind: 'box',
      part: { at, size: [ 160, 60 ], text, ...more },
    })
  ).part;

const round = async (ids) => {
  const [ one, two, far ] = [
    await boxAt('a list', [ 400, -200 ]),
    await boxAt('a form', [ 640, -200 ]),
    await boxAt('partly', [ 880, -200 ]),
  ];
  const arrow = (
    await edit({ does: 'add', kind: 'arrow', part: { from: one, to: two } })
  ).part;
  await call('/map/comments', {
    by:     'dima',
    writes: [
      { id: 'said-1', kind: 'open', spot: { part: one }, text: 'why' },
      { id: 'said-2', kind: 'open', spot: { at: [ 600, -170 ] }, text: 'here' },
    ],
  });

  for (const isOpen of [ false, true ]) {
    let now = await open(isOpen ? `/${ ids.inLevel }` : '');
    await tap('Escape');

    // small enough that no part of it has to come into view
    for (let times = 0; times < 2; times += 1) await tap('-');
    now = await settled();
    const was = await filed();
    const count = hisEdits();
    const [ from, to ] = roundOf(now.parts, [ one, two ]);
    // over the half of the third one
    to[ 0 ] = now.parts[ far ][ 0 ] + now.parts[ far ][ 2 ] / 2;
    await tap('s');
    await hand.down(from);
    await hand.go(to);
    shoot(`round-${ isOpen }-drawn`);
    await hand.up();
    await hand.frame();
    const said = await says();
    await settled();
    const [ drawnNow ] = newIn(was, await filed());
    const frame = await hand.js((of) => {
      const { height, width, x, y } = document
        .querySelector(`[data-id="${ of }"]`)
        .getBoundingClientRect();
      const box = [ ...document.querySelectorAll('.react-flow__node') ].find(
        (node) => node.innerText.includes('a list'),
      );
      const at = box.getBoundingClientRect();
      box.style.pointerEvents = 'all';
      const under = document.elementsFromPoint(at.x + 9, at.y + at.height / 2);
      const over = under.slice(
        0,
        under.findIndex((node) => box.contains(node)),
      );

      return {
        hides: over.filter((node) => {
          const color = getComputedStyle(node).backgroundColor;

          return !/^rgba\(0, 0, 0, 0\)$|\/ 0?\.\d+\)$|, 0?\.\d+\)$/u.test(
            color,
          );
        }).length,
        rect: [ x, y, width, height ],
      };
    }, drawnNow);
    shoot(`round-${ isOpen }-typed`);
    check(
      'the frame stands where he drew it, and the parts in it are in sight',
      near(frame.rect, [ ...from, to[ 0 ] - from[ 0 ], to[ 1 ] - from[ 1 ] ], 1) &&
        frame.hides === 0,
      frame,
      from,
      to,
    );
    // the tool is put down
    await tap('Escape');
    const after = await settled();
    const stillSaid = await says();
    const is = await filed();
    const [ made, ...more ] = newIn(was, is);
    shoot(`round-${ isOpen }-there`);
    check(
      `${ isOpen ? 'beside an open level' : 'a section round two boxes' }: both are in it, the third is not, no line says so, one edit, and nothing on the screen moved`,
      more.length === 0 &&
        inOf(is, made).join() === [ one, two ].toSorted().join() &&
        said === '' &&
        stillSaid === '' &&
        hisEdits() === count + 1 &&
        after.view === now.view &&
        Object.keys(now.parts).every((id) =>
          near(now.parts[ id ].slice(0, 2), after.parts[ id ].slice(0, 2), 1),
        ) &&
        near(
          after.parts[ made ],
          [ ...from, to[ 0 ] - from[ 0 ], to[ 1 ] - from[ 1 ] ],
          5,
        ) &&
        is[ arrow ].from === one &&
        same(was, is, [ one, two ]).length === 0,
      {
        after: after.parts,
        from,
        inIt:  inOf(is, made),
        made,
        more,
        now:   now.parts,
        said,
        stillSaid,
        to,
      },
      same(was, is, [ one, two ]),
    );
    const { comments } = await call('/map');
    check(
      'what was said on one of them, and on the empty spot between them, is still there',
      comments.every(({ place }) => place.is === 'here'),
      comments.map(({ place, spot }) => [ place, spot ]),
    );
    if (!isOpen) {
      // the section takes both along
      const title = holdOf.title(after.parts[ made ]);
      await hand.drag(title, [ title[ 0 ] + 40, title[ 1 ] - 40 ]);
      const moved = await settled();
      check(
        'and the section moves with both in it',
        [ one, two ].every((id) =>
          near(
            moved.parts[ id ].slice(0, 2),
            [ after.parts[ id ][ 0 ] + 40, after.parts[ id ][ 1 ] - 40 ],
            4,
          ),
        ),
        [ one, two ].map((id) => [ after.parts[ id ], moved.parts[ id ] ]),
      );
      await tap('z', COMMAND);
      await settled();
    }
    await tap('z', COMMAND);
    const back = await settled();
    const again = await filed();
    check(
      'one ⌘Z takes the section away, and both are where they were',
      same(was, again, []).length === 0 &&
        newIn(was, again).length === 0 &&
        Object.keys(now.parts).every((id) =>
          near(now.parts[ id ], back.parts[ id ], 1),
        ),
      same(was, again, []),
      newIn(was, again),
      {
        isOpen,
        back: [ back.view, back.path, back.parts ],
        now:  [ now.view, now.path, now.parts ],
      },
    );
  }

  // an agent takes one of them elsewhere while he types
  await open();

  for (let times = 0; times < 2; times += 1) await tap('-');
  const now = await settled();
  const was = await filed();
  const [ from, to ] = roundOf(now.parts, [ one, two ]);
  await tap('s');
  // the agent is at the server first
  await hand.isAway(true);
  await hand.drag(from, to);
  await edit({ at: [ 1200, 1400 ], does: 'move', in: null, part: two });
  await hand.isAway(false);
  await until(look, ({ unsent }) => unsent === 0, 20_000);
  shoot('round-taken-away');
  const mid = await look();
  await tap('Escape');
  await settled();
  const is = await filed();
  const [ made ] = newIn(was, is);
  check(
    'one that an agent took elsewhere right after he let go stays there',
    inOf(is, made).join() === one && is[ two ].at.join() === '1200,1400',
    is[ made ],
    is[ one ],
    is[ two ],
    { from, mid: mid.parts, now: now.parts, to },
  );

  // his own, right after another: the new section is a part like any other
  const then = await look();
  const [ start, end ] = roundOf(then.parts, [ made ], 12);
  await tap('s');
  await hand.drag(start, end);
  const said = await says();
  await tap('Escape');
  await settled();
  const last = await filed();
  const [ outer ] = newIn(is, last);
  check(
    'a section round a section takes it with all that is in it, as one part',
    said === '' && inOf(last, outer).join() === made && last[ one ].in === made,
    said,
    inOf(last, outer),
    last[ one ],
  );
};

const covers = async () => {
  const [ low, up, big, bare ] = [
    await boxAt('publish the page', [ 0, 900 ]),
    await boxAt('mine', [ 300, 900 ]),
    await boxAt('large', [ 0, 1100 ], { size: [ 480, 160 ] }),
    await boxAt('', [ 600, 900 ]),
  ];
  const drop = async (one, over, off = [ 0, 0 ]) => {
    const now = await settled();
    const was = await filed();
    const [ x, y ] = holdOf.low(now.parts[ one ]);
    const by = [ 0, 1 ].map(
      (axis) =>
        now.parts[ over ][ axis ] - now.parts[ one ][ axis ] + off[ axis ] * now.zoom,
    );
    await hand.drag([ x, y ], [ x + by[ 0 ], y + by[ 1 ] ]);
    const said = await says();
    await settled();
    const is = await filed();
    shoot(`covers-${ one }-${ over }-${ off[ 0 ] }`);
    await tap('z', COMMAND);
    await settled();
    const back = await filed();

    return {
      isBack:  same(was, back, []).length === 0,
      isMoved: is[ one ].at.join() !== was[ one ].at.join(),
      isThere: over in is,
      said,
      silence: await says(),
    };
  };
  await open();
  const over = await drop(up, low);
  check(
    'right on another: the drop stands, a line says on which one, and ⌘Z brings it back',
    over.said === 'it lies on «publish the page»' &&
      over.isMoved &&
      over.isThere &&
      over.isBack,
    over,
  );
  const half = await drop(up, low, [ 20, 0 ]);
  check(
    'covered only in part: nothing is said',
    half.said === '' && half.isMoved,
    half,
  );
  const none = await drop(up, bare);
  check(
    'one with no words is named by its kind',
    none.said === 'it lies on a box',
    none,
  );
  const many = await (async () => {
    await edit({ at: [ 200, 900 ], does: 'move', in: null, part: bare });
    await rest(200);

    return drop(big, low, [ -20, -20 ]);
  })();
  check(
    'a large one let go of under small ones: they stand on it, and are counted',
    many.said === '2 parts lie on it now, not inside it',
    many,
  );
  const [ first, second, top ] = [
    await boxAt('one', [ 900, 900 ], { size: [ 160, 80 ] }),
    await boxAt('two', [ 1200, 900 ], { size: [ 160, 80 ] }),
    await boxAt('three', [ 900, 1100 ], { size: [ 160, 80 ] }),
  ];
  // an agent may not put one on another
  await edit({
    at:   [ 900, 900 ],
    by:   'dima',
    does: 'move',
    in:   null,
    part: second,
  });
  await rest(200);
  await open();
  const pile = await drop(top, first);
  check(
    'several under it are counted',
    pile.said === 'it lies on 2 parts',
    pile,
  );

  // by keys, step by step until it stands right there
  await edit({ at: [ 0, 1000 ], does: 'move', in: null, part: bare });
  await edit({ at: [ 160, 900 ], does: 'move', in: null, part: up });
  await open(`/${ up }`);
  let steps = 0;

  for (; steps < 60 && (await filed())[ up ].at[ 0 ] > 0; steps += 1) {
    await tap('ArrowLeft', ALT);
    if (steps > 38) await settled();
  }
  const said = await says();
  await settled();
  check(
    'by keys it says the same on the step that covers it',
    said === 'it lies on «publish the page»' && steps === 40,
    said,
    steps,
    (await filed())[ up ],
  );
};

const long = async (ids) => {
  /** a key that is down for so long, told as often as a mac does */
  const holdKey = async (key, modifiers, forMs, everyMs = 33) => {
    const at = [];
    const start = Date.now();
    await hand.key('keyDown', key, modifiers);
    await rest(300);

    while (Date.now() - start < forMs) {
      await hand.key('keyDown', key, modifiers, { autoRepeat: true });
      const now = await look();
      at.push([ Date.now() - start, now ]);
      await rest(everyMs);
    }
    const isHeld = (await look()).isHeld;
    await hand.key('keyUp', key, modifiers);

    return { at, isHeld };
  };
  const speedIn = (all, from, to, valueOf) => {
    const some = all.filter(([ ms ]) => ms >= from && ms < to);
    const [ first, last ] = [ some[ 0 ], some.at(-1) ];

    return (
      ((valueOf(last[ 1 ]) - valueOf(first[ 1 ])) / (last[ 0 ] - first[ 0 ])) * 1000
    );
  };

  for (const zoom of [ 'near', 'far' ])
    for (const [ name, modifiers, valueOf, fileOf ] of [
      [ 'a move', ALT, (now) => now.parts[ ids.box ][ 0 ], (it) => it.at[ 0 ] ],
      [
        'a size',
        ALT + SHIFT,
        (now) => now.parts[ ids.box ][ 2 ],
        (it) => it.size[ 0 ],
      ],
    ]) {
      await open(`/${ ids.box }`);
      if (zoom === 'far') for (let n = 0; n < 4; n += 1) await tap('-');
      const { zoom: scale } = await settled();
      const was = (await filed())[ ids.box ];
      await tap('ArrowRight', modifiers);
      await settled();
      const one = (await filed())[ ids.box ];
      const count = hisEdits();
      const { at, isHeld } = await holdKey('ArrowRight', modifiers, 2800);
      await settled();
      const is = (await filed())[ ids.box ];
      const [ slow, fast ] = [
        speedIn(at, 300, 700, valueOf),
        speedIn(at, 2100, 2800, valueOf),
      ];
      check(
        `${ name }, ${ zoom }: one press is 4 px, held it goes on and gets faster, to a speed he can stop at; on the grid, and one edit`,
        fileOf(one) - fileOf(was) === 4 &&
          isHeld &&
          slow > 20 &&
          slow < 260 &&
          fast > 1.8 * slow &&
          fast > 300 &&
          fast < 700 &&
          fileOf(is) % 4 === 0 &&
          near(
            [ fileOf(is) ],
            [ fileOf(one) + (valueOf(at.at(-1)[ 1 ]) - valueOf(at[ 0 ][ 1 ])) / scale ],
            24 / scale,
          ) &&
          hisEdits() === count + 1,
        { count: hisEdits() - count, fast, is, one, scale, slow, was },
      );
      await tap('z', COMMAND);
      await settled();
      const back = (await filed())[ ids.box ];
      check(
        `${ name }, ${ zoom }: one ⌘Z takes the whole hold back`,
        back.at.join() === one.at.join() &&
          back.size.join() === one.size.join(),
        back,
        one,
      );
    }
  await open();

  for (const [ w, h ] of [
    [ 1440, 900 ],
    [ 1440, 700 ],
    [ 1100, 820 ],
  ]) {
    ab('set', 'viewport', String(w), String(h));
    await rest(200);
    await tap('?', SHIFT);
    const list = await hand.js(() => {
      const node = document.querySelector('[data-keys]');
      const rows = [ ...node.querySelectorAll('dd') ].filter((one) =>
        one.textContent.includes('hold it'),
      );

      const left = (one) => Math.round(one.getBoundingClientRect().left);

      return {
        hidden:   node.scrollHeight - node.clientHeight,
        isColumn: [ ...node.querySelectorAll('section') ].every(
          (one) =>
            new Set([ ...one.querySelectorAll('dt') ].map(left)).size === 1 &&
            new Set([ ...one.querySelectorAll('dd') ].map(left)).size === 1,
        ),
        // words of two lines, or keys that run into the words
        isCut: [ ...node.querySelectorAll('dt, dd') ].some(
          (one) => one.clientHeight > 24 || one.scrollWidth > one.clientWidth,
        ),
        rows: rows.length,
      };
    });
    shoot(`keys-${ w }x${ h }`);
    check(
      `at ${ w }×${ h } «?» says «hold it» beside both keys, all of it in sight, a row a line, its keys in one column`,
      list.rows === 2 && list.hidden <= 0 && list.isColumn && !list.isCut,
      list,
    );
    await tap('Escape');
  }
};

try {
  const ids = { box: id('where you are now'), inLevel: id('number one') };
  await { covers, long, round }[ part ](ids);
} catch (error) {
  check('it ran to its end', false, error.stack);
} finally {
  await close();
}
tally(`canvas-round ${ part }`);
