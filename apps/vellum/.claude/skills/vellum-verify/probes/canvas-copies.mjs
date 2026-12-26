/**
 * What he copies: `node canvas-copies.mjs <port> beside [folder for pictures]`. `beside`: `⌘D` on one part, on several, on a section and on a
 * level, pressed fast, with the server away, and what copies nothing. In its own temp folder. Exit 1 on a miss.
 */
import { middle, openHandRoom, same } from './hand-room.mjs';

const [ , , port, part, shots ] = process.argv;
if (!Number(port) || part !== 'beside') {
  console.error('canvas-copies: <port> beside');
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

try {
  await beside();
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
