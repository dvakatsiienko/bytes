/**
 * A part of his that goes in and out of sections: `node blueprint-into.mjs <port>`. Into an open one, into another, out on the desk, over a
 * closed level, as the tenth of a level, by the mouse and by keys; and an agent's tenth. In its own temp folder. Exit 1 on a miss.
 */
import { middle, near, openHandRoom, same } from './hand-room.mjs';

const NINE = Array.from({ length: 9 }, (_, at) => `  box n${ at }: number ${ at }`);
const room = await openHandRoom({
  draw: `box you: where you are now
circle ok: it goes well
next
section shop: the shop
  box list: the list
  box cart: the cart
section desk: the desk
  box lamp: the lamp
next
level store: the store
  box one: number one
level full: the full one
${ NINE.join('\n') }
you -> list`,
});
const { check, edit, filed, hand, hisEdits, id, look, open, settled } = room;
const [ ALT, COMMAND ] = [ 1, 4 ];
const [ box, circle, shop, desk, store, full ] = [
  'where you are now',
  'it goes well',
  'the shop',
  'the desk',
  'the store',
  'the full one',
].map(id);
const says = () =>
  hand.js(() => document.querySelector('output')?.innerText ?? '');
const marked = () =>
  hand.js(() => {
    const mark = document.querySelector('[data-into]');
    if (!mark) return null;
    const { height, width, x, y } = mark.getBoundingClientRect();

    return [ x, y, width, height ];
  });
/** by the mouse, his hand on the spot `to`; what he sees before he lets go, and what is there after */
const carry = async (part, to) => {
  const was = await filed();
  const count = hisEdits();
  // a picked one has a handle in the middle of each side
  const [ x, y, w, h ] = (await look()).parts[ part ];
  const from = [ x + w / 4, y + h / 2 ];
  await hand.down(from);
  await hand.go(to);
  const mid = { ...(await look()), into: await marked(), says: await says() };
  await hand.up();
  const after = await settled();
  const is = await filed();

  return {
    after,
    edits:  hisEdits() - count,
    is,
    mid,
    others: same(was, is, [ part ]),
    said:   await says(),
    was,
  };
};
const stoodAt = ({ mid }, part) => mid.landing ?? mid.parts[ part ];
/** near the lower edge of a section, where nothing stands */
const lowIn = ([ x, y, w, h ]) => [ x + w / 2, y + h - 6 ];

try {
  await edit({ does: 'change', part: shop, set: { size: [ 420, 420 ] } });
  await edit({ does: 'change', part: desk, set: { size: [ 420, 420 ] } });

  for (const [ name, to, into ] of [
    [ 'into an open section', (parts) => lowIn(parts[ shop ]), shop ],
    [ 'from one section to another', (parts) => lowIn(parts[ desk ]), desk ],
    [ 'out of it, on the desk', () => [ 260, 780 ], undefined ],
  ]) {
    const now = await open();
    const done = await carry(box, to(now.parts));
    const { after, edits, is, mid, others } = done;
    const mark = into && mid.parts[ into ];
    check(
      `${ name }: the one he would drop into is marked, and it sits there, at the place shown, by one edit`,
      (mark ? mid.into && near(mid.into, mark, 3) : mid.into === null) &&
        is[ box ].in === into &&
        near(after.parts[ box ], stoodAt(done, box), 2) &&
        others.length === 0 &&
        edits === 1,
      mid.into,
      mark,
      is[ box ],
      [ after.parts[ box ], stoodAt(done, box) ],
      others,
      edits,
    );
  }

  {
    const now = await open();
    const { after, edits, mid, said } = await carry(
      circle,
      middle(now.parts[ store ]),
    );
    check(
      'over a closed level: it says to open it first, marks nothing, and the part goes back',
      mid.says.includes('closed: open it first') &&
        mid.into === null &&
        mid.landing === null &&
        said === mid.says &&
        edits === 0 &&
        near(after.parts[ circle ], now.parts[ circle ], 0.5),
      mid,
      said,
      edits,
      now.parts[ circle ],
      after.parts[ circle ],
    );
  }

  {
    // what lies beside an open level takes no press, so the tenth is one he draws in it
    const now = await open(`/${ id('number 0') }`);
    const was = await filed();
    const [ x, y, w, h ] = now.parts[ full ];
    await hand.tap('r');
    await hand.down([ x + w / 2 - 60, y + h - 40 ]);
    await hand.go([ x + w / 2 + 60, y + h - 8 ]);
    await hand.up();
    await hand.type('the tenth');
    await hand.tap('Escape');
    await settled();
    const drawn = Object.entries(await filed()).filter(
      ([ one ]) => !(one in was),
    );
    const said = await says();
    check(
      'the tenth part of a level lands, and nothing is said of it',
      drawn.length === 1 && drawn[ 0 ][ 1 ].in === full && said === '',
      said,
      drawn,
    );
    await hand.key('keyDown', 'z', COMMAND);
    await hand.key('keyUp', 'z', COMMAND);
    await settled();
    const back = await filed();
    const tries = [
      { does: 'add', kind: 'box', part: { in: full, text: 'one more' } },
      { does: 'move', in: full, part: circle },
      { does: 'move', in: full, part: circle, at: [ 700, 700 ] },
    ];
    const answers = [];

    for (const one of tries) answers.push(await edit(one));
    check(
      'an agent’s tenth is refused, by an add and by a move, and he took his own out again by ⌘Z',
      !(drawn[ 0 ]?.[ 0 ] in back) &&
        answers.every(
          ({ is, why }) => is === 'refused' && why.includes('10 parts'),
        ) &&
        same(back, await filed(), []).length === 0,
      Object.keys(back),
      answers,
    );
  }

  // out of an open level, which closes, so that he sees the part where it lies
  {
    await open(`/${ id('number 0') }`);
    const part = id('number 8');
    const out = await carry(part, [ 100, 760 ]);
    const gone = Object.keys(out.after.parts).filter(
      (one) =>
        ![ part, full ].includes(one) &&
        !near(out.after.parts[ one ], out.mid.parts[ one ], 0.5),
    );
    check(
      'out of an open level: it lies where he let go, the level is closed, and nothing else moves',
      out.is[ part ].in === undefined &&
        near(out.after.parts[ part ], stoodAt(out, part), 2) &&
        !(id('number 0') in out.after.parts) &&
        gone.length === 0,
      out.is[ part ],
      [ out.after.parts[ part ], stoodAt(out, part) ],
      gone,
    );
  }

  // by keys: down into the shop from over it, and out again
  {
    const file = await filed();
    const [ x, y ] = file[ shop ].at;
    await edit({ at: [ x + 40, y - 120 ], does: 'move', in: null, part: circle });
    // with no level open the page has each part where the file does
    await hand.js(
      (key) => localStorage.removeItem(key),
      await room.levelsKey('map'),
    );
    const start = await open(`/${ circle }`);
    const seen = [];
    const press = async (key, times) => {
      const count = hisEdits();

      await hand.hold(key, ALT, times);
      await hand.frame();
      const into = await marked();
      const mid = await look();
      await hand.key('keyUp', key, ALT);
      const after = await settled();
      seen.push({
        // the view may have gone after it
        at: [
          [ after, after.parts[ circle ] ],
          [ mid, mid.landing ?? mid.parts[ circle ] ],
        ].map(([{ parts }, one ]) =>
          [ 0, 1 ].map((axis) => one[ axis ] - parts[ desk ][ axis ]),
        ),
        edits: hisEdits() - count,
        in:    (await filed())[ circle ].in,
        into:  into !== null,
      });
    };
    await press('ArrowDown', 40);
    await press('ArrowRight', 1);
    await press('ArrowUp', 60);
    const [ down, along, up ] = seen;
    check(
      'by keys it goes into a section, moves in it and comes out again, one edit each',
      down.in === shop &&
        down.into &&
        along.in === shop &&
        up.in === undefined &&
        !up.into &&
        seen.every(
          ({ at: [ one, other ], edits }) => edits === 1 && near(one, other),
        ),
      seen,
      [ circle, shop, desk, store ].map((one) => start.parts[ one ]),
      Object.keys(start.parts),
    );
  }
} finally {
  await room.close();
}
room.tally('blueprint-into');
