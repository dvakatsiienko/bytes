/**
 * What he copies: `node blueprint-copies.mjs <port> <part>`. `beside`: `⌘D` on one part, on several, on a section and on a
 * level, pressed fast, with the server away, and what copies nothing. `paste`: `⌘C` and `⌘V` where his mouse rests, goes or is no more, into
 * a section, a level open and closed, out of sight, in a line, with words copied since and after a reload; chrome's headless clipboard is
 * its own, never the Mac's. `cut`: `⌘X` and `⌘V`, `esc`, another level, an agent meanwhile. `drag`: `⌥` held from the start, taken or let go of on
 * the way, on one, several and a section. In its own temp folder. Exit 1 on a miss.
 */
import { DRAW, middle, openHandRoom, same } from './hand-room.mjs';

const PARTS = [ 'beside', 'paste', 'cut', 'drag' ];
const room = await openHandRoom({ parts: PARTS });
const {
  tap,
  part,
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
  until,
} = room;
const COMMAND = 4;
const SHIFT = 8;
const press = async (at, modifiers = 0) => {
  await hand.mouse('mousePressed', at, { modifiers });
  await hand.mouse('mouseReleased', at, { modifiers });
  await hand.frame();
};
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

  edits = hisEdits();

  for (let press = 0; press < 3; press += 1) await tap('d', COMMAND);
  await settled();
  made = newIn(first, await filed());
  const places = Object.values(made).map(({ at }) => at[ 0 ] - first[ you ].at[ 0 ]);
  const last = Object.keys(made).find(
    (one) => made[ one ].at[ 0 ] - first[ you ].at[ 0 ] === 80,
  );
  // all is saved a moment before the page hears its number
  const picked = await until(pickedNow, (now) => now === last);
  check(
    'three more, pressed fast, stand each beside the one before, and the last is picked',
    places.toSorted((a, b) => a - b).join() === '20,40,60,80' &&
      picked === last &&
      hisEdits() === edits + 3,
    { made, picked, places },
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
    'in an open level the copy stands in it, and nothing else moves in the window',
    Object.keys(made).length === 1 &&
      inner.in === store &&
      same(before.parts, after.parts, [ store ]).length === 0,
    { made, moved: same(before.parts, after.parts, [ store ]) },
  );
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
    hisEdits() === edits && why.includes('the parts it joins'),
    why,
  );

  await open(`/${ you }`);
  await kill();
  await tap('d', COMMAND);
  await tap('z', COMMAND);
  await serve();
  await rest(3500);
  await settled();
  check(
    'a copy taken back before it landed leaves the first one picked',
    (await pickedNow()) === you &&
      JSON.stringify(await filed()) === JSON.stringify(first),
    await pickedNow(),
  );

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

const COMMANDS = { c: 'copy', v: 'paste', x: 'cut' };
/** the browser's own copy and paste come with the key, as they do for him */
const screen = async (key) => {
  await hand.key('keyDown', key, COMMAND, { commands: [ COMMANDS[ key ] ] });
  await hand.key('keyUp', key, COMMAND);
  await hand.frame();
};
const moveTo = (at) =>
  hand.mouse('mouseMoved', at, { button: 'none', buttons: 0 });
/** one more ⌘V: what it made, and how that is seen; `undo` puts it all back */
const pasted = async (was, count = 1) => {
  for (let press = 0; press < count; press += 1) await screen('v');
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
  await screen('c');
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
  await screen('v');
  const why = await says();
  await settled();
  check(
    'a closed level takes nothing, and a line says so',
    hisEdits() === edits && why.includes('closed: open it first'),
    why,
  );

  await press(middle(now.parts[ you ]));
  await press(middle(now.parts[ ok ]), SHIFT);
  await screen('c');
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
  await undo();

  await open(`/${ shop }`);
  now = await look();
  const title = [ now.parts[ shop ][ 0 ] + 40, now.parts[ shop ][ 1 ] + 12 ];
  await moveTo(title);
  await screen('c');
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
  await screen('c');
  await hand.wheel(0, 2400);
  await settled();
  ({ made, seen } = await pasted(changed));
  [ [ copied ] = [] ] = Object.entries(made);
  check(
    'with that place out of his sight it comes into the middle of what he sees',
    isUnder(seen.parts[ copied ], [ 720, 450 ]),
    { made, rect: seen.parts[ copied ] },
  );
  await undo();

  await open(`/${ you }`);
  await screen('c');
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
    'into an open level, and nothing else moves in the window',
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
  await undo();

  await open(`/${ you }`);
  await screen('c');
  await edit({ does: 'delete', part: note });
  await settled();
  const without = await filed();
  edits = hisEdits();
  await tap('Enter');
  await hand.key('keyDown', 'a', COMMAND, { commands: [ 'selectAll' ] });
  await screen('c');
  await hand.key('keyDown', 'ArrowRight', 0, {
    commands: [ 'moveToEndOfDocument' ],
  });
  await screen('v');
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

  await open(`/${ one }`);
  await screen('c');
  await tap('x');
  await settled();
  edits = hisEdits();
  await screen('v');
  const shut = await says();
  await settled();
  check(
    'into a level he closed since it goes by no way, with a resting mouse too',
    hisEdits() === edits && shut.includes('closed: open it first'),
    shut,
  );

  await open(`/${ you }`);
  await hand.key('keyDown', 'c', 2);
  await hand.key('keyUp', 'c', 2);
  await tap('Enter');
  await hand.key('keyDown', 'a', COMMAND, { commands: [ 'selectAll' ] });
  await screen('c');
  await hand.key('keyDown', 'ArrowRight', 0, {
    commands: [ 'moveToEndOfDocument' ],
  });
  await screen('v');
  await tap('Escape');
  await settled();
  const words = (await filed())[ you ].text;
  check(
    'a ⌃C before takes no words from a line',
    words === 'where you are nowwhere you are now',
    words,
  );
  await undo();

  edits = hisEdits();
  await screen('v');
  await settled();
  check(
    'words he copied since are never taken for parts',
    hisEdits() === edits,
    await filed(),
  );

  await open(`/${ you }`);
  await screen('c');
  await open(`/${ you }`);
  edits = hisEdits();
  await screen('v');
  const lost = await says();
  await settled();
  check(
    'after a reload a line says to copy it once more',
    hisEdits() === edits && lost.includes('copy it here'),
    lost,
  );
};

const dimmed = () =>
  hand.js(() =>
    [ ...document.querySelectorAll('.react-flow__node') ]
      .filter((node) => getComputedStyle(node).opacity !== '1')
      .map((node) => node.dataset.id)
      .toSorted()
      .join(' '),
  );

const cut = async () => {
  const [ you, ok, shop, list, cart, store, one ] = [
    'where you are now',
    'it goes well',
    'the shop',
    'the list',
    'the cart',
    'the store',
    'number one',
  ].map(id);
  const first = await filed();
  const empty = [ 300, 700 ];
  const isFirst = async () =>
    JSON.stringify(await filed()) === JSON.stringify(first);
  let edits = hisEdits();

  await open(`/${ ok }`);
  await screen('x');
  const [ dim, why ] = [ await dimmed(), await says() ];
  check(
    '⌘X dims the part, changes nothing, and a line says how it goes on',
    dim === ok &&
      why.includes('⌘V') &&
      hisEdits() === edits &&
      (await isFirst()),
    { dim, why },
  );
  await tap('Escape');
  const after = [ await dimmed(), await pickedNow() ];
  await moveTo(empty);
  await screen('v');
  await settled();
  check(
    'esc ends it, the part stays picked, and ⌘V does nothing any more',
    after[ 0 ] === '' &&
      after[ 1 ] === ok &&
      hisEdits() === edits &&
      (await isFirst()),
    after,
  );

  await screen('x');
  await screen('v');
  await settled();
  check(
    'with a resting mouse ⌘V leaves it where it was, with no edit',
    (await dimmed()) === '' && hisEdits() === edits && (await isFirst()),
  );

  await screen('x');
  await edit({ does: 'change', part: ok, set: { text: 'said meanwhile' } });
  await settled();
  const said = await filed();
  edits = hisEdits();
  await moveTo([ 320, 690 ]);
  let seen;
  let made;
  ({ made, seen } = await pasted(said));
  let now = await filed();
  check(
    'pasted it is the same part, under his mouse, with the words an agent gave it meanwhile and its arrow, as one edit',
    Object.keys(made).length === 0 &&
      now[ ok ].text === 'said meanwhile' &&
      isUnder(seen.parts[ ok ], [ 320, 690 ]) &&
      seen.loose === 0 &&
      (await dimmed()) === '' &&
      (await pickedNow()) === ok &&
      hisEdits() === edits + 1,
    { made, rect: seen.parts[ ok ] },
  );
  ({ made } = await pasted(said));
  const [ copy ] = Object.values(made);
  check(
    'one more ⌘V makes a copy beside it',
    Object.keys(made).length === 1 &&
      copy.at.join() === now[ ok ].at.map((at) => at + 20).join(),
    made,
  );
  await undo(2);
  check(
    'two ⌘Z give it all back',
    JSON.stringify(await filed()) === JSON.stringify(said),
  );

  await open(`/${ shop }`);
  await screen('x');
  const all = await dimmed();
  await press(middle((await look()).parts[ store ]));
  const before = await settled();
  const inStore = [
    before.parts[ one ][ 0 ] + before.parts[ one ][ 2 ] / 2,
    before.parts[ one ][ 1 ] + before.parts[ one ][ 3 ] + 6,
  ];
  await moveTo(inStore);
  await pasted(said);
  now = await filed();
  check(
    'a section goes into an open level with all in it, and every arrow stays',
    all === [ shop, list, cart ].toSorted().join(' ') &&
      now[ shop ].in === store &&
      now[ list ].in === shop &&
      now[ cart ].in === shop &&
      Object.keys(now).join() === Object.keys(said).join(),
    { all, shop: now[ shop ] },
  );
  await undo();

  await open(`/${ one }`);
  await screen('x');
  await tap('x');
  await settled();
  await moveTo(empty);
  ({ seen } = await pasted(said));
  now = await filed();
  check(
    'out of a level he closed since it comes onto the desk',
    now[ one ].in === undefined &&
      isUnder(seen.parts[ one ], empty) &&
      now[ one ].text === 'number one',
    { part: now[ one ], rect: seen.parts[ one ] },
  );
  await undo();

  await open();
  // the step back leads into the level, and a press beside an open one would only close it
  await tap('x', SHIFT);
  await settled();
  now = await look();
  await press(middle(now.parts[ you ]));
  await press(middle(now.parts[ ok ]), SHIFT);
  await screen('x');
  await edit({ does: 'delete', part: ok });
  await settled();
  edits = hisEdits();
  await moveTo(empty);
  await pasted(said);
  now = await filed();
  check(
    'of two the one that an agent deleted meanwhile is gone, and the other one moves',
    !(ok in now) &&
      now[ you ].at.join() !== said[ you ].at.join() &&
      hisEdits() === edits + 1,
    now[ you ],
  );

  // his tab stands open while the name goes to another drawing with the same numbers
  await open(`/${ one }`);
  await screen('x');
  const wasOpen = one in (await look()).parts;
  await room.call('/map/delete', {});
  await room.call('', { draw: DRAW, name: 'map', repo: 'frame' });
  const later = await filed();
  await until(dimmed, (now2) => now2 === '');
  seen = await settled();
  edits = hisEdits();
  await moveTo(empty);
  await screen('v');
  await settled();
  check(
    'what he cut in a drawing that is deleted since moves nothing in the next one of its name, though that has a part of the same number',
    wasOpen &&
      hisEdits() === edits &&
      one in later &&
      JSON.stringify(await filed()) === JSON.stringify(later),
    { edits: hisEdits() - edits, seen: Object.keys(seen.parts), wasOpen },
  );
};

const ALT = 1;
const carry = async (from, to, modifiers) => {
  for (let step = 1; step <= 5; step += 1) {
    await hand.mouse(
      'mouseMoved',
      from.map((side, axis) => side + ((to[ axis ] - side) * step) / 5),
      { modifiers },
    );
    await hand.frame();
  }
};
const drag = async () => {
  const [ you, ok, shop, list, cart, store, one ] = [
    'where you are now',
    'it goes well',
    'the shop',
    'the list',
    'the cart',
    'the store',
    'number one',
  ].map(id);
  const first = await filed();
  const isFirst = async () =>
    JSON.stringify(await filed()) === JSON.stringify(first);
  const clones = ({ parts }) =>
    Object.keys(parts)
      .filter((name) => name.endsWith('-copy'))
      .toSorted()
      .join(' ');
  const begin = async (at, modifiers) => {
    await moveTo(at);
    await hand.mouse('mousePressed', at, { modifiers });
  };
  const end = async (at, modifiers) => {
    await hand.mouse('mouseReleased', at, { modifiers });

    return settled();
  };
  const was = await open();
  let from = middle(was.parts[ you ]);
  let to = [ from[ 0 ] - 40, from[ 1 ] + 420 ];
  let edits = hisEdits();

  await begin(from, ALT);
  await carry(from, to, ALT);
  const held = await look();
  await end(to, ALT);
  let made = newIn(first, await filed());
  let [ [ copy, its ] = [] ] = Object.entries(made);
  check(
    'a drag with ⌥ leaves the part and its arrows where they are, and a copy goes with the mouse',
    clones(held) === `${ you }-copy` &&
      same(was.parts, held.parts, []).length === 0 &&
      held.loose === 0 &&
      isUnder(held.parts[ `${ you }-copy` ], to) &&
      held.cursor === 'copy',
    { clones: clones(held), cursor: held.cursor, loose: held.loose },
  );
  check(
    'let go of it is one edit, the copy stands there and is picked, and the first one stays',
    Object.keys(made).length === 1 &&
      its.at.join() ===
        [ first[ you ].at[ 0 ] - 40, first[ you ].at[ 1 ] + 420 ].join() &&
      its.text === first[ you ].text &&
      (await pickedNow()) === copy &&
      hisEdits() === edits + 1 &&
      same(first, await filed(), []).length === 0,
    { made, picked: await pickedNow() },
  );
  await undo();
  check('one ⌘Z takes it back', await isFirst());

  await begin(from, 0);
  await carry(from, to, 0);
  const plain = await look();
  await hand.key('keyDown', 'Alt', ALT);
  await hand.frame();
  const pressed = await look();
  await hand.key('keyUp', 'Alt', 0);
  await hand.frame();
  const left = await look();
  await end(to, 0);
  const moved = await filed();
  check(
    '⌥ taken and let go of on the way counts at once, with a resting mouse too, and at the end he moved it',
    clones(plain) === '' &&
      clones(pressed) === `${ you }-copy` &&
      same(was.parts, pressed.parts, []).length === 0 &&
      clones(left) === '' &&
      isUnder(left.parts[ you ], to) &&
      Object.keys(newIn(first, moved)).length === 0 &&
      moved[ you ].at.join() !== first[ you ].at.join(),
    [ clones(plain), clones(pressed), clones(left) ],
  );
  await undo();

  edits = hisEdits();
  await begin(from, ALT);
  await carry(from, to, ALT);
  await tap('Escape');
  await end(to, ALT);
  await begin(from, ALT);
  await carry(from, to, ALT);
  await carry(to, from, ALT);
  await end(from, ALT);
  check(
    'esc drops it, and one brought back onto the first makes none',
    hisEdits() === edits && (await isFirst()),
    newIn(first, await filed()),
  );

  await press(from);
  await press(middle(was.parts[ ok ]), SHIFT);
  await begin(from, ALT);
  await carry(from, to, ALT);
  const two = await look();
  await end(to, ALT);
  made = newIn(first, await filed());
  const both = Object.keys(made).filter((name) => !name.startsWith('a'));
  check(
    'two go together with the arrow between them, in one edit, and the copies are picked',
    clones(two) === [ `${ you }-copy`, `${ ok }-copy` ].toSorted().join(' ') &&
      two.loose === 0 &&
      Object.keys(made).length === 3 &&
      both.length === 2 &&
      (await pickedNow()) === both.toSorted().join(' ') &&
      hisEdits() === edits + 1,
    { clones: clones(two), loose: two.loose, made },
  );
  await undo();

  await open();
  from = [ was.parts[ shop ][ 0 ] + 40, was.parts[ shop ][ 1 ] + 20 ];
  to = [ from[ 0 ] - 420, from[ 1 ] + 20 ];
  await begin(from, ALT);
  await carry(from, to, ALT);
  const section = await look();
  await end(to, ALT);
  made = newIn(first, await filed());
  [ [ copy, its ] = [] ] = Object.entries(made).find(
    ([ , part ]) => part.text === 'the shop',
  )
    ? [ Object.entries(made).find(([ , part ]) => part.text === 'the shop') ]
    : [];
  check(
    'a section goes with all in it',
    clones(section) ===
      [ shop, list, cart ]
        .map((name) => `${ name }-copy`)
        .toSorted()
        .join(' ') &&
      Object.keys(made).length === 3 &&
      Object.values(made).filter((part) => part.in === copy).length === 2,
    { clones: clones(section), made },
  );
  await undo();

  await open(`/${ one }`);
  const level = await look();
  from = [ level.parts[ store ][ 0 ] + 40, level.parts[ store ][ 1 ] + 20 ];
  to = [ from[ 0 ] - 420, from[ 1 ] + 40 ];
  await begin(from, ALT);
  await carry(from, to, ALT);
  const large = await look();
  const seen = await end(to, ALT);
  [ [ copy ] = [] ] = Object.entries(newIn(first, await filed())).filter(
    ([ , part ]) => part.text === 'the store',
  );
  const beside = same(level.parts, seen.parts, []).filter(
    (name) => name !== store && first[ name ].in !== store,
  );
  check(
    'an open level is copied to right where he lets go of it, the first closes into its tile, and nothing else moves',
    [ 0, 1 ].every(
      (axis) =>
        Math.abs(seen.parts[ copy ][ axis ] - large.parts[ `${ store }-copy` ][ axis ]) <=
        1.5,
    ) && beside.length === 0,
    { beside, held: large.parts[ `${ store }-copy` ], is: seen.parts[ copy ] },
  );
  await undo();

  await tap('x', SHIFT);
  await settled();
  await open();
  from = middle(was.parts[ you ]);
  to = [
    was.parts[ list ][ 0 ] + was.parts[ list ][ 2 ] / 2,
    was.parts[ list ][ 1 ] + was.parts[ list ][ 3 ] + 6,
  ];
  await begin(from, ALT);
  await carry(from, to, ALT);
  await end(to, ALT);
  made = Object.values(newIn(first, await filed()));
  check(
    'over a section the copy goes into it',
    made.length === 1 && made[ 0 ].in === shop,
    made,
  );
  await undo();
};

try {
  await { beside, cut, drag, paste }[ part ]();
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
room.tally(`blueprint-copies ${ part }`);
