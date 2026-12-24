/**
 * The words he types in a part: `node canvas-typed.mjs <port> old|meanwhile|lost`. `old`: each kind reworded by a double press and by
 * keys. `meanwhile`: an agent rewords, moves or deletes the part under his words. `lost`: a reload, a dead server, a second window.
 * In its own temp folder. Exit 1 on a miss.
 */
import { middle, near, openHandRoom } from './hand-room.mjs';

const port = Number(process.argv[ 2 ]);
const part = process.argv[ 3 ];
if (!port || ![ 'lost', 'meanwhile', 'old' ].includes(part)) {
  console.error('canvas-typed: <port> old|meanwhile|lost');
  process.exit(2);
}
const room = await openHandRoom(port, `typed-${ part }`);
const { check, edit, filed, hand, hisEdits, id, kill, open, rest, serve } =
  room;
const { settled } = room;
const [ ALT, COMMAND ] = [ 1, 4 ];
const tap = async (key, modifiers = 0) => {
  await hand.key('keyDown', key, modifiers);
  await hand.key('keyUp', key, modifiers);
  await hand.frame();
};
const type = (text) => hand.type(text);
const double = async (at) => {
  await hand.down(at);
  await hand.up();
  await hand.down(at, 2);
  await hand.up(2);
  await hand.frame();
};
const line = () =>
  hand.js(() => {
    const one = document.querySelector('[data-typed]');
    if (!one) return null;
    const field = one.querySelector('textarea');
    const { height, width, x, y } = one.firstChild.getBoundingClientRect();

    return {
      asks:    one.querySelector('[role=alert]')?.innerText ?? '',
      isCut:   field.scrollHeight > field.clientHeight + 1,
      isFocus: document.activeElement === field,
      rect:    [ x, y, width, height ],
      text:    field.value,
    };
  });
const until = async (read, isWanted) => {
  for (let tries = 0; tries < 50; tries += 1) {
    const value = await read();
    if (isWanted(value)) return value;
    await rest(100);
  }

  return read();
};
const pressIn = (words) =>
  hand.js(
    (text) =>
      [ ...document.querySelectorAll('[data-typed] button') ]
        .find((one) => one.innerText === text)
        .click(),
    words,
  );
const LONG =
  ' and a good many more words than there were, so that all of it needs more room than it had before';

const old = async () => {
  const [ box, circle, text, shop, store ] = [
    'where you are now',
    'it goes well',
    'some words to be selected',
    'the shop',
    'the store',
  ].map(id);
  const arrow = Object.keys(await filed()).find((one) => one.startsWith('a'));
  const kinds = [
    [ 'a box', box, middle ],
    [ 'a circle', circle, middle ],
    [ 'a text', text, middle ],
    [ 'a section by its title', shop, ([ x, y ]) => [ x + 40, y + 20 ] ],
  ];

  for (const [ name, one, spotOf ] of kinds) {
    const now = await open();
    const [ was, count ] = [ await filed(), hisEdits() ];
    await double(spotOf(now.parts[ one ]));
    const opened = await line();
    await type(LONG);
    const typed = await line();
    await tap('Escape');
    const after = await settled();
    const is = await filed();
    const cut = await hand.js((of) => {
      const words = document.querySelector(`[data-id="${ of }"] [data-words]`);

      return words.scrollHeight > words.clientHeight + 1;
    }, one);
    const moved = Object.keys(was).filter(
      (other) =>
        other !== one &&
        JSON.stringify(was[ other ]) !== JSON.stringify(is[ other ]),
    );
    check(
      `${ name }: a double press opens its line, the words are one edit, whole in the part and the part where it was`,
      opened?.isFocus &&
        opened.text === was[ one ].text &&
        !typed.isCut &&
        is[ one ].text === was[ one ].text + LONG &&
        is[ one ].at.join() === was[ one ].at.join() &&
        !cut &&
        moved.length === 0 &&
        hisEdits() === count + 1 &&
        after.path === `/${ one }` &&
        (name.startsWith('a section') || near(typed.rect, after.parts[ one ], 3)),
      { after: after.parts[ one ], cut, is: is[ one ], moved, opened, typed },
    );
    await tap('z', COMMAND);
    await settled();
    const back = (await filed())[ one ];
    check(
      `${ name }: one ⌘Z brings the words and the size back`,
      JSON.stringify(back) === JSON.stringify(was[ one ]),
      back,
      was[ one ],
    );
  }

  for (const [ name, one, modifiers ] of [
    [ 'Enter on a box', box, 0 ],
    [ 'Enter on an arrow', arrow, 0 ],
    [ '⌥Enter on a closed level', store, ALT ],
    [ '⌥Enter on a section', shop, ALT ],
  ]) {
    await open(`/${ one }`);
    const [ was, count ] = [ (await filed())[ one ].text ?? '', hisEdits() ];
    await hand.js(() => document.querySelector('[data-drawing]').focus());
    await tap('Enter', modifiers);
    await until(line, (is) => is !== null);
    await tap('Escape');
    await settled();
    const none = hisEdits();
    await tap('Enter', modifiers);
    await until(line, (is) => is !== null);
    await type(' more');
    await tap('Enter', COMMAND);
    await settled();
    const is = (await filed())[ one ].text;
    check(
      `${ name } opens its line; left as it was it is no edit, with words it is one`,
      none === count && hisEdits() === count + 1 && is === `${ was } more`,
      { count, is, none, now: hisEdits() },
    );
  }
};

const meanwhile = async () => {
  const [ box, circle, text ] = [
    'where you are now',
    'it goes well',
    'some words to be selected',
  ].map(id);
  const begin = async (one, words) => {
    const { parts } = await open();
    await double(middle(parts[ one ]));
    await until(line, (is) => is !== null);
    await type(words);
  };

  await begin(box, ', mine');
  const before = await line();
  await edit({ at: [ 40, 520 ], does: 'move', part: box });
  const after = await until(line, (is) => is.rect[ 1 ] !== before.rect[ 1 ]);
  await tap('Escape');
  await settled();
  const moved = (await filed())[ box ];
  check(
    'an agent moves the part: the line goes along, and both stand',
    after.text === before.text &&
      after.rect[ 1 ] !== before.rect[ 1 ] &&
      moved.text === 'where you are now, mine' &&
      moved.at.join() === '40,520',
    { after, before, moved },
  );

  for (const [ press, wanted ] of [
    [ 'take those', 'the agent’s' ],
    [ 'keep mine', 'the agent’s, mine too' ],
  ]) {
    await begin(circle, ', mine too');
    await edit({
      does: 'change',
      part: circle,
      set:  { text: press === 'take those' ? 'the agent’s' : 'other' },
    });
    const asked = await until(line, (is) => is.asks !== '');
    await tap('Escape');
    await rest(300);
    const still = await line();
    const count = hisEdits();
    await pressIn(press);
    await settled();
    const is = (await filed())[ circle ].text;
    check(
      `an agent rewords it: he sees the new words and is asked, and «${ press }» does so`,
      asked.asks.includes(press) &&
        still !== null &&
        is === wanted &&
        (await line()) === null &&
        hisEdits() === count + (press === 'keep mine' ? 1 : 0),
      { asked, is, still },
    );
  }

  await begin(text, ', kept');
  await edit({ does: 'delete', part: text });
  const gone = await until(line, (is) => is.asks !== '');
  await pressIn('put them into a new one');
  await settled();
  const kept = Object.entries(await filed()).filter(
    ([ , one ]) => one.text === 'some words to be selected, kept',
  );
  check(
    'an agent deletes it: his words go into a new one, once, where they stood',
    gone.asks.includes('was deleted') &&
      kept.length === 1 &&
      kept[ 0 ][ 0 ] !== text,
    { gone, kept },
  );

  // the section he draws in goes away under his words
  const { parts } = await open();
  const shop = parts[ id('the shop') ];
  await tap('r');
  const at = [ shop[ 0 ] + 12, shop[ 1 ] + shop[ 3 ] - 12 ];
  await hand.drag(at, [ at[ 0 ] + 140, at[ 1 ] + 80 ]);
  await type('homeless');
  const was = await line();
  await edit({ does: 'delete', part: id('the shop') });
  await rest(400);
  const stays = await line();
  await tap('Escape');
  const then = await settled();
  const [ made, ...more ] = Object.entries(await filed()).filter(
    ([ , one ]) => one.text === 'homeless',
  );
  check(
    'the section he draws in is deleted under his words: the shape lands on the desk where he sees it',
    more.length === 0 &&
      made?.[ 1 ].in === undefined &&
      near(was.rect, stays.rect, 3) &&
      near(then.parts[ made[ 0 ] ], stays.rect, 5),
    { made, stays, landed: then.parts[ made?.[ 0 ] ], was },
  );
};

const lost = async () => {
  const box = id('where you are now');
  await open();
  await tap('o');
  await hand.drag([ 1000, 600 ], [ 1160, 700 ]);
  await type('half a w');
  const was = await line();
  await open();
  const back = await until(line, (is) => is !== null);
  check(
    'a reload with a new shape half typed: the shape and its words are back in the line, with no edit yet',
    back?.text === 'half a w' &&
      back.isFocus &&
      near(back.rect, was.rect, 3) &&
      hisEdits() === 0,
    { back, was },
  );
  await type('ord');
  await tap('Escape');
  await settled();
  const made = Object.values(await filed()).filter(
    ({ text }) => text === 'half a word',
  );
  check('and it is one shape once he leaves the line', made.length === 1, made);

  // the part goes while no page is open
  const cart = id('the cart');
  await double(middle((await open()).parts[ cart ]));
  await type(' and more');
  room.ab('open', 'about:blank');
  await edit({ does: 'delete', part: cart });
  await open();
  const alone = await until(line, (is) => is !== null);
  const [ x = -1, y = -1 ] = alone?.rect ?? [];
  await pressIn('put them into a new one');
  await settled();
  check(
    'a part that went while no page was open: his words stand in the window, he is asked, and they go into a new one',
    alone?.text === 'the cart and more' &&
      alone.asks.includes('was deleted') &&
      x > 0 &&
      y > 0 &&
      Object.values(await filed()).some(
        ({ text }) => text === 'the cart and more',
      ),
    alone,
  );

  const now = await open();
  await double(middle(now.parts[ box ]));
  await type(', half');
  const there = await open(`/${ box }`);
  const again = await until(line, (is) => is !== null);
  check(
    'a reload with an old part half typed: its words are in the line',
    again?.text === 'where you are now, half' && there !== undefined,
    again,
  );
  await kill();
  await type(' done');
  await tap('Escape');
  await rest(600);
  const shown = await hand.js(
    (of) => ({
      isMarked:
        document.querySelector(`[data-id="${ of }"] [data-not-saved]`) !== null,
      says:  document.querySelector('[data-notices]').innerText,
      words: document.querySelector(`[data-id="${ of }"] [data-words]`).innerText,
    }),
    box,
  );
  await tap('r');
  await hand.drag([ 1000, 400 ], [ 1120, 460 ]);
  await type('while it is away');
  await tap('Escape');
  await rest(400);
  const waits = await hand.js(() =>
    [ ...document.querySelectorAll('[data-not-saved]') ].map(
      (one) => one.closest('[data-id]').innerText.split('\n')[ 0 ],
    ),
  );
  await serve();
  const landed = await until(filed, (is) =>
    Object.values(is).some(({ text }) => text === 'while it is away'),
  );
  check(
    'the server is away as he leaves the line: the words and a new shape stand there as not saved, and land once',
    shown.isMarked &&
      shown.words === 'where you are now, half done' &&
      waits.length === 2 &&
      landed[ box ].text === 'where you are now, half done' &&
      Object.values(landed).filter(({ text }) => text === 'while it is away')
        .length === 1,
    { landed: landed[ box ], shown, waits },
  );

  await open();
  await double(middle((await settled()).parts[ box ]));
  await type(' x');
  const says = await hand.js(async (of) => {
    const lock = await navigator.locks.query();

    return lock.held.filter(({ name }) => name.endsWith(of)).length;
  }, `canvas/map/part/${ box }`);
  check('the line is held for this window alone', says === 1, says);
  await tap('Escape');
  await settled();
  const free = await hand.js(
    async () => (await navigator.locks.query()).held.length,
  );
  check('and free once he left it', free === 0, free);
};

try {
  await { lost, meanwhile, old }[ part ]();
} finally {
  await room.close();
}
room.tally(`canvas-typed ${ part }`);
