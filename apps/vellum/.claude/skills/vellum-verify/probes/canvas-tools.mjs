/**
 * What he draws with the tools: `node canvas-tools.mjs <port> first|spot|row|down|strays|held|over|looks [folder for pictures]`. `first`: an empty drawing, each shape by mouse and
 * by keys, one edit each, and one ⌘Z each. `spot`: a shape begins under his mouse and ends there, at three zooms, small ones too, and an agent's part does not jump in his hand. `row`: several in a row with one tool, and words by a double press. `down`: `v` or its button right after a shape, and nothing is picked. `strays`: what comes while a tool is on, and makes no part; `held`: a key held down as a line opens, and a hand that shakes as a level closes; `over`: on a comment's mark, on a board that runs, under a pinch. `looks`: the toolbar at four
 * widths, light and dark. In its own temp folder. Exit 1 on a miss.
 */
import { near, openHandRoom } from './hand-room.mjs';

const port = Number(process.argv[ 2 ]);
const [ , , , part, shots ] = process.argv;
if (
  !port ||
  ![ 'down', 'first', 'held', 'looks', 'over', 'row', 'spot', 'strays' ].includes(
    part,
  )
) {
  console.error(
    'canvas-tools: <port> first|spot|row|down|strays|held|over|looks',
  );
  process.exit(2);
}
const room = await openHandRoom(
  port,
  `tools-${ part }`,
  part === 'first' || part === 'spot' ? null : undefined,
);
const {
  ab,
  check,
  edit,
  filed,
  hand,
  hisEdits,
  id,
  look,
  open,
  rest,
  settled,
} = room;
const COMMAND = 4;
const tap = async (key, modifiers = 0) => {
  await hand.key('keyDown', key, modifiers);
  await hand.key('keyUp', key, modifiers);
  await hand.frame();
};
const isOn = () =>
  hand.js(() =>
    [ ...document.querySelectorAll('[role=toolbar] button') ]
      .filter(
        (one) =>
          one.offsetParent !== null &&
          one.getAttribute('aria-pressed') === 'true',
      )
      .map((one) => one.getAttribute('aria-label'))
      .join(),
  );
const says = () =>
  hand.js(() =>
    [ ...document.querySelectorAll('.drawing > output') ]
      .map((one) => one.innerText)
      .join(),
  );
const drawnNow = () =>
  hand.js(() => {
    const one = document.querySelector('[data-drawn-shape]');
    if (!one) return null;
    const { height, width, x, y } = one.getBoundingClientRect();

    return [ x, y, width, height ];
  });
const TOOLS = [
  [ 'box', 'r', 'b' ],
  [ 'circle', 'o', 'c' ],
  [ 'section', 's', 's' ],
  [ 'text', 't', 't' ],
];
/** the line of the new shape is open: his words, and Esc keeps them */
const say = async (words) => {
  if (words) await hand.type(words);
  await tap('Escape');
};
const newIn = (was, is) => Object.keys(is).filter((one) => !(one in was));

const first = async () => {
  await open();
  const bare = await hand.js(() => ({
    says:  document.querySelector('.drawing').innerText,
    tools: document.querySelectorAll('[role=toolbar] button').length,
  }));
  check(
    'an empty drawing says that nothing is drawn yet, and the tools are there',
    bare.says.includes('nothing is drawn here yet') && bare.tools > 0,
    bare,
  );
  await tap('?', 8);
  const rows = await hand.js(() =>
    [ ...document.querySelectorAll('[data-keys] section') ]
      .filter((one) => one.querySelector('h2').textContent === 'draw')
      .map((one) => ({
        isSeen: one.getBoundingClientRect().bottom < innerHeight,
        keys:   [ ...one.querySelectorAll('dt') ].map((key) => key.textContent),
      })),
  );
  const isListed = () =>
    hand.js(() => document.querySelector('[data-keys]') !== null);
  const [ x, y ] = await hand.js(() => {
    const { bottom, left } = document
      .querySelector('[data-keys]')
      .getBoundingClientRect();

    return [ left + 60, bottom - 20 ];
  });
  await hand.down([ x, y ]);
  await hand.up();
  const isStill = await isListed();
  await hand.down([ 1300, 500 ]);
  await hand.up();
  await hand.frame();
  check(
    'a press in the list leaves it open, and one on the drawing puts it away',
    isStill && !(await isListed()),
    isStill,
  );
  check(
    '«?» names the letter of each tool, in sight with no scroll',
    rows.length === 1 &&
      rows[ 0 ].isSeen &&
      rows[ 0 ].keys.join('').startsWith('vhrosalt'),
    rows,
  );
  let at = [ 300, 200 ];

  for (const [ name, letter, sign ] of TOOLS) {
    const was = await filed();
    const [ count, view ] = [ hisEdits(), (await look()).view ];
    await tap(letter);
    const on = await isOn();
    await hand.down(at);
    await hand.go([ at[ 0 ] + 203, at[ 1 ] + 122 ]);
    const mid = await drawnNow();
    await hand.up();
    if (name === 'text') await say('a text');
    const isLined = await hand.js(
      () => document.querySelector('[data-typed]') !== null,
    );
    const after = await settled();
    const is = await filed();
    const [ made, ...more ] = newIn(was, is);
    check(
      `${ name }: a drag draws it where the pen went, one edit, picked, the view still${ name === 'text' ? ' and the tool put down' : ', no line for words, and the tool still on' }`,
      on === name &&
        more.length === 0 &&
        made?.startsWith(sign) &&
        near(mid, [ ...at, 203, 122 ], 1) &&
        // a text is as high as its lines
        near(after.parts[ made ], [ ...at, 203, name === 'text' ? 40 : 122 ], 1) &&
        !isLined &&
        is[ made ].text === (name === 'text' ? 'a text' : '') &&
        after.view === view &&
        after.path === `/${ made }` &&
        hisEdits() === count + 1 &&
        (await isOn()) === (name === 'text' ? 'select' : name),
      { after, isLined, is: is[ made ], made, mid, more, on, view },
    );
    at = [ at[ 0 ] + 260, at[ 1 ] ];
  }

  for (const [ name, letter, sign ] of TOOLS) {
    const was = await filed();
    const count = hisEdits();
    await tap(letter);
    await tap('Enter');
    if (name === 'text') await say('keys text');
    // the tool is put down, and what he made stays picked
    else await tap('Escape');
    const after = await settled();
    const is = await filed();
    const [ made, ...more ] = newIn(was, is);
    const [ x, y, w, h ] = after.parts[ made ] ?? [ 0, 0, 0, 0 ];
    const covered = Object.entries(after.parts).filter(
      ([ one, [ left, top, wide, high ]]) =>
        one !== made &&
        // drawn while a section is picked it goes into it
        one !== is[ made ]?.in &&
        x < left + wide &&
        left < x + w &&
        y < top + high &&
        top < y + h,
    );
    check(
      `${ name } by keys: one in sight that covers nothing, one edit, picked`,
      more.length === 0 &&
        made?.startsWith(sign) &&
        covered.length === 0 &&
        x > 0 &&
        y > 0 &&
        x + w < 1440 &&
        y + h < 900 &&
        after.path === `/${ made }` &&
        hisEdits() === count + 1,
      { after, covered, made, more },
    );
  }
  const [ many, edits ] = [ Object.keys(await filed()).length, hisEdits() ];
  await tap('t');
  await tap('Enter');
  await say('');
  await settled();
  check(
    'a text left with no words was never there',
    Object.keys(await filed()).length === many && hisEdits() === edits,
  );
  const counts = [];

  for (let left = 8; left > 0; left -= 1) {
    await tap('z', COMMAND);
    const now = await settled();
    counts.push([ Object.keys(await filed()).length, now.path ]);
  }
  const end = await hand.js(() => document.querySelector('main').innerText);
  check(
    'one ⌘Z each takes a shape back whole, and what is gone is picked no more',
    counts.map(([ count ]) => count).join() === '7,6,5,4,3,2,1,0' &&
      !end.includes('there is no'),
    { counts, end },
  );
};

/** three in a row with one tool, and his words by a double press on what stands, with that tool still on */
const row = async () => {
  await open();
  const twice = async (at) => {
    await hand.down(at);
    await hand.up();
    await rest(80);
    await hand.down(at, 2);
    await hand.up(2);
    await hand.frame();
  };
  const isLined = () =>
    hand.js(() => document.querySelector('[data-typed]') !== null);

  for (const [ index, [ name, letter ]] of TOOLS.slice(0, 3).entries()) {
    const was = await filed();
    const lined = [];
    await tap(letter);

    for (let one = 0; one < 3; one += 1) {
      const at = [ 760 + one * 150, 150 + index * 170 ];
      await hand.down(at);
      await hand.go([ at[ 0 ] + 90, at[ 1 ] + 70 ]);
      await hand.up();
      lined.push(await isLined());
    }
    const on = await isOn();
    const { parts } = await settled();
    const is = await filed();
    const made = newIn(was, is);
    check(
      `three of the ${ name } in a row: three parts, no line opened, the tool still on`,
      made.length === 3 && !lined.includes(true) && on === name,
      { lined, made, on },
    );
    // the first section lies on a part of the drawing
    const one = made[ name === 'section' ? 1 : 0 ];
    const [ x, y, w, h ] = parts[ one ];
    // the room of a section, where nothing stands in it
    const at =
      name === 'section' ? [ x + 14, y + h - 10 ] : [ x + w / 2, y + h / 2 ];
    await twice(at);
    const isOpen = await isLined();
    await say(`my ${ name }`);
    await settled();
    const then = await filed();
    check(
      `a double press on it with the ${ name } on opens its words and draws nothing`,
      isOpen && newIn(is, then).length === 0 && then[ one ].text === `my ${ name }`,
      { isOpen, more: newIn(is, then), text: then[ one ].text },
    );
  }

  for (const [ tool, letter ] of [
    [ 'arrow', 'a' ],
    [ 'line', 'l' ],
  ]) {
    await open();
    const was = await filed();
    const lined = [];
    const { parts } = await settled();
    const of = (words) => parts[ id(words) ];
    const at = ([ x, y, w, h ]) => [ x + w / 2, y + h / 2 ];
    await tap(letter);

    for (const [ from, to ] of [
      [ 'it goes well', 'some words to be selected' ],
      [ 'the list', 'where you are now' ],
      [ 'it goes well', 'the cart' ],
    ]) {
      await hand.down(at(of(from)));
      await hand.go(at(of(to)));
      await hand.up();
      lined.push(await isLined());
    }
    const on = await isOn();
    await settled();
    const is = await filed();
    const made = newIn(was, is);
    await twice(
      await hand.js((one) => {
        const path = document.querySelector(
          `.react-flow__edge[data-id="${ one }"] path`,
        );
        const { x, y } = path
          .getPointAtLength(path.getTotalLength() / 2)
          .matrixTransform(path.getScreenCTM());

        return [ x, y ];
      }, made[ 0 ]),
    );
    const isOpen = await isLined();
    await say('said on it');
    await settled();
    const then = await filed();
    check(
      `three of the ${ tool } in a row, no line opened and the tool still on; a double press on one opens its words and draws nothing`,
      made.length === 3 &&
        !lined.includes(true) &&
        on === tool &&
        isOpen &&
        newIn(is, then).length === 0 &&
        // the one that lies on top there, maybe an older one
        Object.keys(then).filter((one) => then[ one ].text !== is[ one ].text)
          .length === 1,
      { isOpen, lined, made, more: newIn(is, then), on },
    );
  }

  const was = await filed();
  await tap('r');
  await twice([ 120, 760 ]);
  const { parts } = await settled();
  const one = newIn(was, await filed());
  check(
    'a double press on the bare desk makes one box, not two',
    one.length === 1 && !(await isLined()),
    one,
  );
  const [ x, y, w, h ] = parts[ one[ 0 ] ];
  await rest(500);
  await hand.down([ x + w / 2, y + h / 2 ]);
  await hand.up();
  const told = await says();
  await settled();
  check(
    'one press on a box draws nothing over it, and says how to',
    newIn(was, await filed()).length === 1 && told.includes('drag to draw'),
    told,
  );
  const others = [ 'the shop', 'page' ].map((words) => parts[ id(words) ]);
  const saidOf = [];

  for (const [ left, top, wide, high ] of others) {
    await rest(600);
    await hand.down([ left + wide / 2, top + high - 8 ]);
    await hand.up();
    saidOf.push(await says());
  }
  await settled();
  check(
    'nor in the room of a section, nor on a design board',
    newIn(was, await filed()).length === 1 &&
      saidOf.every((said) => said.includes('drag to draw')) &&
      !saidOf[ 1 ].includes('write'),
    saidOf,
  );
  await tap('t');
  await hand.down([ x + w / 2, y + h / 2 ]);
  await hand.up();
  await rest(150);
  await say('by the text tool');
  await settled();
  const now = await filed();
  check(
    'the text tool pressed on a box writes in that box',
    now[ one[ 0 ] ].text === 'by the text tool' && newIn(was, now).length === 1,
    now[ one[ 0 ] ],
  );
};

/** `v` right after he drew: the tool goes, and what he drew is picked no more */
const down = async () => {
  const picked = () =>
    hand.js(() => ({
      bars: document.querySelectorAll('[data-panel], [data-handle], [data-end]')
        .length,
      lit: document.querySelectorAll('.react-flow__node [data-selected]')
        .length,
      path: location.pathname.replace('/canvas/map', ''),
    }));
  const isNone = ({ bars, lit, path }) =>
    bars === 0 && lit === 0 && path === '';
  const press = async (at) => {
    await hand.down(at);
    await hand.up();
    await hand.frame();
  };
  const select = () =>
    hand.js(() => {
      [ ...document.querySelectorAll('[role=toolbar] button') ]
        .find(
          (one) =>
            one.offsetParent !== null &&
            one.getAttribute('aria-label') === 'select',
        )
        .click();
    });
  const bare = [ 1000, 600 ];
  /** the server's answers come so many ms later */
  const late = async (latency) => {
    await hand.send('Network.enable');
    await hand.send('Network.emulateNetworkConditions', {
      downloadThroughput: -1,
      latency,
      offline:            false,
      uploadThroughput:   -1,
    });
  };
  const drawBox = async () => {
    await tap('r');
    await hand.down(bare);
    await hand.go([ bare[ 0 ] + 160, bare[ 1 ] + 90 ]);
    await hand.up();
  };

  for (const [ name, letter ] of [ ...TOOLS, [ 'arrow', 'a' ], [ 'line', 'l' ]]) {
    const misses = [];

    for (const [ how, isSaved, putDown ] of [
      [ 'v at once', false, () => tap('v') ],
      [ 'v once it is saved', true, () => tap('v') ],
      [ 'the button', true, select ],
    ]) {
      const { parts, view } = await open();
      const was = await filed();
      const [ from, to ] =
        name === 'arrow' || name === 'line'
          ? [ 'it goes well', 'some words to be selected' ].map((words) => {
              const [ x, y, w, h ] = parts[ id(words) ];

              return [ x + w / 2, y + h / 2 ];
            })
          : [ bare, [ bare[ 0 ] + 160, bare[ 1 ] + 90 ]];
      if (!isSaved) await late(700);
      await tap(letter);
      await hand.down(from);
      await hand.go(to);
      await hand.up();
      if (name === 'text') {
        await hand.type('verve');
        await tap('Escape');
      }
      if (isSaved) await settled();
      // it is picked, or its number is still on the way
      const isReady = isSaved
        ? (await picked()).path !== ''
        : (await look()).unsent > 0;
      await putDown();
      const seen = [ await picked() ];
      if (!isSaved) await late(0);
      const after = await settled();
      // its number comes from the server a moment later
      await rest(isSaved ? 100 : 900);
      seen.push(await picked());
      const is = await filed();
      const [ made, ...more ] = newIn(was, is);
      const isKept = name !== 'text' || is[ made ]?.text === 'verve';
      let isPicked = true;
      if (name !== 'arrow' && name !== 'line') {
        await press([ bare[ 0 ] + 40, bare[ 1 ] + 12 ]);
        await settled();
        const { bars, path } = await picked();
        isPicked = path === `/${ made }` && bars > 0;
        await tap('Escape');
      }
      await tap('z', COMMAND);
      await settled();
      const isBack = newIn(was, await filed()).length === 0;
      if (
        !isReady ||
        !seen.every(isNone) ||
        more.length > 0 ||
        !made ||
        !isKept ||
        !isPicked ||
        !isBack ||
        after.view !== view ||
        (await isOn()) !== 'select'
      )
        misses.push([
          how,
          {
            isBack,
            isKept,
            isPicked,
            isReady,
            made,
            more,
            on: await isOn(),
            seen,
          },
        ]);
    }
    check(
      `${ name }: v right after it, at once or once it is saved, or the button, puts the tool down and picks nothing; the next press picks it, and ⌘Z takes it back`,
      misses.length === 0,
      misses,
    );
  }

  const { parts } = await open();
  const [ x, y, w, h ] = parts[ id('where you are now') ];
  const you = [ x + w / 2, y + h / 2 ];
  await press(you);
  await settled();
  await tap('v');
  const byHand = await picked();
  await tap('Escape');
  await drawBox();
  const { path } = await settled();
  await tap('Escape');
  const byEsc = await picked();
  await press([ bare[ 0 ] + 80, bare[ 1 ] + 45 ]);
  await settled();
  await tap('v');
  const pressed = await picked();
  check(
    'a part he picked by hand stays picked with v, the new one too once he pressed it; esc alone keeps the new one picked',
    byHand.path === `/${ id('where you are now') }` &&
      byHand.bars > 0 &&
      path !== '' &&
      byEsc.path === path &&
      byEsc.bars > 0 &&
      pressed.path === path &&
      pressed.bars > 0,
    { byEsc, byHand, path, pressed },
  );

  const kept = [];

  for (const words of [
    [ 'where you are now' ],
    [ 'where you are now', 'it goes well' ],
  ]) {
    await open();
    await late(1500);
    await drawBox();
    await tap('Escape');

    for (const it of words) {
      const [ left, top, wide, high ] = parts[ id(it) ];
      const at = [ left + wide / 2, top + high / 2 ];
      const modifiers = words.length > 1 ? 8 : 0;
      await hand.mouse('mousePressed', at, { modifiers });
      await hand.mouse('mouseReleased', at, { modifiers });
      await hand.frame();
    }
    const isPending = (await look()).unsent > 0;
    await tap('v');
    const lits = [ (await picked()).lit ];
    await late(0);
    await settled();
    await rest(1700);
    lits.push((await picked()).lit);
    kept.push({
      isPending,
      isRight: lits.every((lit) => lit === words.length),
      lits,
    });
  }
  check(
    'one or two parts picked by hand while the new shape is on its way stay picked with v, and once it is there',
    kept.every(({ isPending, isRight }) => isPending && isRight),
    kept,
  );
};

const strays = async () => {
  const free = [ 1100, 640 ];
  await open();
  const was = await filed();
  const isSame = async (name, more = {}) => {
    await rest(150);
    const is = await filed();
    check(name, newIn(was, is).length === 0 && !more.miss, {
      made: newIn(was, is),
      ...more,
    });
  };

  await tap('r');
  await hand.down(free);
  await hand.go([ 1200, 700 ]);
  await tap('Escape');
  const [ gone, kept ] = [ await drawnNow(), await isOn() ];
  await hand.go([ 1230, 720 ]);
  await hand.up();
  await isSame('Esc drops the shape under the pen, and the tool stays', {
    gone,
    kept,
    miss: gone !== null || kept !== 'box',
  });
  await tap('Escape');
  check('Esc once more puts the tool down', (await isOn()) === 'select');

  await tap('o');
  const before = await look();
  await hand.js(
    ([ x, y ]) =>
      document.elementFromPoint(x, y).dispatchEvent(
        new WheelEvent('wheel', {
          bubbles:    true,
          cancelable: true,
          clientX:    x,
          clientY:    y,
          deltaY:     60,
        }),
      ),
    free,
  );
  await tap('+');
  const later = await settled();
  await isSame('a wheel and a zoom with a tool on move the view alone', {
    miss: before.view === later.view || (await isOn()) !== 'circle',
  });
  await tap('f');
  await tap('s');
  check('another letter is another tool', (await isOn()) === 'section');
  await tap('c');
  check(
    'c is the comment pointer, and the tool is put down',
    (await isOn()) === 'comment',
  );
  await tap('r');
  check('and a tool ends the pointer', (await isOn()) === 'box');
  await isSame('none of these keys makes a part');

  await settled();
  await hand.down(free);
  await hand.go([ 1200, 700 ]);
  await hand.js(() => window.dispatchEvent(new Event('blur')));
  await hand.up();
  await isSame('the window left under his pen drops the shape');

  const now = await settled();
  const store = now.parts[ id('the store') ];
  await hand.down([ store[ 0 ] + store[ 2 ] / 2, store[ 1 ] + store[ 3 ] / 2 ]);
  await hand.go([ store[ 0 ] + store[ 2 ] + 40, store[ 1 ] + store[ 3 ] + 40 ]);
  await hand.up();
  const told = await says();
  await isSame('a closed level takes nothing, and that is said', {
    miss: !told.includes('is closed and takes nothing'),
    told,
  });

  // a box is no arrow, whatever it is drawn over
  await tap('r');
  const [ you, ok ] = [ 'where you are now', 'it goes well' ].map(
    (words) => now.parts[ id(words) ],
  );
  await hand.down([ you[ 0 ] + 20, you[ 1 ] + 10 ]);
  await hand.go([ ok[ 0 ] + 20, ok[ 1 ] + 20 ]);
  const isArrowSeen = await hand.js(
    () =>
      document.querySelector('[data-drawn-arrow], [data-arrow-end]') !== null,
  );
  await tap('Escape');
  await hand.up();
  await isSame(
    'a box drawn from over one part to over another shows no arrow',
    {
      miss: isArrowSeen,
    },
  );
  await tap('Escape');

  // two quick presses on a closed level open it, and mean nothing that comes under the mouse then
  const closed = (await settled()).parts[ id('the store') ];

  for (const [ where, high ] of [
    [ 'low', closed[ 3 ] - 8 ],
    [ 'title', closed[ 3 ] / 2 ],
  ]) {
    const at = [ closed[ 0 ] + 60, closed[ 1 ] + high ];
    await hand.down(at);
    await hand.up();
    await rest(120);
    await hand.down(at, 2);
    await hand.up(2);
    await rest(300);
    const [ opened, isLined ] = [
      await look(),
      await hand.js(() => document.querySelector('[data-typed]') !== null),
    ];
    check(
      `a double press on a closed level opens it, and no line in it (${ where })`,
      id('number one') in opened.parts && !isLined,
      { isLined, parts: Object.keys(opened.parts), path: opened.path },
    );
    await tap('x');
    await settled();
    await open();
  }

  await open();
  // as his keys lead there: a link to a level opens it
  await hand.js(
    (path) => {
      history.replaceState({ isLed: true }, '', path);
      window.dispatchEvent(new PopStateEvent('popstate'));
    },
    `/canvas/map/${ id('the store') }`,
  );
  const shut = await settled();
  await tap('a');
  await hand.key('keyDown', 'Enter');
  await hand.key('keyDown', 'Enter', 0, { autoRepeat: true });
  await hand.key('keyDown', 'Enter', 0, { autoRepeat: true });
  await hand.key('keyUp', 'Enter');
  await rest(300);
  const isShut = !(id('number one') in (await look()).parts);
  const wasShut = !(id('number one') in shut.parts);
  await isSame('Enter held on a closed level with the arrow on begins one', {
    isOn: await isOn(),
    isShut,
    wasShut,
    miss: !wasShut || !isShut || (await isOn()) !== 'arrow',
  });
  await tap('Escape');
  await tap('Escape');

  // an agent moves the section he draws in: the shape goes along
  await open();
  await tap('r');
  const home = (await settled()).parts[ id('the shop') ];
  const start = [ home[ 0 ] + 8, home[ 1 ] + home[ 3 ] - 8 ];
  await hand.down(start);
  await hand.go([ start[ 0 ] + 60, start[ 1 ] + 40 ]);
  const { at: stood } = (await filed())[ id('the shop') ];
  const went = await edit({
    at:   [ stood[ 0 ] - 400, stood[ 1 ] + 300 ],
    does: 'move',
    part: id('the shop'),
  });
  await rest(400);
  await hand.up();
  await settled();
  const [ drawnAlong ] = newIn(was, await filed());
  const along = (await filed())[ drawnAlong ];
  check(
    'an agent moves the section he draws in: the shape is still in it',
    went.is === 'saved' && along?.in === id('the shop'),
    { along, stood, went },
  );
  await tap('z', COMMAND);
  await settled();
  await tap('r');

  // the section he draws in goes away under his pen
  const shop = (await settled()).parts[ id('the shop') ];
  const spot = [ shop[ 0 ] + 8, shop[ 1 ] + shop[ 3 ] - 8 ];
  await hand.down(spot);
  await hand.go([ spot[ 0 ] + 60, spot[ 1 ] + 40 ]);
  const into = await hand.js(
    () => document.querySelector('[data-into]') !== null,
  );
  await edit({ does: 'delete', part: id('the shop') });
  await rest(300);
  await hand.up();
  await settled();
  const is = await filed();
  const made = newIn(was, is);
  check(
    'the section he draws in is deleted under his pen: the shape goes with it',
    into && made.length === 0,
    { into, made: made.map((one) => is[ one ]) },
  );
};

const held = async () => {
  const ENTER = { text: '\r', windowsVirtualKeyCode: 13 };
  const line = () =>
    hand.js(
      () => document.querySelector('[data-typed] textarea')?.value ?? null,
    );
  /** down once, and four times more as it is held */
  const holdEnter = async () => {
    await hand.key('keyDown', 'Enter', 0, ENTER);

    for (let one = 0; one < 4; one += 1) {
      await rest(40);
      await hand.key('keyDown', 'Enter', 0, { ...ENTER, autoRepeat: true });
    }
    await hand.key('keyUp', 'Enter');
    await hand.frame();
  };
  await open();
  await tap('r');
  const before = await filed();
  await holdEnter();
  await settled();
  const inRow = [ await line(), newIn(before, await filed()).length ];
  await tap('Escape');
  check(
    'Enter held with the box on puts one box there, and opens no line',
    inRow.join() === ',1',
    inRow,
  );
  await tap('t');
  await holdEnter();
  const placed = await line();
  await holdEnter();
  const inLine = await line();
  await tap('Escape');
  await settled();
  await open(`/${ id('the list') }`);
  await holdEnter();
  const old = await line();
  await tap('Escape');
  check(
    'Enter held as it opens a line writes nothing into it, in a new shape and an old one; held in the line it writes as many lines as ever',
    placed === '' && inLine === '\n'.repeat(5) && old === 'the list',
    { inLine, old, placed },
  );

  // the key that closes a level is pressed twice, and the hand shakes at the second
  const all = { closed: [], opened: [] };

  for (const shake of [ 0, 2, 30 ]) {
    await open();
    const whole = (await settled()).view;
    const enter = async () => {
      const [ x, y, w, h ] = (await settled()).parts[ id('the store') ];
      await hand.down([ x + w / 2, y + h / 2 ]);
      await hand.up();
      await settled();
    };
    const fold = () =>
      hand.js(() => {
        const { height, width, x, y } = document
          .querySelector('[data-fold]')
          .getBoundingClientRect();

        return [ x + width / 2, y + height / 2 ];
      });
    await enter();
    const at = await fold();
    await hand.down(at);
    await hand.up();
    await rest(60);
    await hand.down(at, 2);
    if (shake > 0) await hand.go([ at[ 0 ] + shake, at[ 1 ] ], 2);
    await hand.up(2);
    await settled();
    await enter();
    all.opened.push(id('number one') in (await look()).parts);
    await hand.down(await fold());
    await hand.up();
    all.closed.push((await settled()).view === whole);
  }
  check(
    'a level closed by two quick presses, the second with a shake of 2 px: the next one that closes brings the whole back, and so after a frame of 30 px, which moves no view',
    all.opened.every(Boolean) && all.closed.join() === 'true,true,true',
    all,
  );
};

const over = async () => {
  await room.call('/map/comments', {
    by:     'dima',
    writes: [
      {
        id:   'said',
        kind: 'open',
        spot: { part: id('it goes well') },
        text: 'and here?',
      },
    ],
  });
  const board = Object.keys(room.made).find((one) => one.startsWith('d'));
  const was = await filed();
  const isNone = async (name, more) => {
    await rest(250);
    const is = await filed();
    const lined = await hand.js(
      () => document.querySelector('[data-typed]') !== null,
    );
    check(name, newIn(was, is).length === 0 && !lined && !more.miss, {
      lined,
      made: newIn(was, is),
      ...more,
    });
  };
  const markAt = () =>
    hand.js(() => {
      const { height, width, x, y } = document
        .querySelector('[data-bubble]')
        .getBoundingClientRect();

      return [ x + width / 2, y + height / 2 ];
    });

  for (const [ name, letter ] of [
    [ 'box', 'r' ],
    [ 'arrow', 'a' ],
  ]) {
    await open();
    await tap(letter);
    await hand.down(await markAt());
    await hand.up();
    await rest(200);
    const { path } = await look();
    await isNone(
      `the ${ name } tool on, a press on a comment’s mark opens the comment`,
      {
        miss: !path.includes('comment'),
        path,
      },
    );

    await open(`/${ board }`);
    await tap('Enter');
    let frame = null;

    for (let tries = 0; tries < 40 && !frame; tries += 1) {
      await rest(100);
      frame = await hand.js(() => {
        const one = document.querySelector('[data-awake] iframe');
        if (!one) return null;
        const { height, width, x, y } = one.getBoundingClientRect();

        return [ x + width / 2, y + height / 2 ];
      });
    }
    await tap(letter);
    await hand.down(frame);
    await hand.go([ frame[ 0 ] + 60, frame[ 1 ] + 40 ]);
    await hand.up();
    const isUp = await hand.js(
      () => document.querySelector('[data-awake]') !== null,
    );
    await isNone(
      `the ${ name } tool on, a drag on a board that runs is the board’s`,
      {
        miss: !isUp,
      },
    );

    await open();
    await tap(letter);
    const before = await look();
    await hand.js(() => {
      const desk = document.querySelector('.react-flow__pane');

      for (let count = 0; count < 5; count += 1)
        desk.dispatchEvent(
          new WheelEvent('wheel', {
            bubbles:    true,
            cancelable: true,
            clientX:    900,
            clientY:    500,
            ctrlKey:    true,
            deltaY:     -20,
          }),
        );
    });
    const after = await settled();
    await isNone(`the ${ name } tool on, a pinch zooms and the tool stays`, {
      miss: !(after.zoom > before.zoom) || (await isOn()) !== name,
      zoom: [ before.zoom, after.zoom ],
    });
  }
};

const looks = async () => {
  // a card beside the picked part, which lies low in a narrow window
  await edit({
    does: 'change',
    part: id('where you are now'),
    set:  { description: 'what it is for, in some words. '.repeat(12) },
  });

  for (const scheme of [ 'light', 'dark' ])
    for (const wide of [ 1440, 900, 700, 390 ]) {
      ab('set', 'viewport', String(wide), '900');
      ab('set', 'media', scheme);
      await open(`/${ id('where you are now') }`);
      const isNarrow = wide < 672;
      if (isNarrow)
        await hand.js(() =>
          [ ...document.querySelectorAll('button') ]
            .find((one) => one.offsetParent && one.innerText.trim() === 'draw')
            .click(),
        );
      await rest(250);
      const seen = await hand.js(() => {
        const rectOf = (node) => {
          const { bottom, left, right, top } = node.getBoundingClientRect();

          return { bottom, left, right, top };
        };
        const bar = [ ...document.querySelectorAll('[role=toolbar]') ].find(
          (one) => one.offsetParent !== null,
        );
        const at = rectOf(bar);
        const others = [
          ...document.querySelectorAll(
            '[data-bubble], [data-about], .react-flow__panel, .slab, .key, header',
          ),
        ].filter(
          (one) => one !== bar && !one.contains(bar) && one.offsetParent,
        );

        const lightOf = (colour) => {
          const brush = Object.assign(document.createElement('canvas'), {
            height: 1,
            width:  1,
          }).getContext('2d');
          brush.fillStyle = colour;
          brush.fillRect(0, 0, 1, 1);
          const [ r, g, b ] = [ ...brush.getImageData(0, 0, 1, 1).data ].map(
            (one) => {
              const part = one / 255;

              return part <= 0.04045
                ? part / 12.92
                : ((part + 0.055) / 1.055) ** 2.4;
            },
          );

          return 0.2126 * r + 0.7152 * g + 0.0722 * b;
        };
        const contrast = [ ...bar.querySelectorAll('button:enabled') ].map(
          (one) => {
            let under = one;

            while (
              /, 0\)$|transparent/u.test(
                getComputedStyle(under).backgroundColor,
              )
            )
              under = under.parentElement;
            const [ low, high ] = [
              lightOf(getComputedStyle(one).color),
              lightOf(getComputedStyle(under).backgroundColor),
            ].toSorted((a, b) => a - b);

            return (high + 0.05) / (low + 0.05);
          },
        );

        return {
          at,
          contrast: Math.min(...contrast),
          covered:  others
            .filter((one) => {
              const it = rectOf(one);

              return (
                it.left < at.right - 1 &&
                it.right > at.left + 1 &&
                it.top < at.bottom - 1 &&
                it.bottom > at.top + 1
              );
            })
            .map((one) =>
              one.matches('[data-about], [data-about] *')
                ? 'data-about'
                : one.className,
            ),
          // what a press there would hit
          isFree: [ ...bar.querySelectorAll('button') ].every((one) => {
            const { left, top } = rectOf(one);

            return one.contains(document.elementFromPoint(left + 9, top + 9));
          }),
          names: [ ...bar.querySelectorAll('button') ].map((one) => [
            one.getAttribute('aria-label'),
            one.tabIndex,
          ]),
          wide: document.documentElement.scrollWidth,
        };
      });
      check(
        `${ scheme }, ${ wide } px: the tools lie in the window and over nothing, each with a name, a stop and a contrast of 4.5`,
        seen.at.left >= 0 &&
          seen.at.right <= wide &&
          seen.isFree &&
          seen.covered.every((one) => one.includes('data-about')) &&
          seen.wide <= wide &&
          seen.names.length >= 6 &&
          seen.contrast >= 4.5 &&
          seen.names.every(([ name, tab ]) => name && tab === 0),
        seen,
      );
      if (shots) ab('screenshot', `${ shots }/tools-${ scheme }-${ wide }.png`);
    }
};

/** where he began it, and the corner under his mouse: he may draw to the left and up */
const cornersOf = ([ x, y, w, h ], [ isLeft, isUp ]) => {
  const [ xs, ys ] = [
    [ x, x + w ],
    [ y, y + h ],
  ];

  return [
    [ xs[ Number(isLeft) ], ys[ Number(isUp) ] ],
    [ xs[ Number(!isLeft) ], ys[ Number(!isUp) ] ],
  ];
};
const spot = async () => {
  await open();
  await edit({
    does: 'add',
    kind: 'box',
    part: { at: [ 40, 40 ], size: [ 160, 80 ], text: 'hers' },
  });
  const hers = Object.keys(await filed())[ 0 ];

  for (const wish of [ 0.5, 1, 2 ]) {
    await open();
    await hand.mouse('mouseMoved', [ 700, 420 ], { button: 'none', buttons: 0 });
    let now = await look();

    for (let tries = 0; tries < 60; tries += 1) {
      const off = Math.log(wish / now.zoom);
      if (Math.abs(off) < 0.02) break;
      await hand.js(
        ([ deltaY ]) =>
          document.elementFromPoint(700, 420).dispatchEvent(
            new WheelEvent('wheel', {
              bubbles:    true,
              cancelable: true,
              clientX:    700,
              clientY:    420,
              ctrlKey:    true,
              deltaY,
            }),
          ),
        [ -Math.sign(off) * Math.min(10, Math.abs(off) * 60) ],
      );
      await hand.frame();
      now = await look();
    }
    const misses = [];
    let count = 0;

    for (const [ name, letter ] of TOOLS)
      for (const [ far, down ] of [
        [ 87, 61 ],
        [ 19, 14 ],
        [ -23, -17 ],
      ]) {
        count += 1;
        const at = [
          601 + ((count * 97) % 640) + 0.5 * (count % 2),
          131 + ((count * 53) % 480),
        ];
        const was = await filed();
        await tap(letter);
        await hand.down(at);

        // each frame, from the first one that shows it
        for (let step = 1; step <= 8; step += 1) {
          const to = [ at[ 0 ] + (far * step) / 8, at[ 1 ] + (down * step) / 8 ];
          await hand.go(to, 1);
          const seen = await drawnNow();
          const [ corner, end ] = seen
            ? cornersOf(seen, [ far < 0, down < 0 ])
            : [ at, to ];
          const least = 4 * now.zoom + 1.01;
          const isRight =
            seen === null
              ? step === 1
              : near(corner, at, 1.01) &&
                // no part is smaller than 4 px
                end.every(
                  (one, axis) =>
                    Math.abs(one - to[ axis ]) <=
                    (Math.abs(to[ axis ] - at[ axis ]) < least ? least : 1.01),
                );
          if (!isRight) misses.push([ name, 'under his pen', at, to, seen ]);
        }
        await hand.up();
        if (name === 'text') await say('a');
        const after = await settled();
        const [ made ] = newIn(was, await filed());
        const stands = after.parts[ made ];
        const [ corner, end ] = stands
          ? cornersOf(stands, [ far < 0, down < 0 ])
          : [];
        if (
          !stands ||
          (name === 'text'
            ? !near(
                stands.slice(0, 2),
                [ Math.min(at[ 0 ], at[ 0 ] + far), Math.min(at[ 1 ], at[ 1 ] + down) ],
                1.1,
              )
            : !near(corner, at, 1.1) ||
              !near(end, [ at[ 0 ] + far, at[ 1 ] + down ], 1.1))
        )
          misses.push([ name, 'let go', at, [ far, down ], stands ]);
        await tap('Escape');
        await tap('Escape');
        await tap('z', COMMAND);
        await settled();
      }
    check(
      `at ${ Math.round(now.zoom * 100) } %: each kind of shape begins within a px of his press from the first frame, its far corner goes with the mouse, small ones too, and it stands there as he lets go`,
      misses.length === 0 && Math.abs(Math.log(wish / now.zoom)) < 0.05,
      now.zoom,
      misses,
    );
  }

  const evens = [];

  for (const [ name, letter ] of TOOLS.slice(0, 3))
    for (const [ far, down ] of [
      [ 90, 41 ],
      [ -33, 77 ],
    ]) {
      await open();
      const was = await filed();
      const at = [ 1001, 301 ];
      const to = [ at[ 0 ] + far, at[ 1 ] + down ];
      const isEven = ([ x, y, w, h ]) =>
        w === h &&
        Math.abs(w - Math.max(Math.abs(far), Math.abs(down))) <= 1 &&
        near(cornersOf([ x, y, w, h ], [ far < 0, down < 0 ])[ 0 ], at, 1);
      await tap(letter);
      await hand.down(at);
      await hand.go(to);
      const free = await drawnNow();
      // the mouse stands still
      await hand.key('keyDown', 'Shift', 8);
      await hand.frame();
      const held = await drawnNow();
      await hand.key('keyUp', 'Shift');
      await hand.frame();
      const freed = await drawnNow();
      await hand.key('keyDown', 'Shift', 8);
      await hand.mouse('mouseReleased', to, { modifiers: 8 });
      await hand.key('keyUp', 'Shift');
      await settled();
      const is = await filed();
      const size = is[ newIn(was, is)[ 0 ] ]?.size;
      if (
        isEven(free) ||
        !isEven(held) ||
        freed.join() !== free.join() ||
        size?.[ 0 ] !== size?.[ 1 ]
      )
        evens.push([ name, free, held, freed, size ]);
    }
  check(
    '⇧ keeps both sides equal from the moment it is pressed, and lets go of them with the key: a square, a true circle, a square section',
    evens.length === 0,
    evens,
  );

  await open(`/${ hers }`);
  const jumps = [];
  const { parts, zoom } = await settled();
  const [ x, y, w, h ] = parts[ hers ];

  for (const [ from, isSize ] of [
    [[ x + w / 2 - 30, y + h / 2 + 20 ], false ],
    [[ x + w, y + h ], true ],
    [[ x, y ], true ],
  ]) {
    await hand.down(from);

    for (let px = 1; px <= 12; px += 1) {
      await hand.go([ from[ 0 ] + px, from[ 1 ] + px ], 1);
      const now = await look();
      const [ left, top, wide, high ] = now.parts[ hers ];
      const isLow = from[ 0 ] > x + w / 2;
      const gone = isSize && isLow ? [ wide - w, high - h ] : [ left - x, top - y ];
      if (now.isHeld && !near(gone, [ px, px ], zoom / 2 + 0.6))
        jumps.push([ from, px, gone ]);
    }
    await tap('Escape');
    await hand.up();
    await settled();
  }
  check(
    'an agent’s part moved or made larger goes with the mouse from the first px, with no jump',
    jumps.length === 0,
    jumps,
  );
};

try {
  await { down, first, held, looks, over, row, spot, strays }[ part ]();
} finally {
  await room.close();
}
room.tally(`canvas-tools ${ part }`);
