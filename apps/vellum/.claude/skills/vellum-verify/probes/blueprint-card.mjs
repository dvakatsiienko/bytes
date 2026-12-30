/**
 * The words about a picked part stand beside it: `node blueprint-card.mjs <port>`. Five boxes, one in each corner and one in the
 * middle, each with a comment: over none of the part and no mark, along with it in a pan and a zoom at every frame, one move at
 * most and only once the view rests, today's corner with no room, a drag, the panel beside it, 390 px and the list open, and a link to a part with no room beside it. In its
 * own temp folder. Exit 1 on a miss.
 */
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { openHandRoom } from './hand-room.mjs';

const {
  ab,
  call,
  check,
  close,
  edit,
  filed,
  hand,
  open,
  port,
  rest,
  settled,
  tally,
  tap,
} = await openHandRoom({ draw: null });
const PLACES = {
  middle:        [ 1200, 700 ],
  'lower left':  [ 0, 1400 ],
  'lower right': [ 2400, 1400 ],
  'upper left':  [ 0, 0 ],
  'upper right': [ 2400, 0 ],
};
/** the card, the picked part and what may not lie under the card, as they stand in the window */
const seen = () =>
  hand.js(() => {
    const rect = (node) => {
      const { bottom, left, right, top } = node.getBoundingClientRect();

      return { bottom, left, right, top };
    };
    const card = document.querySelector('[data-about]');
    const id = location.pathname.split('/').at(-1);
    const own = document.querySelector(`.react-flow__node[data-id="${ id }"]`);
    if (!card || !own) return { id };
    const at = rect(card);
    const isOver = (one) =>
      one.left < at.right &&
      one.right > at.left &&
      one.top < at.bottom &&
      one.bottom > at.top;

    return {
      card:    at,
      id,
      isShown: getComputedStyle(card).visibility === 'visible',
      isWhole:
        at.left >= 0 &&
        at.top >= 0 &&
        at.right <= innerWidth &&
        at.bottom <= innerHeight,
      marks: document.querySelectorAll('[data-bubble]').length,
      over:  [
        own,
        ...document.querySelectorAll(
          '[data-bubble], [data-handle], [data-panel]',
        ),
      ]
        .filter((one) => isOver(rect(one)))
        .map((one) => one.outerHTML.slice(0, 80)),
      own:   rect(own),
      place: card.dataset.about,
    };
  });
/** each frame from here on: where the card stands to its part, and the view */
const film = () =>
  hand.js(() => {
    globalThis.frames = [];
    const id = location.pathname.split('/').at(-1);
    const shoot = () => {
      const card = document.querySelector('[data-about]');
      const own = document.querySelector(`.react-flow__node[data-id="${ id }"]`);
      if (card && own) {
        const [ at, to ] = [ card, own ].map((one) => one.getBoundingClientRect());
        const sides = {
          above: to.top - at.bottom,
          below: at.top - to.bottom,
          left:  to.left - at.right,
          right: at.left - to.right,
        };
        const [ side, gap ] = Object.entries(sides).toSorted(
          (one, other) => other[ 1 ] - one[ 1 ],
        )[ 0 ];
        const isAcross = side === 'left' || side === 'right';
        globalThis.frames.push({
          along: isAcross
            ? (at.top + at.bottom - to.top - to.bottom) / 2
            : (at.left + at.right - to.left - to.right) / 2,
          gap,
          place: card.dataset.about,
          side,
          view:  document.querySelector('.react-flow__viewport').style.transform,
        });
      }
      globalThis.filming = requestAnimationFrame(shoot);
    };
    shoot();
  });
/** where the card left its place at the part, and whether the view had come to rest by then */
const cut = () =>
  hand.js(() => {
    cancelAnimationFrame(globalThis.filming);
    const { frames } = globalThis;
    const last = frames.findLastIndex(
      ({ view }, index) => view !== frames[ index - 1 ]?.view,
    );
    const jumps = frames.flatMap((one, index) => {
      const was = frames[ index - 1 ];
      const isSame =
        !was ||
        (one.place === 'corner' && was.place === 'corner') ||
        (one.side === was.side &&
          Math.abs(one.gap - was.gap) < 2.5 &&
          Math.abs(one.along - was.along) < 2.5);

      return isSame ? [] : [{ index, now: one, was }];
    });

    return {
      frames:   frames.length,
      isAtRest: jumps.every(({ index }) => index >= last),
      jumps,
      last,
      views:    new Set(frames.map(({ view }) => view)).size,
    };
  });
const isBeside = (one) =>
  one.place === 'beside' && one.isShown && one.isWhole && one.over.length === 0;
/** the view rests a moment after the last wheel, and the card is chosen then */
const calm = async () => {
  await settled();
  await rest(300);
  await settled();
};

try {
  for (const [ text, at ] of Object.entries(PLACES))
    await edit({
      does: 'add',
      kind: 'box',
      part: { at, size: [ 240, 100 ], text },
    });
  const made = await filed();
  const idOf = Object.fromEntries(
    Object.entries(made).map(([ id, { text }]) => [ text, id ]),
  );

  for (const [ text, id ] of Object.entries(idOf))
    await edit({
      does: 'change',
      part: id,
      set:  {
        description:
          `what stands in the ${ text }, and why it stands there. `.repeat(4),
      },
    });
  await call('/map/comments', {
    by:     'dima',
    writes: Object.values(idOf).map((part, index) => ({
      id:   `card-kit-${ index }`,
      kind: 'open',
      spot: { part },
      text: `on ${ part }`,
    })),
  });

  const stands = {};

  for (const [ text, id ] of Object.entries(idOf)) {
    await open();
    const { parts } = await settled();
    const [ x, y, w, h ] = parts[ id ];
    await hand.down([ x + w / 2, y + h / 2 ]);
    await hand.up();
    await calm();
    stands[ text ] = await seen();
  }
  check(
    'a part in each corner and in the middle: its words stand beside it, whole, over none of it, no handle and no mark',
    Object.keys(stands).length === 5 &&
      Object.values(stands).every((one) => isBeside(one) && one.marks === 5),
    stands,
  );
  ab('screenshot', join(tmpdir(), `vellum-card-${ port }.png`));

  await open(`/${ idOf.middle }`);
  await calm();
  await hand.go([ 200, 700 ], 1);
  await film();

  for (let step = 0; step < 12; step += 1)
    await hand.wheel(step % 2 ? 6 : -9, 8);

  for (let step = 0; step < 8; step += 1)
    await hand.wheel(0, step < 4 ? 12 : -12, 2);
  await calm();
  const along = await cut();
  check(
    'it goes along with its part in a pan and a zoom, at every frame',
    along.views > 8 && along.jumps.length === 0 && isBeside(await seen()),
    along,
    await seen(),
  );

  // the part goes to one edge of the window and on to the other: the side the card stands on ends on the way
  const turns = [];

  for (const by of [ 60, -60 ]) {
    await open(`/${ idOf.middle }`);
    await calm();
    await hand.go([ 200, 700 ], 1);
    await film();

    for (let step = 0; step < 11; step += 1) await hand.wheel(-by, 0);
    await calm();
    turns.push({ ...(await cut()), at: await seen(), by });
  }
  check(
    'where its room ends on the way it moves once, when the view rests, and never back',
    turns.every(
      ({ at, isAtRest, jumps }) =>
        jumps.length <= 1 &&
        isAtRest &&
        (isBeside(at) || at.place === 'corner'),
    ) && turns.some(({ jumps }) => jumps.length === 1),
    turns,
  );

  await open(`/${ idOf.middle }`);
  await calm();
  const { own } = await seen();
  await hand.go([ (own.left + own.right) / 2, (own.top + own.bottom) / 2 ], 1);
  await film();
  let wide = 0;

  for (let step = 0; step < 40 && wide < 1100; step += 1) {
    await hand.wheel(0, -30, 2);
    const now = await seen();
    wide = now.own.right - now.own.left;
  }
  await calm();
  const filled = await cut();
  const none = await seen();
  check(
    'with no room beside the part it stands in the corner at the right, moved there once',
    none.place === 'corner' &&
      none.isWhole &&
      Math.abs(none.card.right - 1428) < 1.5 &&
      Math.abs(none.card.top - 72) < 1.5 &&
      filled.jumps.length === 1 &&
      filled.isAtRest,
    none,
    filled,
  );

  for (let step = 0; step < 40 && wide > 300; step += 1) {
    await hand.wheel(0, 30, 2);
    const now = await seen();
    wide = now.own.right - now.own.left;
  }
  await calm();
  check(
    'and beside it again once there is room',
    isBeside(await seen()),
    await seen(),
  );
  // a pinch and a wheel over the words are the drawing's: chrome's own zoom would take the whole page
  const { card: words, own: small } = await seen();
  await hand.go(
    [ (words.left + words.right) / 2, (words.top + words.bottom) / 2 ],
    1,
  );
  const sized = await hand.js(() => [ visualViewport.scale, innerWidth ]);
  await hand.wheel(0, -20, 2);
  await calm();
  const pinched = await seen();
  await hand.wheel(40, 0);
  await calm();
  const panned = await seen();
  check(
    'a pinch over the words zooms the drawing, a wheel there moves it, and the page keeps its size',
    pinched.own.right - pinched.own.left > small.right - small.left + 1 &&
      Math.abs(panned.own.left - pinched.own.left + 40) < 2 &&
      JSON.stringify(sized) ===
        JSON.stringify(await hand.js(() => [ visualViewport.scale, innerWidth ])),
    { panned, pinched, small },
  );

  // words longer than the card: a wheel up and down is theirs, sideways it is the drawing's, and a pan that began beside them goes on
  await edit({
    does: 'change',
    part: idOf.middle,
    set:  { description: 'a long line about it. '.repeat(80) },
  });
  await open(`/${ idOf.middle }`);
  await calm();
  const text = async () => ({
    ...(await seen()),
    down: await hand.js(() =>
      Math.max(
        ...[ ...document.querySelectorAll('[data-about] *') ].map(
          (one) => one.scrollTop,
        ),
      ),
    ),
  });
  const long = await text();
  const onWords = [
    (long.card.left + long.card.right) / 2,
    (long.card.top + long.card.bottom) / 2,
  ];
  await hand.go(onWords, 1);
  await hand.wheel(0, 60);
  await calm();
  const read = await text();
  await rest(150);
  await hand.wheel(30, 0);
  await calm();
  const across = await text();
  check(
    'over long words the wheel scrolls them, and sideways it moves the drawing',
    read.down > 40 &&
      Math.abs(read.own.left - long.own.left) < 1 &&
      Math.abs(read.own.top - long.own.top) < 1 &&
      across.down === read.down &&
      Math.abs(across.own.left - read.own.left + 30) < 2,
    { across, long, read },
  );
  await open(`/${ idOf.middle }`);
  await calm();
  const start = await text();
  // the mouse rests over the card, and the pan brings that under it
  const beyond = [
    (start.card.left + start.card.right) / 2,
    start.card.top - 60,
  ];
  await hand.go(beyond, 1);
  await hand.js(() => {
    globalThis.gaps = [];
    addEventListener(
      'wheel',
      ({ isTrusted, timeStamp }) =>
        isTrusted && globalThis.gaps.push(timeStamp),
      true,
    );
  });

  for (let step = 0; step < 30; step += 1) await hand.wheel(0, 8);
  await rest(60);
  const gone = await text();
  const widest = await hand.js(() =>
    Math.max(
      ...globalThis.gaps.slice(1).map((one, at) => one - globalThis.gaps[ at ]),
    ),
  );
  check(
    'a pan goes on when it brings the long words under the still mouse',
    gone.down === 0 && Math.abs(start.own.top - gone.own.top - 240) < 3,
    { gone, start, widest },
  );
  await edit({
    does: 'change',
    part: idOf.middle,
    set:  { description: 'what stands in the middle' },
  });
  await open(`/${ idOf.middle }`);
  await calm();

  // the colours come second, and find their own room
  await tap('.');
  await calm();
  const both = await seen();
  const panel = await hand.js(() => !!document.querySelector('[data-panel]'));
  check('the colours stand off the words', panel && isBeside(both), both);
  await tap('Escape');

  await open(`/${ idOf.middle }`);
  await calm();
  const held = (await seen()).own;
  const grip = [ held.left + 20, held.bottom - 5 ];
  await hand.down(grip);
  await hand.go([ grip[ 0 ] + 300, grip[ 1 ] - 120 ]);
  const inHand = await seen();
  await hand.up();
  await calm();
  const dropped = await seen();
  check(
    'while he carries the part its words are away, and stand beside it where he lets go',
    inHand.isShown !== true &&
      isBeside(dropped) &&
      Math.abs(dropped.own.left - held.left - 300) < 3,
    inHand,
    dropped,
  );

  await tap('p');
  await calm();
  const listed = await hand.js(() => ({
    about: document.querySelector('[data-about]') !== null,
    words: document
      .querySelector('[aria-label="about the picked part"]')
      ?.closest('aside')
      ?.getBoundingClientRect().right,
  }));
  check(
    'with the comments open the words stand over them, as before',
    !listed.about && listed.words > 1400,
    listed,
  );
  await tap('p');
  ab('set', 'viewport', '390', '844');
  await open(`/${ idOf.middle }`);
  await calm();
  const phone = await seen();
  check(
    'at 390 px they stand below, as wide as the window',
    phone.place === 'corner' &&
      phone.isWhole &&
      phone.over.length === 0 &&
      Math.abs(phone.card.left - 12) < 1.5 &&
      Math.abs(phone.card.right - 378) < 1.5,
    phone,
  );

  // the page tells the view to make room before the library that moves it is there
  ab('set', 'viewport', '1440', '900');
  const large = [ 'first large', 'second large' ];

  for (const [ index, text ] of large.entries())
    await edit({
      does: 'add',
      kind: 'box',
      part: { at: [ 6000 + index * 3000, 0 ], size: [ 980, 640 ], text },
    });
  const all = Object.entries(await filed());
  const [ one, two ] = large.map(
    (text) => all.find(([ , part ]) => part.text === text)[ 0 ],
  );

  for (const part of [ one, two ])
    await edit({
      does: 'change',
      part,
      set:  { description: 'it fills the window whole. '.repeat(8) },
    });
  await open(`/${ one }`);
  await calm();
  const before = await seen();
  await tap('ArrowRight');
  await calm();
  const after = await seen();
  check(
    'a link to one that leaves no room beside it, and a key on to the next: the words of each stand clear of it',
    before.place === 'corner' &&
      after.id === two &&
      [ before, after ].every(
        ({ isWhole, over }) => isWhole && over.length === 0,
      ),
    before,
    after,
  );
} finally {
  await close();
}
tally('blueprint card');
