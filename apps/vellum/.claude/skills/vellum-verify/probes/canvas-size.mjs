/**
 * What he makes larger or smaller on a drawing: `node canvas-size.mjs <port> near|far|stops`. `near` and `far`: the five kinds by all
 * eight handles, at zoom 1 and 0.3. `stops`: where each one stops and what is said, by the mouse and by keys, with an agent at
 * work inside a section he holds, and all of it taken back. In its own temp folder. Exit 1 on a miss.
 */
import { near, openHandRoom, same } from './hand-room.mjs';

const port = Number(process.argv[ 2 ]);
const part = process.argv[ 3 ];
if (!port || ![ 'far', 'near', 'stops' ].includes(part)) {
  console.error('canvas-size: <port> near|far|stops');
  process.exit(2);
}
const room = await openHandRoom(port, `size-${ part }`);
const {
  ab,
  check,
  edit,
  filed,
  hand,
  hisEdits,
  id,
  look,
  made,
  open,
  settled,
} = room;
const [ ALT, SHIFT, COMMAND ] = [ 1, 8, 4 ];
const ids = {
  'a board':   Object.keys(made).find((one) => one.startsWith('d')),
  'a box':     id('where you are now'),
  'a circle':  id('it goes well'),
  'a section': id('the shop'),
  'a text':    id('some words to be selected'),
};
const handles = () =>
  hand.js(() =>
    Object.fromEntries(
      [ ...document.querySelectorAll('[data-handle]') ].map((one) => {
        const { height, width, x, y } = one.getBoundingClientRect();
        const at = [ x + width / 2, y + height / 2 ];

        return [
          one.dataset.handle,
          {
            at,
            cursor: getComputedStyle(one).cursor,
            // it lies on top in its middle and near each of its corners
            isFree: [
              [ 0, 0 ],
              [ -11, -11 ],
              [ 11, 11 ],
              [ -11, 11 ],
              [ 11, -11 ],
            ].every(
              ([ dx, dy ]) =>
                document.elementFromPoint(at[ 0 ] + dx, at[ 1 ] + dy) === one,
            ),
            px: Math.min(height, width),
          },
        ];
      }),
    ),
  );
const says = () =>
  hand.js(() => document.querySelector('output')?.innerText ?? '');
const tap = async (key, modifiers, times = 1) => {
  for (let count = 0; count < times; count += 1)
    await hand.key('keyDown', key, modifiers, { autoRepeat: count > 0 });
  await hand.frame();
  const mid = await look();
  await hand.key('keyUp', key, modifiers);

  return mid;
};
const pull = async (side, by) => {
  const { [ side ]: one } = await handles();
  await hand.down(one.at);
  await hand.go([ one.at[ 0 ] + by[ 0 ], one.at[ 1 ] + by[ 1 ] ]);
};
const signs = (side) => [
  side.includes('w') ? -1 : side.includes('e') ? 1 : 0,
  side.includes('n') ? -1 : side.includes('s') ? 1 : 0,
];

try {
  if (part !== 'stops') {
    for (const [ name, one ] of Object.entries(ids)) {
      let now = await open(`/${ one }`);

      if (part === 'far') {
        const { height, width } = { height: 450, width: 720 };
        await hand.mouse('mouseMoved', [ width, height ], {
          button:  'none',
          buttons: 0,
        });

        for (let tries = 0; tries < 60 && now.zoom > 0.32; tries += 1) {
          await hand.js(
            ([ x, y ]) =>
              document.elementFromPoint(x, y).dispatchEvent(
                new WheelEvent('wheel', {
                  bubbles:    true,
                  cancelable: true,
                  clientX:    x,
                  clientY:    y,
                  ctrlKey:    true,
                  deltaY:     10,
                }),
              ),
            [ width, height ],
          );
          await hand.frame();
          now = await look();
        }
      }
      const all = await handles();
      const misses = [];

      for (const side of [ 'n', 'ne', 'e', 'se', 's', 'sw', 'w', 'nw' ]) {
        now = await settled();
        const was = await filed();
        const count = hisEdits();
        const by = signs(side).map((sign) => sign * 32);
        await pull(side, by);
        const mid = await look();
        await hand.up();
        const after = await settled();
        const is = await filed();
        const inside = Object.keys(was).filter((id) => was[ id ].in === one);
        const [ before, then ] = [ was[ one ], is[ one ] ];
        const grown = [ 0, 1 ].map((axis) => then.size[ axis ] - before.size[ axis ]);
        const far = [ 0, 1 ].map((axis) => then.at[ axis ] - before.at[ axis ]);
        const isShaped =
          name === 'a board' || (name === 'a text' && /[ew]/u.test(side));
        const asked = by.map((px) => Math.abs(px) / now.zoom);
        const good = {
          drawn: near(
            after.parts[ one ].slice(2),
            then.size.map((length) => length * after.zoom),
            1.5,
          ),
          edits: hisEdits() === count + 1,
          grid:  [ ...then.at, ...then.size ].every((at) => at % 4 === 0),
          held:  mid.isHeld && !after.isHeld,
          // what is not held stays
          kept:
            far[ 0 ] === (side.includes('w') ? -grown[ 0 ] : 0) &&
            far[ 1 ] === (side.includes('n') ? -grown[ 1 ] : 0),
          others: same(was, is, [ one, ...inside ]).length === 0,
          picked: after.path === `/${ one }`,
          pin:    then.pin === true,
          size:   isShaped ? Math.max(...grown) > 0 : near(grown, asked, 4),
          still:  same(now.parts, mid.parts, [ one ]).length === 0,
        };
        const missed = Object.keys(good).filter((what) => !good[ what ]);
        if (missed.length > 0) misses.push([ side, missed, before, then, asked ]);
      }
      check(
        `${ name } by its eight handles at zoom ${ part === 'far' ? '0.3' : '1' }: each is 24 px to press, its side goes with the mouse, the other ones and all else stay, one edit, on the grid`,
        misses.length === 0 &&
          Object.keys(all).length === 8 &&
          Object.values(all).every(
            ({ cursor, isFree, px }) =>
              isFree && px > 23.9 && cursor.endsWith('resize'),
          ),
        misses,
        all,
      );
    }
  }

  if (part === 'stops') {
    for (const [ name, why ] of [
      [ 'a box', 'its words need this room' ],
      [ 'a circle', 'its words need this room' ],
      [ 'a text', 'its words need this room' ],
      [ 'a board', 'its words need this room' ],
      [ 'a section', 'what stands in it needs this room' ],
    ]) {
      const one = ids[ name ];
      await open(`/${ one }`);
      await pull('se', [ -700, -500 ]);
      const mid = await says();
      await hand.up();
      await settled();
      const { size, text } = (await filed())[ one ];
      const isCut = await hand.js((id) => {
        const words = document.querySelector(
          `.react-flow__node[data-id="${ id }"] [data-words]`,
        );
        const range = document.createRange();
        range.selectNodeContents(words);
        const node = words.closest('.react-flow__node').getBoundingClientRect();
        const { bottom, left, right, top } = range.getBoundingClientRect();

        return (
          words.scrollHeight > words.clientHeight + 1 ||
          left < node.left - 1 ||
          right > node.right + 1 ||
          top < node.top - 1 ||
          bottom > node.bottom + 1
        );
      }, one);
      check(
        `${ name } pressed far smaller stops, says why, and no word is cut`,
        mid.includes(why) && (await says()).includes(why) && !isCut,
        mid,
        size,
        text,
        isCut,
      );
    }

    // by keys, and what stops them
    {
      const one = ids[ 'a box' ];
      await open(`/${ one }`);
      const was = await filed();
      const count = hisEdits();
      const mid = await tap('ArrowRight', ALT + SHIFT, 9);
      await settled();
      await tap('ArrowDown', ALT + SHIFT);
      await settled();
      const is = await filed();
      const isEdits = hisEdits() === count + 2;

      for (let step = 0; step < 3; step += 1)
        await tap('ArrowLeft', ALT + SHIFT, 60);
      const why = await says();
      await settled();
      const least = (await filed())[ one ].size[ 0 ];
      await tap('ArrowRight', ALT + SHIFT);
      await settled();
      const back = (await filed())[ one ].size[ 0 ];
      check(
        'by keys, ⌥⇧ and an arrow: 4 px a press from its lower right corner, one edit a key however long it is held; at its words it says so, and the way back begins at once',
        mid.isHeld &&
          is[ one ].at.join() === was[ one ].at.join() &&
          is[ one ].size[ 0 ] === was[ one ].size[ 0 ] + 36 &&
          is[ one ].size[ 1 ] === was[ one ].size[ 1 ] + 4 &&
          isEdits &&
          why.includes('its words need this room') &&
          back === least + 4,
        was[ one ],
        is[ one ],
        why,
        [ least, back ],
      );
    }

    // each step of a tall page is higher than the grid
    {
      const { part: one } = await edit({
        does: 'add',
        kind: 'board',
        part: { at: [ 1400, 0 ], board: 'own/tall.dc.html', text: 'tall' },
      });
      await open(`/${ one }`);
      const sizes = [ (await filed())[ one ].size ];

      for (const way of [ 'ArrowUp', 'ArrowUp', 'ArrowDown' ]) {
        await tap(way, ALT + SHIFT);
        await settled();
        sizes.push((await filed())[ one ].size);
      }
      const high = sizes.map((size) => size[ 1 ]);
      check(
        'by keys a tall design board gets lower with each press, and higher again',
        high[ 1 ] < high[ 0 ] && high[ 2 ] < high[ 1 ] && high[ 3 ] > high[ 2 ],
        sizes,
      );
      await edit({ does: 'delete', part: one });
    }

    // ⇧ in a drag
    {
      const one = ids[ 'a box' ];
      await open(`/${ one }`);
      const { size } = (await filed())[ one ];
      const { e } = await handles();
      await hand.down(e.at);
      await hand.mouse('mouseMoved', [ e.at[ 0 ] + 100, e.at[ 1 ] ], {
        modifiers: SHIFT,
      });
      await hand.frame();
      await hand.mouse('mouseReleased', [ e.at[ 0 ] + 100, e.at[ 1 ] ], {
        modifiers: SHIFT,
      });
      await settled();
      const now = (await filed())[ one ].size;
      check(
        '⇧ in a drag keeps the shape, by the side alone too',
        now[ 0 ] > size[ 0 ] + 90 &&
          Math.abs(now[ 0 ] / now[ 1 ] - size[ 0 ] / size[ 1 ]) < 0.1,
        size,
        now,
      );
    }

    // an agent at work inside a section he holds by its left
    {
      const one = ids[ 'a section' ];
      const [ list, cart ] = [ id('the list'), id('the cart') ];
      // room for one more at its right
      await edit({ does: 'change', part: one, set: { size: [ 560, 144 ] } });
      const before = await open(`/${ one }`);
      const was = await filed();
      await pull('nw', [ -120, -80 ]);
      const moved = await edit({
        at:   [ was[ list ].at[ 0 ], was[ list ].at[ 1 ] + 24 ],
        does: 'move',
        part: list,
      });
      const added = await edit({
        does: 'add',
        kind: 'box',
        part: { at: [ 400, 60 ], in: one, size: [ 120, 52 ], text: 'said since' },
      });
      const refused = await edit({
        does: 'change',
        part: one,
        set:  { text: 'other' },
      });
      let mid = await look();

      for (
        let tries = 0;
        tries < 30 && !(added.part in mid.parts);
        tries += 1
      ) {
        await room.rest(100);
        mid = await look();
      }
      await hand.up();
      const after = await settled();
      const is = await filed();
      const isStill = [ list, cart, added.part ].every((id) =>
        near(after.parts[ id ], mid.parts[ id ], 0.5),
      );
      check(
        'he holds the corner of a section while an agent moves one part in it and adds another: both stand on the screen where the agent put them, before and after he lets go',
        moved.is === 'saved' &&
          added.is === 'saved' &&
          refused.held === one &&
          isStill &&
          near(mid.parts[ cart ], before.parts[ cart ], 0.5) &&
          is[ one ].size[ 0 ] === was[ one ].size[ 0 ] + 120 &&
          is[ list ].at[ 0 ] === was[ list ].at[ 0 ] + 120,
        [ moved, added, refused ],
        mid.parts,
        after.parts,
      );
      await tap('z', COMMAND);
      const back = await settled();
      const file = await filed();
      check(
        'one ⌘Z takes back his size alone: the agent’s two stand where they are',
        file[ one ].size[ 0 ] === was[ one ].size[ 0 ] &&
          file[ one ].at.join() === was[ one ].at.join() &&
          added.part in file &&
          [ list, cart, added.part ].every((id) =>
            near(
              back.parts[ id ].map((at, axis) => at - back.parts[ list ][ axis ]),
              after.parts[ id ].map((at, axis) => at - after.parts[ list ][ axis ]),
              0.5,
            ),
          ),
        was[ one ],
        file[ one ],
      );
    }

    // a tidy leaves what he sized
    {
      const was = await filed();
      const sized = Object.keys(was).filter((one) => was[ one ].pin);
      const tidy = await edit({ does: 'tidy' });
      const is = await filed();
      check(
        'a tidy leaves every size he gave',
        (tidy.is === 'saved' || tidy.is === 'refused') &&
          sized.length >= 4 &&
          sized.every((one) => is[ one ].size.join() === was[ one ].size.join()),
        tidy,
        sized,
      );
    }

    // a level has none, and a narrow window as many as a wide one
    {
      await open(`/${ id('the store') }`);
      const none = Object.keys(await handles()).length;
      await tap('ArrowRight', ALT + SHIFT);
      ab('set', 'viewport', '390', '844');
      await open(`/${ ids[ 'a circle' ] }`);
      const narrow = Object.values(await handles());
      check(
        'a level has no handles; at 390 px a circle has all eight, 24 px each',
        none === 0 &&
          narrow.length === 8 &&
          narrow.every(({ isFree, px }) => isFree && px > 23.9),
        none,
        narrow,
      );
    }
  }
} finally {
  await room.close();
}
room.tally(`canvas-size ${ part }`);
