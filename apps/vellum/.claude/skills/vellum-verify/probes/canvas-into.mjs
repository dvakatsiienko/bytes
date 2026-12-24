/**
 * A part of his that goes in and out of sections: `node canvas-into.mjs <port>`. Into an open one, into another, out on the desk, over a
 * closed level, as the tenth of a level, by the mouse and by keys; and an agent's tenth. In its own temp folder. Exit 1 on a miss.
 */
import { middle, near, openHandRoom, same } from './hand-room.mjs';

const port = Number(process.argv[ 2 ]);
if (!port) {
  console.error('canvas-into: <port>');
  process.exit(2);
}
const NINE = Array.from({ length: 9 }, (_, at) => `  box n${ at }: number ${ at }`);
const room = await openHandRoom(
  port,
  'into',
  `box you: where you are now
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
);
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
      'over a closed level: it says that it takes nothing, marks nothing, and the part goes back',
      mid.says.includes('the store is closed and takes nothing') &&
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
    const now = await open(`/${ id('number 0') }`);
    const done = await carry(circle, lowIn(now.parts[ full ]));
    check(
      'the tenth part of a level lands, and he hears how many it holds',
      done.is[ circle ].in === full &&
        done.said.includes('the full one holds 10 parts now') &&
        // at the size of what stands in a level
        near(
          done.after.parts[ circle ].slice(0, 2),
          stoodAt(done, circle).slice(0, 2),
        ),
      done.said,
      done.is[ circle ],
      [ done.after.parts[ circle ], stoodAt(done, circle) ],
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
      back[ circle ].in === undefined &&
        answers.every(
          ({ is, why }) => is === 'refused' && why.includes('10 parts'),
        ) &&
        same(back, await filed(), []).length === 0,
      back[ circle ],
      answers,
    );
  }

  // out of an open level that needs less room then, and in again
  {
    await open(`/${ id('number 0') }`);
    const part = id('number 8');
    const out = await carry(part, [ 100, 760 ]);
    const back = await carry(part, lowIn(out.after.parts[ full ]));
    const gone = [ out, back ].map(({ after, mid }) =>
      Object.keys(mid.parts).filter(
        (one) =>
          ![ part, full ].includes(one) &&
          !near(after.parts[ one ], mid.parts[ one ], 0.5),
      ),
    );
    check(
      'out of an open level and in again: nothing else moves as he lets go',
      out.is[ part ].in === undefined &&
        back.is[ part ].in === full &&
        gone.flat().length === 0,
      out.is[ part ],
      back.is[ part ],
      gone,
    );
  }

  // by keys: down into the shop from over it, and out again
  {
    const file = await filed();
    const [ x, y ] = file[ shop ].at;
    await edit({ at: [ x + 40, y - 120 ], does: 'move', in: null, part: circle });
    // with no level open the page has each part where the file does
    await hand.js(() => localStorage.removeItem('vellum-open:map'));
    const start = await open(`/${ circle }`);
    const seen = [];
    const press = async (key, times) => {
      const count = hisEdits();

      for (let step = 0; step < times; step += 1)
        await hand.key('keyDown', key, ALT, { autoRepeat: step > 0 });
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
room.tally('canvas-into');
