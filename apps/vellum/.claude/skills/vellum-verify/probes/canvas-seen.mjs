/**
 * What he sees while his hand is on a part: `node canvas-seen.mjs <port>`. Its arrows in every frame, what is said in the room of a
 * section, the outline of a place where it will be larger, the words of the drop before, a handle over a neighbour, and a size that
 * lands as he saw it. In its own temp folder. Exit 1 on a miss.
 */
import { near, openHandRoom } from './hand-room.mjs';

const port = Number(process.argv[ 2 ]);
if (!port) {
  console.error('canvas-seen: <port>');
  process.exit(2);
}
const room = await openHandRoom(
  port,
  'seen',
  `box you: where you are now
circle ok: the user opens shop page and pays for
board page own/a.dc.html: the user opens shop page and pays
next
section shop: the shop
  box list: the list
  box cart: the cart
next
level store: the store
  box one: number one
  box two: number two
box under: right under it
box next: next to it
you -> ok
you -> list: a pick
cart -> one
under -> next`,
);
const { call, check, edit, filed, hand, id, look, open, rest, settled } = room;
const [ ALT, COMMAND ] = [ 1, 4 ];
const [ box, circle, page, shop, store, one, under, beside ] = [
  'where you are now',
  'the user opens shop page and pays for',
  'the user opens shop page and pays',
  'the shop',
  'the store',
  'number one',
  'right under it',
  'next to it',
].map(id);
const says = () =>
  hand.js(() => document.querySelector('.drawing > output')?.innerText ?? '');
/** counts the arrows of every frame from now on */
const watch = () =>
  hand.js(() => {
    const seen = { few: 0, frames: 0, least: Infinity };
    globalThis.arrowsSeen = seen;
    const all = document.querySelectorAll('path.arrow').length;
    const count = () => {
      if (globalThis.arrowsSeen !== seen) return;
      const now = [ ...document.querySelectorAll('path.arrow') ].filter((path) =>
        path.checkVisibility({
          opacityProperty:    true,
          visibilityProperty: true,
        }),
      ).length;
      seen.frames += 1;
      seen.least = Math.min(seen.least, now);
      if (now < all) seen.few += 1;
      requestAnimationFrame(count);
    };
    requestAnimationFrame(count);

    return all;
  });
const watched = () =>
  hand.js(() => {
    const { arrowsSeen } = globalThis;
    globalThis.arrowsSeen = undefined;

    return arrowsSeen;
  });
const handleAt = (side) =>
  hand.js((side) => {
    const { height, width, x, y } = document
      .querySelector(`[data-handle=${ side }]`)
      .getBoundingClientRect();

    return [ x + width / 2, y + height / 2 ];
  }, side);
const pull = async (side, [ x, y ]) => {
  const at = await handleAt(side);
  await hand.down(at);
  await hand.go([ at[ 0 ] + x, at[ 1 ] + y ]);
};
/** a finger on the mouse is quicker than the page draws */
const carry = async (from, by) => {
  await hand.down(from);

  for (let step = 1; step <= 40; step += 1) {
    await hand.mouse('mouseMoved', [
      from[ 0 ] + (by[ 0 ] * step) / 40,
      from[ 1 ] + (by[ 1 ] * step) / 40,
    ]);
    await rest(8);
  }
  // so that he lets go there
  await hand.go([ from[ 0 ] + by[ 0 ], from[ 1 ] + by[ 1 ] ], 1);
};
const tap = async (key, modifiers) => {
  await hand.key('keyDown', key, modifiers);
  await hand.key('keyUp', key, modifiers);
};

try {
  // his arrows, frame by frame
  {
    const misses = [];
    const seen = async (what, act) => {
      const all = await watch();
      const mid = await act();
      const { few, frames, least } = await watched();
      if (all < 4 || few > 0 || frames < 5 || mid.loose > 0)
        misses.push([ what, { all, few, frames, least, loose: mid.loose }]);
      await tap('Escape', 0);
      await hand.up();
      await settled();
    };

    for (const [ what, part ] of [
      [ 'a box', box ],
      [ 'a circle', circle ],
      [ 'a section', shop ],
      [ 'a closed level', store ],
    ]) {
      const { parts } = await open();
      const [ x, y, w, h ] = parts[ part ];
      await seen(what, async () => {
        await carry(
          part === shop ? [ x + 40, y + 20 ] : [ x + w / 4, y + h / 2 ],
          [ 90, 70 ],
        );

        return look();
      });
    }
    await open(`/${ box }`);
    await seen('a box by keys', async () => {
      for (let step = 0; step < 30; step += 1) {
        await hand.key('keyDown', 'ArrowRight', ALT, { autoRepeat: step > 0 });
        await rest(8);
      }

      return look();
    });
    await hand.key('keyUp', 'ArrowRight', ALT);
    await settled();
    await open(`/${ shop }`);
    await seen('a section by a handle', async () => {
      await pull('nw', [ -120, -60 ]);

      return look();
    });
    check(
      'every arrow is drawn in every frame while a box, a circle, a section or a level is carried, by keys too, and while one is made larger',
      misses.length === 0,
      misses,
    );
  }

  // an arrow is no part to take: from there the desk moves
  {
    const { parts, view } = await open();
    const [ x, y, w ] = parts[ box ];
    const at = await hand.js(
      ([ from, to, y ]) => {
        for (let x = from; x < to; x += 1)
          if (document.elementFromPoint(x, y)?.closest('.react-flow__edge'))
            return [ x, y ];

        return null;
      },
      [ x, x + w, y + parts[ box ][ 3 ] + 14 ],
    );
    await hand.down(at);
    await hand.go([ at[ 0 ] + 60, at[ 1 ] + 40 ]);
    await hand.up();
    const dragged = await settled();
    await hand.mouse('mouseMoved', [ at[ 0 ] + 60, at[ 1 ] + 40 ], {
      button:  'none',
      buttons: 0,
    });
    await hand.wheel(0, 50);
    const wheeled = await settled();
    check(
      'a drag and a wheel that begin on an arrow move the view, and select no words',
      near(dragged.parts[ box ], [ x + 60, y + 40, w, parts[ box ][ 3 ] ], 5) &&
        near(
          wheeled.parts[ box ].slice(0, 2),
          [ dragged.parts[ box ][ 0 ], dragged.parts[ box ][ 1 ] - 50 ],
          2,
        ) &&
        dragged.selected === '',
      [ at, view, dragged.view, wheeled.view, dragged.selected ],
    );
  }

  // what is said in the room of a section
  {
    await call('/map/comments', {
      by:     'dima',
      writes: [
        {
          id:   'spot',
          kind: 'open',
          spot: { at: [ 150, 120 ], in: shop },
          text: 'and here?',
        },
      ],
    });
    await open(`/${ shop }`);
    const markAt = () =>
      hand.js(() => {
        const { x, y } = document
          .querySelector('[data-bubble]')
          .getBoundingClientRect();

        return [ x, y ];
      });
    const places = [];

    for (const [ side, by ] of [
      [ 'w', [ -150, 0 ]],
      [ 'nw', [ 60, -80 ]],
      [ 'se', [ 40, 40 ]],
    ]) {
      const was = await markAt();
      await pull(side, by);
      const mid = await markAt();
      await hand.up();
      await hand.frame();
      const soon = await markAt();
      await settled();
      places.push([ side, was, mid, soon, await markAt() ]);
    }
    const last = await markAt();
    await tap('z', COMMAND);
    await rest(300);
    await settled();
    await tap('z', COMMAND);
    await rest(300);
    await settled();
    const back = await markAt();
    check(
      'a comment on an empty spot of a section stands still while its left, its corners and the steps back go by',
      places.every(([ , was, ...then ]) =>
        then.every((at) => near(at, was, 1)),
      ) && near(back, last, 1),
      places,
      back,
    );
  }

  // the words of the drop before
  {
    const { parts } = await open();
    const [ x, y, w, h ] = parts[ box ];
    const from = [ x + w / 4, y + h / 2 ];
    const [ left, top, wide, high ] = parts[ store ];
    await hand.down(from);
    await hand.go([ left + wide / 2, top + high / 2 ]);
    await hand.up();
    await hand.frame();
    const said = await says();
    await hand.down(from);
    await hand.go([ from[ 0 ] + 10, from[ 1 ] + 160 ]);
    const mid = await says();
    await tap('Escape', 0);
    const after = await says();
    await hand.up();
    await settled();
    check(
      'what was said of the last drop is gone once he holds a part again',
      said.includes('is closed and takes nothing') &&
        mid === '' &&
        after === '',
      [ said, mid, after ],
    );
  }

  // sizes that land as he saw them
  {
    const misses = [];

    for (const [ part, side, by ] of [
      [ page, 's', [ 0, -90 ]],
      [ page, 'se', [ -120, -90 ]],
      [ page, 'e', [ -150, 0 ]],
      [ circle, 'e', [ -36, 0 ]],
      [ circle, 'w', [ 44, 0 ]],
    ]) {
      const { parts } = await open(`/${ part }`);
      await pull(side, by);
      const mid = await look();
      await hand.up();
      const after = await settled();
      const [ was, inHand, landed ] = [ parts, mid.parts, after.parts ].map((all) =>
        all[ part ].slice(2),
      );
      if (!near(inHand, landed, 1) || landed[ 0 ] > was[ 0 ] + 1)
        misses.push([ part, side, was, inHand, landed ]);
      await tap('z', COMMAND);
      await rest(300);
      await settled();
    }
    check(
      'a board and a circle that are pulled in get no wider, and land as large as they were in his hand',
      misses.length === 0,
      misses,
    );
  }

  // far out the handles of the picked one lie over the next
  {
    const { size } = (await filed())[ under ];
    const [ x, y ] = (await filed())[ under ].at;
    await edit({
      at:   [ x, y + size[ 1 ] + 8 ],
      does: 'move',
      part: beside,
    });
    await open(`/${ under }`);

    for (let step = 0; step < 6; step += 1) await tap('-', 0);
    const far = await settled();
    const [ left, top, w, h ] = far.parts[ beside ];
    const at = [ left + w / 2, top + h / 2 ];
    const isOver = await hand.js(
      ([ x, y ]) =>
        document.elementFromPoint(x, y)?.closest('[data-handle]') !== null,
      at,
    );
    await hand.down(at);
    await hand.up();
    const { path } = await settled();
    check(
      'a press on a handle that lies over a neighbour picks the neighbour',
      isOver && path === `/${ beside }`,
      [ isOver, path, far.zoom ],
    );
  }

  // out of an open level onto a desk that is drawn larger
  {
    // a drawing this wide has larger letters while a level is open
    await edit({ at: [ 3200, 0 ], does: 'move', part: beside });
    let now = await open(`/${ one }`);
    const [ x, y, w, h ] = now.parts[ one ];
    const [ sx, sy, , sh ] = now.parts[ store ];
    await hand.down([ x + w / 4, y + h / 2 ]);
    await hand.go([ sx + 100, sy + sh + 90 ]);
    now = await look();
    await hand.up();
    const after = await settled();
    check(
      'a part that will be larger where it lands has the outline of that size',
      now.landing !== null &&
        near(now.landing.slice(2), after.parts[ one ].slice(2), 1),
      [ now.parts[ one ], now.landing, after.parts[ one ], now.zoom ],
    );
  }
} finally {
  await room.close();
}
room.tally('canvas-seen');
