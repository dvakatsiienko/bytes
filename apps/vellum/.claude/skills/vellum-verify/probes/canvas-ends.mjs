/**
 * The ends of an arrow in his hand: `node canvas-ends.mjs <port> places|others|drawn|keys [folder for pictures]`. `places`: each kind of
 * part, ten places round it, and what a move, a size and a reload make of them. `others`: to another part, ⇧, over the desk, back,
 * free, and a part deleted under his hand. `drawn`: a new arrow has a place only near an outline or with ⇧. `keys`: all of
 * it with no mouse, and what a screen reader hears. In its own temp folder.
 * Exit 1 on a miss.
 */
import { middle, openHandRoom } from './hand-room.mjs';

const port = Number(process.argv[ 2 ]);
const [ , , , part, shots ] = process.argv;
if (!port || ![ 'drawn', 'keys', 'others', 'places' ].includes(part)) {
  console.error('canvas-ends: <port> places|others|drawn|keys');
  process.exit(2);
}
const room = await openHandRoom(port, `ends-${ part }`);
const { ab, check, edit, filed, hand, hisEdits, id, open, settled } = room;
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
};

try {
  await { drawn, keys, others, places }[ part ]();
  check(
    'nothing an agent asked for was refused',
    room.told.length === 0,
    room.told,
  );
} finally {
  await room.close();
}
room.tally(`canvas-ends ${ part }`);
