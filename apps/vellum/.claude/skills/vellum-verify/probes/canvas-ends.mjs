/**
 * The ends of an arrow in his hand: `node canvas-ends.mjs <port> places|others|drawn|keys|kinds [folder for pictures]`. `places`: each kind of
 * part, ten places round it, and what a move, a size and a reload make of them. `others`: to another part, ⇧, over the desk, back,
 * free, and a part deleted under his hand. `drawn`: a new arrow has a place only near an outline or with ⇧. `keys`: all of
 * it with no mouse, and what a screen reader hears. `kinds`: the line tool, and the panel with the
 * four kinds, by mouse and by keys, beside the arrow at every zoom. In its own temp folder.
 * Exit 1 on a miss.
 */
import { middle, openHandRoom } from './hand-room.mjs';

const port = Number(process.argv[ 2 ]);
const [ , , , part, shots ] = process.argv;
if (!port || ![ 'drawn', 'keys', 'kinds', 'others', 'places' ].includes(part)) {
  console.error('canvas-ends: <port> places|others|drawn|keys|kinds');
  process.exit(2);
}
const room = await openHandRoom(port, `ends-${ part }`);
const { ab, call, check, edit, filed, hand, hisEdits, id, open, settled } =
  room;
const [ COMMAND, SHIFT ] = [ 4, 8 ];
const [ you, ok, note, shop, list, cart, store ] = [
  'where you are now',
  'it goes well',
  'some words to be selected',
  'the shop',
  'the list',
  'the cart',
  'the store',
].map(id);
const board = Object.keys(room.made).find((one) => one.startsWith('d'));
const arrow = Object.keys(room.made).find(
  (one) => room.made[ one ].from === you && room.made[ one ].to === list,
);
const shoot = (name) => shots && ab('screenshot', `${ shots }/ends-${ name }.png`);
const seen = () =>
  hand.js((which) => {
    const middleOf = (node) => {
      const { height, width, x, y } = node.getBoundingClientRect();

      return [ x + width / 2, y + height / 2 ];
    };
    const path = document
      .querySelector(`.react-flow__edge[data-id="${ which }"]`)
      ?.querySelector('path.arrow');
    const matrix = path?.getScreenCTM();

    return {
      ends: path
        ? [ 0, path.getTotalLength() ].map((far) => {
            const { x, y } = path.getPointAtLength(far).matrixTransform(matrix);

            return [ x, y ];
          })
        : [],
      grips: Object.fromEntries(
        [ ...document.querySelectorAll('[data-end]') ].map((one) => [
          one.dataset.end,
          { at: middleOf(one), wide: one.getBoundingClientRect().width },
        ]),
      ),
      points: [ ...document.querySelectorAll('[data-end-point]') ].map((one) => ({
        at:    middleOf(one),
        taken: one.dataset.endPoint === 'taken',
      })),
      heard: document.querySelector('.drawing > [aria-live]').innerText,
      isOn:  document.querySelector('[data-end][data-on]')?.dataset.end,
      rings: [ ...document.querySelectorAll('[data-arrow-end]') ].map(
        (one) => one.dataset.arrowEnd,
      ),
      says: [ ...document.querySelectorAll('.drawing > output') ]
        .map((one) => one.innerText)
        .join(),
    };
  }, arrow);
const step = async (modifiers = COMMAND) => {
  await hand.key('keyDown', 'z', modifiers);
  await hand.key('keyUp', 'z', modifiers);
  await settled();
};
const arrowNow = async () => (await filed())[ arrow ];
const far = ([ a, b ], [ x, y ]) => Math.hypot(a - x, b - y);
/** the point of a part's outline at that side and share, on the screen, as the file says it */
const onOutline = (kind, [ x, y, w, h ], place) => {
  const [ edge, share ] = place.split(' ');
  const along = Number(share) / 50 - 1;
  const [ dx, dy ] = {
    bottom: [ along, 1 ],
    left:   [ -1, along ],
    right:  [ 1, along ],
    top:    [ along, -1 ],
  }[ edge ];
  const by = kind === 'circle' ? 1 / Math.hypot(dx, dy) : 1;

  return [ x + (w / 2) * (1 + dx * by), y + (h / 2) * (1 + dy * by) ];
};
/** takes the end from its grip to there */
const take = async (end, to, more) => {
  const { grips } = await seen();
  await hand.down(grips[ end ].at);
  await hand.go(to);
  const mid = await seen();
  if (more) await more();
  await hand.up();
  await hand.frame();

  return { ...mid, after: await settled() };
};

const places = async () => {
  await open(`/${ arrow }`);
  const { grips } = await seen();
  check(
    'a picked arrow shows a grip at each end, 24 px to press',
    [ 'from', 'to' ].every((end) => Math.round(grips[ end ]?.wide ?? 0) === 24),
    grips,
  );

  for (const [ kind, one ] of [
    [ 'box', cart ],
    [ 'circle', ok ],
    [ 'text', note ],
    [ 'section', shop ],
    [ 'closed level', store ],
    [ 'board', board ],
  ]) {
    const misses = [];

    for (const place of [
      'top 25',
      'top 50',
      'top 75',
      'right 30',
      'right 70',
      'bottom 75',
      'bottom 40',
      'bottom 20',
      'left 70',
      'left 30',
    ]) {
      const { parts } = await settled();
      const to = onOutline(kind, parts[ one ], place);
      const mid = await take('to', to);
      const is = await arrowNow();
      const now = await seen();
      const point = mid.points.find(({ taken }) => taken);
      const [ edge, share ] = (is.toAt ?? 'none 0').split(' ');
      const wanted = place.split(' ');
      const said =
        is.toAt && onOutline(kind, (await settled()).parts[ one ], is.toAt);
      // a small part on the screen has less than a px for each percent
      if (
        is.to !== one ||
        edge !== wanted[ 0 ] ||
        Math.abs(Number(share) - Number(wanted[ 1 ])) > 3 ||
        !point ||
        far(point.at, to) > 2 ||
        far(now.ends.at(-1) ?? [ 0, 0 ], said) > 1.5
      )
        misses.push({ ends: now.ends, is, place, point, said, to });
    }
    check(
      `ten places round a ${ kind }: the file holds the side and share he saw, a dot stood there, the line ends on it`,
      misses.length === 0,
      misses.slice(0, 2),
    );
    shoot(kind.replace(' ', '-'));
  }

  // his place stays through a move, a size and a reload
  const { parts } = await settled();
  await take('to', onOutline('box', parts[ cart ], 'bottom 25'));
  const { toAt } = await arrowNow();
  const holds = async (what) => {
    const { parts: all } = await settled();
    const { ends } = await seen();
    const at = onOutline('box', all[ cart ], toAt);
    check(
      `and it stands there after ${ what }`,
      (await arrowNow()).toAt === toAt && far(ends.at(-1), at) < 1.5,
      { at, ends, toAt },
    );
  };
  await edit({ at: [ 10, 400 ], does: 'move', in: null, part: cart });
  await holds('a move');

  for (const side of [ 'se', 'nw', 'e', 'w', 'n', 's', 'ne', 'sw' ])
    await edit({
      does: 'resize',
      part: cart,
      side,
      size: [ 260 + 10 * side.length, 120 ],
    });
  await holds('a size by all eight');
  await edit({ does: 'tidy' });
  await holds('a tidy');
  await open(`/${ arrow }`);
  await holds('a reload');
};

const others = async () => {
  const start = (await open(`/${ arrow }`)).parts;
  const was = await arrowNow();
  const edits = hisEdits();
  const back = async (what, to, words) => {
    const { after, rings } = await take('to', to);
    const { says } = await seen();
    check(
      `an end let go ${ what } goes back, sends nothing and says why`,
      JSON.stringify(await arrowNow()) === JSON.stringify(was) &&
        hisEdits() === edits &&
        rings.length === 0 &&
        says.includes(words) &&
        after.path === `/${ arrow }`,
      { after: after.path, rings, says },
    );
  };
  await back('over the desk', [ 720, 850 ], 'no part where you let go');
  await back(
    'on its other part',
    middle(start[ you ]),
    'from one part to another',
  );

  const moved = await take('to', middle(start[ ok ]));
  const free = await arrowNow();
  check(
    'inside another part it goes there with no place, the part ringed, words and kind as they were, one edit',
    JSON.stringify(free) === JSON.stringify({ ...was, to: ok }) &&
      moved.rings.join() === ok &&
      hisEdits() === edits + 1,
    { free, was },
  );
  await step();
  check(
    'one ⌘Z puts it back',
    JSON.stringify(await arrowNow()) === JSON.stringify(was),
    await arrowNow(),
  );

  // ⇧: the five, and free again once it is up, with the mouse still
  const [ x, y, w, h ] = start[ ok ];
  const { grips } = await seen();
  await hand.down(grips.to.at);
  await hand.go([ x + w / 2 + 3, y + h / 2 + 4 ]);
  const none = await seen();
  await hand.key('keyDown', 'Shift', SHIFT);
  await hand.frame();
  const five = await seen();
  shoot('five');
  await hand.key('keyUp', 'Shift');
  await hand.frame();
  const again = await seen();
  await hand.key('keyDown', 'Shift', SHIFT);
  await hand.frame();
  await hand.mouse('mouseReleased', [ x + w / 2 + 3, y + h / 2 + 4 ], {
    modifiers: SHIFT,
  });
  await hand.key('keyUp', 'Shift');
  await settled();
  check(
    '⇧ shows five points and takes the nearest; up again it goes freely; let go with it the end aims at the middle',
    none.points.length === 0 &&
      five.points.length === 5 &&
      far(five.points.find(({ taken }) => taken).at, [ x + w / 2, y + h / 2 ]) <
        1.5 &&
      again.points.length === 0 &&
      (await arrowNow()).toAt === 'centre',
    { again, five, is: await arrowNow(), none },
  );

  // inside its part the end is free again
  await take('to', [ x + w / 2 + 5, y + h / 2 - 4 ]);
  const { says } = await seen();
  check(
    'let go inside its part with no ⇧ the end is free, and it says so; one ⌘Z gives the place back',
    (await arrowNow()).toAt === undefined &&
      says.includes('vellum picks the place'),
    { is: await arrowNow(), says },
  );
  await step();
  check(
    'one ⌘Z gives it back',
    (await arrowNow()).toAt === 'centre',
    await arrowNow(),
  );

  // a part deleted under his hand, and a hand that gives up
  const count = hisEdits();
  const kept = JSON.stringify(await arrowNow());
  const lost = await take('to', middle(start[ note ]), async () => {
    await edit({ does: 'delete', part: note, saw: undefined });
    await room.rest(400);
  });
  check(
    'a part deleted under his hand takes no end: it goes back',
    JSON.stringify(await arrowNow()) === kept && hisEdits() === count,
    { is: await arrowNow(), lost: lost.rings },
  );
  const now = await seen();
  await hand.down(now.grips.to.at);
  await hand.go(middle(start[ cart ]));
  await hand.key('keyDown', 'Escape');
  await hand.key('keyUp', 'Escape');
  await hand.up();
  await settled();
  check(
    'Esc in the drag puts it back',
    JSON.stringify(await arrowNow()) === kept && hisEdits() === count,
    await arrowNow(),
  );
  // half of a grip lies on its part
  const grip = (await seen()).grips.from.at;
  const from = grip.map(
    (one, axis) => one + 7 * Math.sign(middle(start[ you ])[ axis ] - one),
  );
  await hand.down(from);
  await hand.go(middle(start[ cart ]));
  await hand.go([ from[ 0 ] + 1, from[ 1 ] ]);
  await hand.up();
  await settled();
  check(
    'dragged away and back to where he took it, the arrow is still the one picked',
    (await settled()).path === `/${ arrow }`,
    (await settled()).path,
  );
};

const drawn = async () => {
  const start = (await open()).parts;
  const make = async (from, to, modifiers = 0) => {
    const was = Object.keys(await filed());
    await hand.key('keyDown', 'a');
    await hand.key('keyUp', 'a');
    await hand.frame();
    await hand.mouse('mouseMoved', from, {
      button:  'none',
      buttons: 0,
      modifiers,
    });
    await hand.mouse('mousePressed', from, { modifiers });

    for (let one = 1; one <= 5; one += 1) {
      await hand.mouse(
        'mouseMoved',
        from.map((value, axis) => value + ((to[ axis ] - value) * one) / 5),
        { modifiers },
      );
      await hand.frame();
    }
    await hand.mouse('mouseReleased', to, { modifiers });
    await hand.frame();
    await hand.key('keyDown', 'Escape');
    await hand.key('keyUp', 'Escape');
    await settled();
    const is = await filed();
    const made = Object.keys(is).find((one) => !was.includes(one));

    return { ...is[ made ], made };
  };
  const inside = ([ x, y, w, h ], by) => [
    x + w / 2 + (by % 5) * 5 - 10,
    y + h / 2 + (by % 3) * 4 - 4,
  ];
  const placed = [];

  for (let one = 0; one < 20; one += 1) {
    const [ from, to ] = [
      [ you, ok ],
      [ ok, cart ],
      [ cart, you ],
      [ list, ok ],
    ][ one % 4 ];
    const is = await make(inside(start[ from ], one), inside(start[ to ], one + 2));
    if (is.from !== from || is.to !== to || is.fromAt || is.toAt)
      placed.push(is);
    await edit({ does: 'delete', part: is.made });
    await settled();
  }
  check(
    'twenty arrows drawn from inside a part to inside a part have no places',
    placed.length === 0,
    placed.slice(0, 3),
  );
  const [ a, b ] = [ start[ you ], start[ ok ] ];
  const near = await make(
    [ a[ 0 ] + a[ 2 ] / 4, a[ 1 ] + 5 ],
    [ b[ 0 ] + b[ 2 ] / 2, b[ 1 ] + b[ 3 ] + 6 ],
  );
  check(
    'begun 5 px in and let go 6 px beside an outline it has both places',
    near.fromAt?.startsWith('top 2') && near.toAt?.startsWith('bottom 5'),
    near,
  );
  const sticky = await make(middle(start[ cart ]), middle(b), SHIFT);
  check(
    'with ⇧ both ends aim at the middles',
    sticky.fromAt === 'centre' && sticky.toAt === 'centre',
    sticky,
  );
  shoot('drawn');

  // a px of the screen is another one by the end of the drag
  for (let one = 0; one < 5; one += 1) {
    await hand.key('keyDown', '-');
    await hand.key('keyUp', '-');
    await hand.frame();
  }
  const rectNow = (one) =>
    hand.js((which) => {
      const { height, width, x, y } = document
        .querySelector(`.react-flow__node[data-id="${ which }"]`)
        .getBoundingClientRect();

      return [ x, y, width, height ];
    }, one);
  const small = (await settled()).parts;
  const was = Object.keys(await filed());
  await hand.key('keyDown', 'a');
  await hand.key('keyUp', 'a');
  await hand.frame();
  await hand.down(middle(small[ you ]));
  await hand.go(middle(small[ ok ]));

  for (let one = 0; one < 40; one += 1) {
    if ((await rectNow(ok))[ 3 ] > 160) break;
    await hand.wheel(0, -20, 2);
    await hand.frame();
  }
  const [ x, y, w, h ] = await rectNow(ok);
  await hand.go([ x + 40, y + h / 2 ]);
  await hand.up();
  await hand.frame();
  await hand.key('keyDown', 'Escape');
  await hand.key('keyUp', 'Escape');
  await settled();
  const is = await filed();
  const made = is[ Object.keys(is).find((one) => !was.includes(one)) ];
  check(
    'nearer by the end of the drag than at its start, 40 px inside a part is inside it',
    h > 160 && made?.to === ok && made.toAt === undefined,
    { from: small[ ok ], made, to: [ x, y, w, h ] },
  );
};

const keys = async () => {
  await open(`/${ arrow }`);
  const was = await arrowNow();
  const edits = hisEdits();
  const press = async (key, modifiers = 0, times = 1) => {
    for (let one = 0; one < times; one += 1)
      await hand.key('keyDown', key, modifiers, { autoRepeat: one > 0 });
    await hand.key('keyUp', key, modifiers);
    await hand.frame();

    return seen();
  };
  const [ ALT, BOTH ] = [ 1, 9 ];
  await open();
  await press('ArrowRight');

  // up to the top row, and to its first part
  for (const key of [ 'ArrowUp', 'ArrowUp', 'ArrowLeft', 'ArrowLeft' ])
    await press(key);
  await press('Tab');
  const fresh = (await settled()).path;
  check(
    'on a page just opened the arrow keys pick a part, and Tab goes onto its arrow',
    fresh.startsWith('/a'),
    fresh,
  );
  await open(`/${ list }`);
  await hand.js(() => document.querySelector('[data-drawing]').focus());
  const onArrow = await press('Tab');
  await settled();
  const arrowPath = (await settled()).path;
  await press('ArrowDown');
  const nextPath = (await settled()).path;
  await press('ArrowUp');
  check(
    'Tab goes from a picked part onto its arrow, an arrow key to the next arrow that way and back',
    arrowPath === `/${ arrow }` &&
      nextPath.startsWith('/a') &&
      nextPath !== arrowPath &&
      (await settled()).path === arrowPath,
    { arrowPath, heard: onArrow.heard, nextPath },
  );
  const start = await press('Tab');
  const end = await press('Tab');
  check(
    'Tab goes from the picked arrow to its start, then to its end, and each says its part and side',
    start.isOn === 'from' &&
      start.heard.startsWith(`start of ${ arrow }, on ${ you }`) &&
      end.isOn === 'to' &&
      end.heard.startsWith(`end of ${ arrow }, on ${ list }`) &&
      [ start, end ].every(({ heard }) => / side/u.test(heard)),
    { end, start },
  );
  shoot('key-on');
  // from its top over its centre
  await press('ArrowDown', BOTH);
  const under = await press('ArrowDown', BOTH);
  const sent = hisEdits();
  await press('Enter');
  await settled();
  const kept = await seen();
  check(
    '⌥⇧ and an arrow key shows the five and takes the one that way; nothing is sent until Enter, which stays on the end',
    under.points.length === 5 &&
      under.heard.includes('the middle of its bottom side. enter keeps it') &&
      sent === edits &&
      (await arrowNow()).toAt === 'bottom 50' &&
      hisEdits() === edits + 1 &&
      kept.isOn === 'to' &&
      kept.heard.endsWith('the middle of its bottom side'),
    { is: await arrowNow(), kept, under },
  );
  await press('ArrowRight', ALT, 5);
  await press('Enter');
  await settled();
  const along = await arrowNow();
  check(
    '⌥ and a held arrow key goes along the outline, as one edit',
    along.toAt?.startsWith('bottom ') &&
      Number(along.toAt.split(' ')[ 1 ]) > 55 &&
      hisEdits() === edits + 2,
    along,
  );
  const other = await press('ArrowUp');
  shoot('key-part');
  const back = await press('Escape');
  check(
    'an arrow key alone puts it on another part, ringed and told; Esc puts it back and sends nothing',
    other.rings.length === 1 &&
      other.rings[ 0 ] !== list &&
      other.heard.includes(`on ${ other.rings[ 0 ] }`) &&
      back.rings.length === 0 &&
      back.isOn === 'to' &&
      JSON.stringify(await arrowNow()) === JSON.stringify(along) &&
      hisEdits() === edits + 2,
    { back, other },
  );
  const free = await press('Backspace', ALT);
  await settled();
  check(
    '⌥⌫ frees it, and it says so',
    (await arrowNow()).toAt === undefined &&
      free.says.includes('vellum picks the place'),
    { free, is: await arrowNow() },
  );

  for (let one = 0; one < 3; one += 1) await step();
  check(
    'one ⌘Z takes back each',
    JSON.stringify(await arrowNow()) === JSON.stringify(was),
    await arrowNow(),
  );
  // Tab away keeps what he made of it, as a line keeps its words
  await press('Tab', 8);
  await press('ArrowRight', BOTH);
  const left = await press('Tab', 8);
  await settled();
  check(
    'led off an end by Tab it stays where his keys brought it, and the arrow is picked still',
    (await arrowNow()).fromAt === 'right 50' &&
      left.isOn === undefined &&
      left.heard.includes(`arrow from ${ you }`) &&
      (await settled()).path === `/${ arrow }`,
    { is: await arrowNow(), left },
  );
  await press('Tab');
  await press('Tab');
  const past = await press('Tab');
  const focus = await hand.js(
    () => document.activeElement?.matches('[data-drawing], body') === false,
  );
  check(
    'a third Tab goes on past the ends, to what comes next on the page',
    past.isOn === undefined && focus,
    { focus, past },
  );

  // gone from the page, or from the arrow, with an end that waits
  await open(`/${ arrow }`);
  // on a page just opened `tab` begins at its top, whatever is picked
  const goIn = () =>
    hand.js(() => document.querySelector('[data-drawing]').focus());
  const outside = await press('Tab');
  await goIn();
  await press('Tab');
  await press('ArrowDown', BOTH);
  await hand.js(() => location.reload());
  await room.rest(300);
  await open();
  const reloaded = await arrowNow();
  const pressOn = async (at) => {
    await hand.down(at);
    await hand.up();
    await settled();
  };
  const onLine = () =>
    hand.js((which) => {
      const path = document.querySelector(
        `.react-flow__edge[data-id="${ which }"] path.arrow`,
      );
      const { x, y } = path
        .getPointAtLength(path.getTotalLength() * 0.3)
        .matrixTransform(path.getScreenCTM());

      return [ x, y ];
    }, arrow);
  await pressOn(await onLine());
  await press('Tab');
  await press('ArrowLeft', BOTH);
  await hand.js(() => history.back());
  await room.rest(400);
  const wentBack = await arrowNow();
  check(
    'an end that waits is kept when he loads the page anew, and when he goes back in the browser',
    outside.isOn === undefined &&
      reloaded.fromAt === 'bottom 50' &&
      wentBack.fromAt === 'left 50',
    { outside, reloaded, wentBack },
  );

  await open(`/${ cart }`);
  await hand.js((path) => {
    history.pushState(history.state, '', path);
    dispatchEvent(new PopStateEvent('popstate'));
  }, `/canvas/map/${ arrow }`);
  await settled();
  await goIn();
  await press('Tab');
  await press('ArrowDown', BOTH);
  await hand.js(() => history.back());
  await settled();
  const led = [ (await arrowNow()).fromAt, (await settled()).path ];
  check(
    'and when a step back leads him to another part of the same drawing, where he stays',
    led.join() === `bottom 50,/${ cart }`,
    led,
  );

  // on a closed level its end is the part in there; the picked arrow opened it
  const inside = { to: id('number one'), toAt: 'left 30' };
  await open(`/${ arrow }`);
  await call('/map/edit', {
    by:   'dima',
    does: 'change',
    id:   'inside',
    part: arrow,
    set:  inside,
  });
  await settled();
  await press('x', 8);
  await settled();
  await pressOn(await onLine());
  const count = hisEdits();
  await press('Tab');
  const onLevel = await press('Tab');
  const freed = await press('Backspace', ALT);
  await press('ArrowRight', ALT);
  const told = await press('Enter');
  await settled();
  const still = await arrowNow();
  check(
    'an end in a closed level stays on its part there, with its place, and a line says so',
    onLevel.heard.includes(`on ${ store }`) &&
      still.to === inside.to &&
      still.toAt === inside.toAt &&
      hisEdits() === count &&
      [ freed, told ].every(({ says }) =>
        says.includes(`it ends in there, on ${ inside.to }`),
      ),
    { freed, onLevel, still, told },
  );
};

const kinds = async () => {
  await open(`/${ arrow }`);
  const edits = hisEdits();
  const press = async (key, modifiers = 0) => {
    // with no sign of its own Enter presses no button
    await hand.key(
      'keyDown',
      key,
      modifiers,
      key === 'Enter' ? { text: '\r' } : {},
    );
    await hand.key('keyUp', key, modifiers);
    await hand.frame();
  };
  const panel = () =>
    hand.js((which) => {
      const box = document.querySelector('[data-panel]');
      if (!box) return undefined;
      const rect = (node) => {
        const { height, width, x, y } = node.getBoundingClientRect();

        return { h: height, w: width, x, y };
      };
      const isOver = (one, other) =>
        one.x < other.x + other.w &&
        one.x + one.w > other.x &&
        one.y < other.y + other.h &&
        one.y + one.h > other.y;
      const all = [ ...box.querySelectorAll('button') ];
      const own = rect(box);
      const path = document.querySelector(
        `.react-flow__edge[data-id="${ which }"] path.arrow`,
      );
      const matrix = path.getScreenCTM();
      const line = Array.from({ length: 101 }, (_, one) => {
        const { x, y } = path
          .getPointAtLength((path.getTotalLength() * one) / 100)
          .matrixTransform(matrix);

        return { h: 0, w: 0, x, y };
      });

      return {
        buttons: Object.fromEntries(
          all.map((one) => {
            const { h, w, x, y } = rect(one);

            return [ one.ariaLabel, [ x + w / 2, y + h / 2 ]];
          }),
        ),
        focus: document.activeElement?.ariaLabel,
        isOn:  all
          .filter((one) => one.ariaPressed === 'true')
          .map((one) => one.ariaLabel)
          .join(),
        isOver: [
          ...line,
          ...[
            ...document.querySelectorAll(
              `[data-bubble], [data-end], .react-flow__renderer [data-words][data-id="${ which }"]`,
            ),
          ].map(rect),
        ].filter((one) => isOver(own, one)).length,
        isWhole:
          own.x >= 0 &&
          own.y >= 0 &&
          own.x + own.w <= innerWidth &&
          own.y + own.h <= innerHeight,
        own,
      };
    }, arrow);
  const start = await panel();
  shoot('panel');
  check(
    'a picked arrow has its four kinds beside it, the one it is marked, and nothing of it is covered',
    start?.isOn === 'one way,none' &&
      Object.keys(start.buttons).join() ===
        'one way,both ways,a line,dashed,none,blue,green,yellow,red' &&
      start.isOver === 0 &&
      start.isWhole,
    start,
  );
  const wanted = [
    [ 'both ways', 'two-way' ],
    [ 'a line', 'plain' ],
    [ 'dashed', 'dashed' ],
    [ 'one way', undefined ],
  ];
  const byMouse = [];

  for (const [ says, line ] of wanted) {
    await hand.down((await panel()).buttons[ says ]);
    await hand.up();
    await settled();
    const [ now, is ] = [ await panel(), await arrowNow() ];
    if (is.line !== line || now.isOn !== `${ says },none`)
      byMouse.push({ is, now, says });
  }
  const pathNow = (await settled()).path;
  check(
    'each by a press of the mouse is in the file and marked, and the arrow stays picked',
    byMouse.length === 0 && hisEdits() === edits + 4 && pathNow === `/${ arrow }`,
    byMouse.slice(0, 1),
  );
  const back = [];

  for (const line of [ 'dashed', 'plain', 'two-way', undefined ]) {
    await step();
    if ((await arrowNow()).line !== line) back.push(line);
  }
  check('one ⌘Z takes back each', back.length === 0, back);
  const single = hisEdits();
  await hand.down((await panel()).buttons.dashed);
  await hand.up();
  await hand.down((await panel()).buttons.dashed, 2);
  await hand.up(2);
  await settled();
  const twice = await panel();
  const typed = await hand.js(
    () => document.querySelector('textarea') !== null,
  );
  check(
    'a double press on a kind is one edit: the panel and the grips stay, and no line opens',
    twice?.isOn === 'dashed,none' && !typed && hisEdits() === single + 1,
    { edits: hisEdits() - single, twice, typed },
  );
  await step();
  await press('.');
  const inside = await panel();
  await press('ArrowRight');
  await press('ArrowRight');
  const walked = await panel();
  const sent = hisEdits();
  await press('Enter');
  await settled();
  const byKeys = await arrowNow();
  await press('Escape');
  const out = await hand.js(() =>
    document.activeElement?.matches('[data-drawing]'),
  );
  check(
    'by keys: . goes into it, arrows walk, Enter picks, Esc is back on the arrow',
    inside.focus === 'one way' &&
      walked.focus === 'a line' &&
      sent === hisEdits() - 1 &&
      byKeys.line === 'plain' &&
      out === true &&
      (await settled()).path === `/${ arrow }`,
    { byKeys, inside: inside.focus, out, walked: walked.focus },
  );
  await step();
  await press('.');
  await press('r');
  const taken = await hand.js(() => [
    document.querySelector('[data-panel]') === null,
    document.activeElement?.matches('[data-drawing]'),
  ]);
  check(
    'a tool taken by its letter from in there takes the panel away, and the keys are the drawing’s',
    taken.join() === 'true,true',
    taken,
  );
  await press('Escape');
  const misses = [];

  for (const [ w, h ] of [
    [ 1440, 900 ],
    [ 390, 844 ],
  ]) {
    ab('set', 'viewport', String(w), String(h));
    await open(`/${ arrow }`);

    for (const [ key, times ] of [
      [ 'f', 1 ],
      [ '-', 6 ],
      [ '+', 14 ],
    ]) {
      for (let one = 0; one < times; one += 1) await press(key);
      await settled();
      const now = await panel();
      shoot(
        `panel-${ w }-${ key === '-' ? 'far' : key === '+' ? 'near' : 'whole' }`,
      );
      // near in, all of it may be out of the window
      if (now && (now.isOver > 0 || !now.isWhole)) misses.push({ key, now, w });
    }
  }
  check(
    'near in and far out, in a wide window and a narrow one, it covers nothing of the arrow and stands whole in the window',
    misses.length === 0,
    misses.slice(0, 2),
  );
  ab('set', 'viewport', '1440', '900');
  const { parts } = await open();
  const before = Object.keys(await filed());
  await press('l');
  await hand.drag(middle(parts[ cart ]), middle(parts[ note ]));
  await hand.frame();
  await press('Escape');
  await settled();
  const all = await filed();
  const made = Object.keys(all).find((one) => !before.includes(one));
  check(
    'l draws a line from part to part, with no head and no places',
    JSON.stringify(all[ made ]) ===
      JSON.stringify({ from: cart, line: 'plain', to: note }),
    all[ made ],
  );
  await step();
  await open(`/${ cart }`);
  await press('l');

  for (let one = 0; one < 2; one += 1) await press('ArrowUp');
  await press('Enter');
  await press('Escape');
  await settled();
  const last = await filed();
  const byKey = Object.keys(last).find((one) => !before.includes(one));
  check(
    'and by keys alone, from the picked part to the one he walks to',
    last[ byKey ]?.line === 'plain' && last[ byKey ].from === cart,
    last[ byKey ],
  );
};

try {
  await { drawn, keys, kinds, others, places }[ part ]();
  check(
    'nothing an agent asked for was refused',
    room.told.length === 0,
    room.told,
  );
} finally {
  await room.close();
}
room.tally(`canvas-ends ${ part }`);
