/**
 * What he copies: `node canvas-copies.mjs <port> <part> [folder for pictures]`. `beside`: `⌘D` on one part, on several, on a section and on a
 * level, pressed fast, with the server away, and what copies nothing. `paste`: `⌘C` and `⌘V` where his mouse rests, goes or is no more, into
 * a section, a level open and closed, out of sight, in a line, with words copied since and after a reload; chrome's headless clipboard is
 * its own, never the Mac's. In its own temp folder. Exit 1 on a miss.
 */
import { middle, openHandRoom, same } from './hand-room.mjs';

const PARTS = [ 'beside', 'paste' ];
const [ , , port, part, shots ] = process.argv;
if (!Number(port) || !PARTS.includes(part)) {
  console.error(`canvas-copies: <port> ${ PARTS.join(' | ') }`);
  process.exit(2);
}
const room = await openHandRoom(Number(port), `copies-${ part }`);
const {
  ab,
  check,
  edit,
  filed,
  hand,
  hisEdits,
  id,
  kill,
  look,
  open,
  rest,
  serve,
  settled,
} = room;
const COMMAND = 4;
const SHIFT = 8;
const tap = async (key, modifiers = 0) => {
  await hand.key('keyDown', key, modifiers);
  await hand.key('keyUp', key, modifiers);
  await hand.frame();
};
const press = async (at, modifiers = 0) => {
  await hand.mouse('mousePressed', at, { modifiers });
  await hand.mouse('mouseReleased', at, { modifiers });
  await hand.frame();
};
const shoot = (name) => shots && ab('screenshot', `${ shots }/${ name }.png`);
const pickedNow = () =>
  hand.js(() =>
    [ ...document.querySelectorAll('[data-selected]') ]
      .map((one) => one.closest('[data-id]').dataset.id)
      .toSorted()
      .join(' '),
  );
const says = () =>
  hand.js(() =>
    [ ...document.querySelectorAll('.drawing > output') ]
      .map((one) => one.innerText)
      .join(),
  );
/** the parts that are there now and were not */
const newIn = (was, is) =>
  Object.fromEntries(Object.entries(is).filter(([ one ]) => !(one in was)));

const beside = async () => {
  const [ you, ok, list, cart, shop, store, one ] = [
    'where you are now',
    'it goes well',
    'the list',
    'the cart',
    'the shop',
    'the store',
    'number one',
  ].map(id);
  await edit({
    does: 'change',
    part: you,
    set:  { colour: 'green', letters: 'large' },
  });
  await edit({
    does: 'add',
    kind: 'arrow',
    part: { from: list, text: 'then', to: cart },
  });
  const first = await filed();

  await open(`/${ you }`);
  let edits = hisEdits();
  await tap('d', COMMAND);
  await settled();
  let made = newIn(first, await filed());
  const [ [ copy, its ] = [] ] = Object.entries(made);
  check(
    '⌘D makes one copy, 20 px right and down, with the words, the colour and the letters, and picks it',
    Object.keys(made).length === 1 &&
      its.text === first[ you ].text &&
      its.colour === 'green' &&
      its.letters === 'large' &&
      its.size.join() === first[ you ].size.join() &&
      its.at.join() === first[ you ].at.map((at) => at + 20).join() &&
      (await pickedNow()) === copy &&
      hisEdits() === edits + 1,
    { made, picked: await pickedNow() },
  );
  shoot('one');

  edits = hisEdits();

  for (let press = 0; press < 3; press += 1) await tap('d', COMMAND);
  await settled();
  made = newIn(first, await filed());
  const places = Object.values(made).map(({ at }) => at[ 0 ] - first[ you ].at[ 0 ]);
  check(
    'three more, pressed fast, stand each beside the one before, and the last is picked',
    places.toSorted((a, b) => a - b).join() === '20,40,60,80' &&
      (await pickedNow()) ===
        Object.entries(made).find(
          ([ , { at }]) => at[ 0 ] - first[ you ].at[ 0 ] === 80,
        )?.[ 0 ] &&
      hisEdits() === edits + 3,
    { made, picked: await pickedNow(), places },
  );

  for (let press = 0; press < 4; press += 1) {
    await tap('z', COMMAND);
    await settled();
  }
  check(
    'four ⌘Z take the four away, and nothing else',
    JSON.stringify(await filed()) === JSON.stringify(first),
    newIn(first, await filed()),
  );

  await open(`/${ shop }`);
  await tap('d', COMMAND);
  await settled();
  made = newIn(first, await filed());
  const named = (text) =>
    Object.entries(made).find(([ , part ]) => part.text === text) ?? [];
  const [[ newShop ], [ newList, inList ], [ newCart, inCart ], [ , arrow ]] = [
    'the shop',
    'the list',
    'the cart',
    'then',
  ].map(named);
  check(
    'a section comes with all in it and the arrow between, and with no arrow from outside',
    Object.keys(made).length === 4 &&
      inList?.in === newShop &&
      inCart?.in === newShop &&
      arrow?.from === newList &&
      arrow?.to === newCart &&
      (await pickedNow()) === newShop &&
      same(first, await filed(), []).length === 0,
    made,
  );
  shoot('section');
  await tap('z', COMMAND);
  await settled();

  const now = await open();
  await press(middle(now.parts[ you ]));
  await press(middle(now.parts[ ok ]), SHIFT);
  edits = hisEdits();
  await tap('d', COMMAND);
  await settled();
  made = newIn(first, await filed());
  const both = Object.keys(made).filter((one) => !one.startsWith('a'));
  check(
    'two picked parts are copied in one edit with the arrow between them, and the two copies are picked',
    Object.keys(made).length === 3 &&
      both.length === 2 &&
      (await pickedNow()) === both.toSorted().join(' ') &&
      hisEdits() === edits + 1,
    { made, picked: await pickedNow() },
  );
  shoot('two');
  await tap('z', COMMAND);
  await settled();
  check(
    'one ⌘Z takes both and their arrow back',
    JSON.stringify(await filed()) === JSON.stringify(first),
  );

  await open(`/${ store }`);
  await tap('x');
  await rest(400);
  await open(`/${ one }`);
  const before = await look();
  await tap('d', COMMAND);
  await settled();
  const after = await look();
  made = newIn(first, await filed());
  const [ inner ] = Object.values(made);
  check(
    'in an open level the copy stands in it, and nothing else moves on the screen',
    Object.keys(made).length === 1 &&
      inner.in === store &&
      same(before.parts, after.parts, [ store ]).length === 0,
    { made, moved: same(before.parts, after.parts, [ store ]) },
  );
  shoot('level');
  await tap('z', COMMAND);
  await settled();

  const joining = Object.keys(first).find(
    (key) => first[ key ].from === you && first[ key ].to === ok,
  );
  await open(`/${ joining }`);
  edits = hisEdits();
  await tap('d', COMMAND);
  const why = await says();
  check(
    'an arrow alone is not copied, and a line says how',
    hisEdits() === edits && why.includes('two parts it joins'),
    why,
  );

  await open(`/${ you }`);
  await kill();
  await tap('d', COMMAND);
  await tap('d', COMMAND);
  await rest(1500);
  const shown = await hand.js(
    (text) =>
      [ ...document.querySelectorAll('.react-flow__node') ].filter((node) =>
        node.innerText.includes(text),
      ).length,
    'where you are now',
  );
  await serve();
  await rest(3500);
  await settled();
  made = newIn(first, await filed());
  check(
    'with the server away two copies show at once, and both land once, apart',
    shown === 3 &&
      Object.values(made)
        .map(({ at }) => at[ 0 ] - first[ you ].at[ 0 ])
        .toSorted((a, b) => a - b)
        .join() === '20,40',
    { made, shown },
  );
};

const COMMANDS = { c: 'copy', v: 'paste' };
/** the browser's own copy and paste come with the key, as they do for him */
const board = async (key) => {
  await hand.key('keyDown', key, COMMAND, { commands: [ COMMANDS[ key ] ] });
  await hand.key('keyUp', key, COMMAND);
  await hand.frame();
};
const moveTo = (at) =>
  hand.mouse('mouseMoved', at, { button: 'none', buttons: 0 });
/** one more ⌘V: what it made, and how that is seen; `undo` puts it all back */
const pasted = async (was, count = 1) => {
  for (let press = 0; press < count; press += 1) await board('v');
  const seen = await settled();

  return { made: newIn(was, await filed()), seen };
};
const undo = async (count = 1) => {
  for (let press = 0; press < count; press += 1) {
    await tap('z', COMMAND);
    await settled();
  }
};
const isUnder = (rect, at) =>
  rect && middle(rect).every((one, axis) => Math.abs(one - at[ axis ]) <= 1.5);

const paste = async () => {
  const [ you, ok, note, shop, list, store, one ] = [
    'where you are now',
    'it goes well',
    'some words to be selected',
    'the shop',
    'the list',
    'the store',
    'number one',
  ].map(id);
  const first = await filed();
  let now = await open();
  const empty = [ 300, 700 ];
  const offs = (made) =>
    Object.values(made)
      .map(({ at }) =>
        at.map((side, axis) => side - first[ you ].at[ axis ]).join(),
      )
      .toSorted((a, b) => Number.parseInt(a, 10) - Number.parseInt(b, 10))
      .join(' ');

  await press(middle(now.parts[ you ]));
  let edits = hisEdits();
  await board('c');
  let { made } = await pasted(first);
  const [ copy ] = Object.keys(made);
  check(
    '⌘C and ⌘V with a resting mouse: a copy 20 px beside, as one edit, and it is picked',
    offs(made) === '20,20' &&
      (await pickedNow()) === copy &&
      hisEdits() === edits + 1,
    made,
  );
  ({ made } = await pasted(first, 2));
  check(
    'two more, pressed fast, go on from it',
    offs(made) === '20,20 40,40 60,60',
    made,
  );
  await undo(3);
  check(
    'three ⌘Z take the three away, and nothing else',
    JSON.stringify(await filed()) === JSON.stringify(first),
    newIn(first, await filed()),
  );

  await moveTo(empty);
  let seen;
  ({ made, seen } = await pasted(first));
  let [ [ copied, its ] = [] ] = Object.entries(made);
  check(
    'its middle is under his mouse once that went on',
    Object.keys(made).length === 1 &&
      isUnder(seen.parts[ copied ], empty) &&
      its.in === undefined,
    { empty, made, rect: seen.parts[ copied ] },
  );
  shoot('mouse');
  await undo();

  const inShop = [
    now.parts[ list ][ 0 ] + now.parts[ list ][ 2 ] / 2,
    now.parts[ list ][ 1 ] + now.parts[ list ][ 3 ] + 6,
  ];
  await moveTo(inShop);
  ({ made, seen } = await pasted(first));
  [ [ copied, its ] = [] ] = Object.entries(made);
  check(
    'over a section it goes into it',
    its?.in === shop && isUnder(seen.parts[ copied ], inShop),
    { inShop, made, rect: seen.parts[ copied ] },
  );
  await undo();

  edits = hisEdits();
  await moveTo(middle(now.parts[ store ]));
  await board('v');
  const why = await says();
  await settled();
  check(
    'a closed level takes nothing, and a line says so',
    hisEdits() === edits && why.includes('is closed and takes nothing'),
    why,
  );

  await press(middle(now.parts[ you ]));
  await press(middle(now.parts[ ok ]), SHIFT);
  await board('c');
  await edit({ does: 'change', part: ok, set: { text: 'changed since' } });
  await settled();
  const changed = await filed();
  await moveTo(empty);
  edits = hisEdits();
  ({ made, seen } = await pasted(changed));
  const both = Object.keys(made).filter((name) => !name.startsWith('a'));
  const by = both.map((name) => {
    const from = made[ name ].text === first[ you ].text ? you : ok;

    return made[ name ].at
      .map((side, axis) => side - first[ from ].at[ axis ])
      .join();
  });
  check(
    'two keep their shape and the arrow between, as they were when he copied them, in one edit',
    Object.keys(made).length === 3 &&
      both.length === 2 &&
      by[ 0 ] === by[ 1 ] &&
      Object.values(made).some(({ text }) => text === 'it goes well') &&
      (await pickedNow()) === both.toSorted().join(' ') &&
      hisEdits() === edits + 1,
    { by, made },
  );
  shoot('two');
  await undo();

  await open(`/${ shop }`);
  now = await look();
  const title = [ now.parts[ shop ][ 0 ] + 40, now.parts[ shop ][ 1 ] + 12 ];
  await moveTo(title);
  await board('c');
  await moveTo(inShop);
  ({ made } = await pasted(changed));
  const inner = Object.values(made).filter((part) => part.text === 'the shop');
  check(
    'a section comes whole, and never into itself',
    Object.keys(made).length === 3 &&
      inner.length === 1 &&
      inner[ 0 ].in === undefined &&
      same(changed, await filed(), []).length === 0,
    made,
  );
  await undo();

  await open(`/${ you }`);
  await moveTo(empty);
  await board('c');
  await hand.wheel(0, 2400);
  await settled();
  ({ made, seen } = await pasted(changed));
  [ [ copied ] = [] ] = Object.entries(made);
  check(
    'with that place out of his sight it comes into the middle of what he sees',
    isUnder(seen.parts[ copied ], [ 720, 450 ]),
    { made, rect: seen.parts[ copied ] },
  );
  shoot('middle');
  await undo();

  await open(`/${ you }`);
  await board('c');
  await press(middle((await look()).parts[ store ]));
  await settled();
  const before = await look();
  const inStore = [
    before.parts[ one ][ 0 ] + before.parts[ one ][ 2 ] / 2,
    before.parts[ one ][ 1 ] + before.parts[ one ][ 3 ] + 6,
  ];
  await moveTo(inStore);
  ({ made, seen } = await pasted(changed));
  [ [ copied, its ] = [] ] = Object.entries(made);
  check(
    'into an open level, and nothing else moves on the screen',
    its?.in === store &&
      isUnder(seen.parts[ copied ], inStore) &&
      same(before.parts, seen.parts, [ store ]).length === 0,
    {
      inStore,
      made,
      moved: same(before.parts, seen.parts, [ store ]),
      rect:  seen.parts[ copied ],
    },
  );
  shoot('level');
  await undo();

  await open(`/${ you }`);
  await board('c');
  await edit({ does: 'delete', part: note });
  await settled();
  const without = await filed();
  edits = hisEdits();
  await tap('Enter');
  await hand.key('keyDown', 'a', COMMAND, { commands: [ 'selectAll' ] });
  await board('c');
  await hand.key('keyDown', 'ArrowRight', 0, {
    commands: [ 'moveToEndOfDocument' ],
  });
  await board('v');
  await tap('Escape');
  await settled();
  const twice = (await filed())[ you ].text;
  check(
    'in a line of words the same keys work on the words alone',
    twice === 'where you are nowwhere you are now' &&
      Object.keys(newIn(without, await filed())).length === 0,
    twice,
  );
  await undo();

  edits = hisEdits();
  await board('v');
  await settled();
  check(
    'words he copied since are never taken for parts',
    hisEdits() === edits,
    await filed(),
  );

  await open(`/${ you }`);
  await board('c');
  await open(`/${ you }`);
  edits = hisEdits();
  await board('v');
  const lost = await says();
  await settled();
  check(
    'after a reload a line says to copy it once more',
    hisEdits() === edits && lost.includes('copy it here'),
    lost,
  );
};

try {
  await { beside, paste }[ part ]();
  check(
    'nothing an agent asked for was refused',
    room.told.length === 0,
    room.told,
  );
} catch (error) {
  check('it ran to its end', false, error.stack);
} finally {
  await room.close();
}
room.tally(`canvas-copies ${ part }`);
