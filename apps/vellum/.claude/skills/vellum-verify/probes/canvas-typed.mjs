/**
 * The words he types in a part: `node canvas-typed.mjs <port> old|meanwhile|lost|refused`. `old`: each kind reworded by a double press and by
 * keys. `meanwhile`: an agent rewords, moves or deletes the part under his words. `lost`: a reload, a dead server, a second window. `refused`: words
 * that the server takes not, since an agent was at the part before they got there.
 * In its own temp folder. Exit 1 on a miss.
 */
import { middle, near, openHandRoom } from './hand-room.mjs';

const port = Number(process.argv[ 2 ]);
const part = process.argv[ 3 ];
if (!port || ![ 'lost', 'meanwhile', 'old', 'refused' ].includes(part)) {
  console.error('canvas-typed: <port> old|meanwhile|lost|refused');
  process.exit(2);
}
const room = await openHandRoom(port, `typed-${ part }`);
const { check, edit, filed, hand, hisEdits, id, kill, open, rest, serve } =
  room;
const { look, settled } = room;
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
        ?.click(),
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
  await tap('t');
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
    'the section he draws in is deleted under his words: the text lands on the desk where he sees it',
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
  // only a text opens its line by itself now; a circle half typed on an older page is still his
  await tap('t');
  await hand.drag([ 1000, 600 ], [ 1160, 640 ]);
  await type('half a w');
  const was = await line();
  await rest(200);
  await room.asOldDraft({ kind: 'circle' });
  await open();
  const back = await until(line, (is) => is !== null);
  check(
    'a reload with a new shape half typed: the shape and its words are back in the line, with no edit yet',
    back?.text === 'half a w' &&
      back.isFocus &&
      near(back.rect.slice(0, 2), was.rect.slice(0, 2), 3) &&
      hisEdits() === 0,
    { back, was },
  );
  await type('ord');
  await tap('Escape');
  await settled();
  const made = Object.entries(await filed()).filter(
    ([ , { text }]) => text === 'half a word',
  );
  check(
    'and it is one circle once he leaves the line',
    made.length === 1 && made[ 0 ][ 0 ].startsWith('c'),
    made,
  );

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
  await tap('t');
  await hand.drag([ 1000, 400 ], [ 1120, 440 ]);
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

  // the words are in the browser, and there is no room for the edit they become
  const wordsOf = async (one) => (await filed())[ one ].text;
  const before = await wordsOf(box);
  await open();
  await double(middle((await settled()).parts[ box ]));
  await type(', and no room');
  await rest(300);
  await hand.js(() => {
    let count = 0;

    for (let size = 1 << 20; size > 0;)
      try {
        localStorage.setItem(`fill${ count }`, 'x'.repeat(size));
        count += 1;
      } catch {
        size >>= 1;
      }
  });
  await kill();
  await tap('Escape');
  await rest(1500);
  const full = await hand.js(() => ({
    isShut: document.querySelector('[data-typed]') === null,
    says:   document.querySelector('[data-notices]').innerText,
  }));
  room.ab('open', 'about:blank');
  await serve();
  await open();
  const still = await until(line, (is) => is !== null);
  await hand.js(() => {
    for (const name of Object.keys(localStorage))
      if (name.startsWith('fill')) localStorage.removeItem(name);
  });
  await tap('Escape');
  await settled();
  check(
    'a browser with no room and the server away: he is told to leave the page open, a closed page has the words in their line, and they land once',
    full.isShut &&
      full.says.includes('leave this page open') &&
      !full.says.includes('kept, and it goes') &&
      still?.text === `${ before }, and no room` &&
      (await wordsOf(box)) === `${ before }, and no room`,
    { before, full, is: await wordsOf(box), still },
  );

  // words of an older build beside the ones in the line
  const first = await wordsOf(box);
  await double(middle((await settled()).parts[ box ]));
  await type(', first');
  await hand.js(() => {
    const all = JSON.parse(localStorage.getItem('unsaved-parts'));

    for (const draft of Object.values(all))
      draft.beside = { ...draft, key: 'other', text: 'the other words' };

    localStorage.setItem('unsaved-parts', JSON.stringify(all));
  });
  await open();
  const both = await hand.js(
    () => document.querySelector('[data-beside]')?.innerText ?? '',
  );
  await tap('Escape');
  const other = await until(line, (is) => is?.text === 'the other words');
  const saved = await until(
    () => wordsOf(box),
    (is) => is !== first,
  );
  await pressIn('keep mine');
  const last = await until(
    () => wordsOf(box),
    (is) => is === 'the other words',
  );
  check(
    'two texts for one part: the other one stands under the line, and is in it once the first is saved; each lands by his key alone',
    both.includes('the other words') &&
      saved === `${ first }, first` &&
      other?.text === 'the other words' &&
      other.asks.includes('changed while you typed') &&
      last === 'the other words',
    { both, last, other, saved },
  );
};

const refused = async () => {
  const [ box, circle, text, shop ] = [
    'where you are now',
    'it goes well',
    'some words to be selected',
    'the shop',
  ].map(id);
  const notices = () =>
    hand.js(() => document.querySelector('[data-notices]').innerText);
  const withWords = async (words) =>
    Object.entries(await filed()).filter(([ , one ]) => one.text === words);
  /** he writes while nothing of his gets out, an agent is first, then it goes */
  const late = async (write, agent) => {
    room.ab('network', 'route', '**/edit', '--abort');
    await write();
    await rest(300);

    for (const one of agent) {
      const said = JSON.stringify(await edit(one));
      // he had it last: the agent reads it and goes on by the mark it is told
      const { saw } = /now it is \w+~(?<saw>\w+)/u.exec(said)?.groups ?? {};
      if (saw) await edit({ ...one, saw });
    }
    room.ab('network', 'unroute', '**/edit');
  };
  const asked = () => until(line, (is) => is !== null && is.asks !== '');
  const reword = async (one, words) => {
    await double(middle((await open()).parts[ one ]));
    await until(line, (is) => is !== null);
    await type(words);
    await tap('Escape');
  };

  await late(() => reword(box, ', mine'), [{ does: 'delete', part: box }]);
  const gone = await asked();
  const said = await notices();
  await open();
  const again = await asked();
  await pressIn('put them into a new one');
  await settled();
  check(
    'an agent deletes the part before his words get there: they stand in the line again, with no key of his taken, a reload too, and go into a new one',
    gone?.text === 'where you are now, mine' &&
      gone.asks.includes('was deleted') &&
      // his next key may be for something else
      !gone.isFocus &&
      !said.includes('not done') &&
      again?.text === gone.text &&
      (await withWords('where you are now, mine')).length === 1 &&
      (await line()) === null,
    { again, gone, said },
  );

  for (const [ press, wanted ] of [
    [ 'take those', 'the agent’s' ],
    [ 'keep mine', 'the agent’s, mine too' ],
  ]) {
    const words = press === 'take those' ? 'the agent’s' : 'other';
    await late(
      () => reword(circle, ', mine too'),
      [{ does: 'change', part: circle, set: { text: words } }],
    );
    const is = await asked();
    const between = (await filed())[ circle ].text;
    await pressIn(press);
    await settled();
    const left = (await filed())[ circle ].text;
    check(
      `an agent rewords it before his words get there: hers stand, he is asked, and «${ press }» does so`,
      between === words &&
        is?.asks.includes(words) &&
        left === wanted &&
        (await line()) === null,
      { between, is, left },
    );
  }

  const [[ mine ]] = await withWords('where you are now, mine');
  // two edits of his on one part, and he is at another line as they come back
  await late(async () => {
    await reword(text, ' one');
    await double(middle((await look()).parts[ text ]));
    await until(line, (is) => is !== null);
    await type(' two');
    await tap('Escape');
    await rest(200);
    await double(middle((await look()).parts[ mine ]));
    await until(line, (is) => is !== null);
    await type(' and I');
  }, [{ does: 'change', part: text, set: { text: 'by clio' } }]);
  const waits = await until(notices, (is) => is.includes('not saved yet'));
  const busy = await line();
  await type(' go on');
  await tap('Escape');
  const last = await asked();
  await pressIn('keep mine');
  await settled();
  check(
    'while he writes in another line they wait, and say so; his last words come, once, and the other line has all of its own',
    waits.includes('not saved yet') &&
      busy?.text === 'where you are now, mine and I' &&
      last?.text === 'some words to be selected one two' &&
      last.asks.includes('by clio') &&
      (await line()) === null &&
      (await filed())[ text ].text === 'some words to be selected one two' &&
      (await filed())[ mine ].text === 'where you are now, mine and I go on',
    { busy, last, waits },
  );

  await late(async () => {
    const { parts } = await open();
    const at = [ parts[ shop ][ 0 ] + 12, parts[ shop ][ 1 ] + parts[ shop ][ 3 ] - 12 ];
    await tap('t');
    await hand.drag(at, [ at[ 0 ] + 140, at[ 1 ] + 40 ]);
    await type('homeless');
    await tap('Escape');
  }, [{ does: 'delete', part: shop }]);
  const homeless = await asked();
  await pressIn('try again');
  await settled();
  const landed = await withWords('homeless');
  check(
    'the section of a new shape goes before it gets there: its words come back, and «try again» puts it on the desk',
    homeless?.text === 'homeless' &&
      homeless.asks.includes('not saved') &&
      landed.length === 1 &&
      landed[ 0 ][ 1 ].in === undefined,
    { homeless, landed },
  );

  // his second words, still in the line, were built on ones that are refused
  await late(async () => {
    await reword(circle, ' b');
    await double(middle((await look()).parts[ circle ]));
    await until(line, (is) => is !== null);
    await type(' c');
  }, [{ does: 'change', part: circle, set: { text: 'x' } }]);
  const over = await asked();
  await pressIn('keep mine');
  await settled();
  await rest(1300);
  const older = await line();
  check(
    'he goes on in words that are refused meanwhile: once the newer ones are kept the older never come back',
    over?.asks.includes('«x»') &&
      older === null &&
      (await filed())[ circle ].text === 'the agent’s, mine too b c',
    { older, over, text: (await filed())[ circle ].text },
  );

  // a space more and Esc is no word on what becomes of the refused ones
  await late(async () => {
    await reword(circle, ' d');
    await double(middle((await look()).parts[ circle ]));
    await until(line, (is) => is !== null);
  }, [{ does: 'change', part: circle, set: { text: 'y' } }]);
  await type(' ');
  await asked();
  await tap('Escape');
  const kept = await asked();
  await pressIn('keep mine');
  await settled();
  check(
    'a space typed after refused words and Esc: they come back, and he is asked',
    kept?.text === 'the agent’s, mine too b c d' &&
      (await filed())[ circle ].text === kept.text,
    kept,
  );
  await late(async () => {
    await reword(circle, 'x');
    await double(middle((await look()).parts[ circle ]));
    await until(line, (is) => is !== null);
    await tap('Backspace');
    await tap('Escape');
  }, [{ does: 'change', part: circle, set: { text: 'z' } }]);
  await rest(1300);
  check(
    'he typed back what stood there while an agent reworded it: hers stands, and no line opens',
    (await line()) === null && (await filed())[ circle ].text === 'z',
    await line(),
  );

  const empty = async () => {
    await until(line, (is) => is !== null);
    await hand.js(() =>
      document.querySelector('[data-typed] textarea').select(),
    );
    await tap('Backspace');
  };
  await late(async () => {
    await double(middle((await open()).parts[ text ]));
    await empty();
    await tap('Escape');
  }, [{ does: 'change', part: text, set: { text: 'new by clio' } }]);
  const told = await until(notices, (is) => is.includes('not done'));
  check(
    'he empties a text that an agent reworded: her words stay, and it is said',
    told.includes('now it says «new by clio»') &&
      (await filed())[ text ]?.text === 'new by clio',
    told,
  );

  // he empties a text and goes Back with its line open
  const now = await open();
  await hand.js(() => {
    history.pushState(null, '', '/canvases');
    window.dispatchEvent(new PopStateEvent('popstate'));
    history.pushState(null, '', '/canvas/map');
    window.dispatchEvent(new PopStateEvent('popstate'));
  });
  await settled();
  await double(middle(now.parts[ text ]));
  await empty();
  await hand.js(() => history.back());
  await rest(600);
  const path = await hand.js(() => location.pathname);
  check(
    'he empties a text and presses Back: the text goes, and he is where Back leads',
    path !== '/canvas/map' && (await filed())[ text ] === undefined,
    path,
  );
};

try {
  await { lost, meanwhile, old, refused }[ part ]();
} finally {
  await room.close();
}
room.tally(`canvas-typed ${ part }`);
