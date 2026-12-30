/**
 * What he sets on a picked part: `node blueprint-panel.mjs <port> rows|reads|around|grounds|levels|worn|sizes|meanwhile`. `rows`: each kind of part has its
 * own rows, whole in the window and over nothing of the part and no mark, at three zooms, wide and narrow; what closes it. `reads`: what has more to say has none at the first press. `around`: off the card and the grips, and `.` with no room for it. `grounds`: plain words on a box and a circle of each colour can be read. `worn`: each
 * choice by mouse and by keys, large letters and back with no word cut, one ⌘Z each. `sizes`: a long text, a box, a
 * section's and a level's title to large and back, the page, the file and the command of one mind. `meanwhile`: an agent rewords and moves
 * the part, and the server dies under his press. In its own temp folder. Exit 1 on a miss.
 */
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';

import { openHandRoom, same } from './hand-room.mjs';

const room = await openHandRoom({
  parts: [
    'rows',
    'reads',
    'around',
    'grounds',
    'levels',
    'worn',
    'sizes',
    'meanwhile',
  ],
});
const {
  part,
  ab,
  check,
  edit,
  env,
  filed,
  hand,
  hisEdits,
  id,
  kill,
  open,
  rest,
  serve,
  settled,
} = room;
const COMMAND = 4;
const [ you, ok, note, shop, list, store ] = [
  'where you are now',
  'it goes well',
  'some words to be selected',
  'the shop',
  'the list',
  'the store',
].map(id);
const screen = Object.keys(room.made).find((one) => one.startsWith('d'));
const arrow = Object.keys(room.made).find(
  (one) => room.made[ one ].from === you && room.made[ one ].to === list,
);
const press = async (key, modifiers = 0) => {
  await hand.key(
    'keyDown',
    key,
    modifiers,
    key === 'Enter' ? { text: '\r' } : {},
  );
  await hand.key('keyUp', key, modifiers);
  await hand.frame();
};
const pressOn = async (at) => {
  await hand.down(at);
  await hand.up();
};
/** the panel as it stands, and what of the picked part, of the marks and of the cards it lies on */
const panel = () =>
  hand.js((picked) => {
    const box = document.querySelector('[data-panel]');
    if (!box) return undefined;
    const rect = (node) => {
      const { height, width, x, y } = node.getBoundingClientRect();

      return { h: height, w: width, x, y };
    };
    const own = rect(box);
    const all = [ ...box.querySelectorAll('button') ];
    const isOver = (one) =>
      one.x < own.x + own.w &&
      one.x + one.w > own.x &&
      one.y < own.y + own.h &&
      one.y + one.h > own.y;

    return {
      buttons: Object.fromEntries(
        all.map((one) => {
          const { h, w, x, y } = rect(one);

          return [ one.ariaLabel, [ x + w / 2, y + h / 2 ]];
        }),
      ),
      // how many points of an arrow lie under it
      arrows: [ ...document.querySelectorAll('.react-flow__edge path.arrow') ]
        .flatMap((path) => {
          const matrix = path.getScreenCTM();
          const long = path.getTotalLength();

          return Array.from({ length: 200 }, (_, index) =>
            path.getPointAtLength((long * index) / 199).matrixTransform(matrix),
          );
        })
        .filter(({ x, y }) => isOver({ h: 0, w: 0, x, y })).length,
      cut: all.filter((one) => {
        const { w, x } = rect(one);

        return x < own.x || x + w > own.x + own.w;
      }).length,
      focus:  document.activeElement?.ariaLabel,
      // a colour's name is for a screen reader alone
      isTold: /none|blue|green|yellow|red/u.test(
        box.innerText + all.map(({ title }) => title).join(),
      ),
      isOn: all
        .filter((one) => one.ariaPressed === 'true')
        .map((one) => one.ariaLabel)
        .join(),
      isOver: [
        ...document.querySelectorAll(
          `.react-flow__node[data-id="${ picked }"], [data-handle], [data-end], [data-bubble], [data-about], main button`,
        ),
      ]
        .filter(
          (one) =>
            !box.contains(one) &&
            one.getClientRects().length > 0 &&
            isOver(rect(one)),
        )
        .map(({ dataset, innerText }) => ({ ...dataset, says: innerText })),
      isWhole:
        own.x >= 0 &&
        own.y >= 0 &&
        own.x + own.w <= innerWidth &&
        own.y + own.h <= innerHeight,
    };
  }, location());
let at = '';
const location = () => at;
const pick = async (one) => {
  at = one;
  await open(`/${ one }`);
  const { description, level } = (await filed())[ one ];
  if (!description && !level) return;
  // there is something to read, so the panel comes once he asks for it
  await press('.');
  if (await hand.js(() => !!document.activeElement?.closest('[data-panel]')))
    await press('Escape');
};
/** words that go on past their part on the page */
const cut = () =>
  hand.js(() =>
    [ ...document.querySelectorAll('.react-flow__node [data-words]') ]
      .filter((one) => one.scrollHeight > one.clientHeight + 1)
      .map((one) => one.innerText),
  );

const COLOURS = 'none,blue,green,yellow,red';
const LETTERS = 'small letters,normal letters,large letters';

const rows = async () => {
  await edit({
    does: 'change',
    part: ok,
    set:  { description: 'more words about it' },
  });
  const wanted = {
    [ arrow ]:  `one way,both ways,a line,dashed,${ COLOURS }`,
    [ screen ]: undefined,
    [ list ]:   `${ COLOURS },${ LETTERS },plain box,card,pill`,
    [ note ]:   `${ COLOURS },${ LETTERS }`,
    [ ok ]:     `${ COLOURS },${ LETTERS }`,
    [ shop ]:   `${ COLOURS },${ LETTERS }`,
    [ store ]:  `${ COLOURS },${ LETTERS }`,
  };

  for (const [ w, h ] of [
    [ 1440, 900 ],
    [ 390, 844 ],
  ]) {
    ab('set', 'viewport', String(w), String(h));
    const misses = [];

    for (const [ one, all ] of Object.entries(wanted)) {
      await pick(one);
      const now = await panel();
      if (now ? Object.keys(now.buttons).join() !== all : all !== undefined)
        misses.push({ all, now, one });

      for (const [ key, times ] of [
        [ '-', 5 ],
        [ '+', 11 ],
      ]) {
        for (let step = 0; step < times; step += 1) await press(key);
        await settled();
        const there = await panel();
        if (
          there &&
          (there.isOver.length > 0 || !there.isWhole || there.cut > 0)
        )
          misses.push({ key, one, there });
      }
      if (
        now &&
        (now.isOver.length > 0 || !now.isWhole || now.cut > 0 || now.isTold)
      )
        misses.push({ now, one });
    }
    check(
      `each kind has its own rows at ${ w } px, no colour's name in sight or in a hover, over nothing of the part, no handle, no mark, no card and no button, near and far`,
      misses.length === 0,
      misses.slice(0, 3),
    );
  }
  ab('set', 'viewport', '1440', '900');
  await pick(list);
  await press('Escape');
  await settled();
  const stepped = await hand.js(
    () => document.querySelector('[data-panel]')?.innerText,
  );
  await pick(note);
  await pressOn([ 700, 860 ]);
  await settled();
  const outside = await panel();
  await pick(note);
  await press('a');
  const tool = await panel();
  check(
    'Esc goes on to what is around it, a press outside and a tool close it',
    stepped !== undefined && outside === undefined && tool === undefined,
    { outside, stepped, tool },
  );
};

/** the first press reads: on what has more to say, and on a level, the panel waits for the second one, or for `.` */
const reads = async () => {
  const words = 'more words about it';
  await edit({ does: 'change', part: ok, set: { description: words } });
  const spotOf = (id, dy = 0.5) =>
    hand.js(
      (one, down) => {
        const { height, width, x, y } = document
          .querySelector(`.react-flow__node[data-id="${ one }"]`)
          .getBoundingClientRect();

        return [ x + width / 2, y + (down < 1 ? height * down : down) ];
      },
      id,
      dy,
    );
  const has = () =>
    hand.js(() => ({
      about: document.querySelector('[data-about] p')?.innerText,
      line:  !!document.querySelector('[data-line], textarea'),
      panel: !!document.querySelector('[data-panel]'),
      path:  location.pathname.split('/').at(-1),
    }));
  /** past the time in which two presses are one double press */
  const pause = () =>
    new Promise((resolve) => {
      setTimeout(resolve, 600);
    });
  const steps = {};
  const step = async (name, act) => {
    await act();
    await settled();
    steps[ name ] = await has();
  };
  const at = {};
  await open();
  at.ok = await spotOf(ok);
  await step('first', () => pressOn(at.ok));
  await pause();
  await step('second', () => pressOn(at.ok));
  await step('gone', () => press('Escape'));
  await pause();
  await step('anew', () => pressOn(at.ok));
  await step('dot', () => press('.'));
  check(
    'a part with more to say: the first press shows its words alone, a second one or `.` the panel, and it goes with the pick',
    [ steps.first, steps.anew ].every(
      ({ about, panel: isThere }) => about === words && !isThere,
    ) &&
      steps.second.panel &&
      steps.second.about === words &&
      steps.gone.about === undefined &&
      steps.dot.panel,
    steps,
  );
  await open();
  await pause();
  const quick = await spotOf(ok);
  await hand.down(quick);
  await hand.up();
  await hand.down(quick, 2);
  await hand.up(2);
  await settled();
  const doubled = await has();
  check(
    'two quick presses on it open the line for its words, with no panel',
    doubled.line && !doubled.panel,
    doubled,
  );
  await open();
  const [ level, plain, line ] = [ store, list, arrow ];
  at.level = await spotOf(level);
  await step('opens', () => pressOn(at.level));
  await pause();
  const title = await spotOf(level, 14);
  await step('again', () => pressOn(title));
  // it is open after a reload too, and a press beside it would close it alone
  await hand.js(() =>
    document.querySelector('[aria-label="close all that is open"]').click(),
  );
  await open();
  await step('plain', async () => pressOn(await spotOf(plain)));
  await step('line', () => open(`/${ line }`));
  check(
    'a level opens with no panel and has it at the second press; a part with nothing more to say and an arrow have it at once',
    !steps.opens.panel &&
      steps.opens.path === level &&
      steps.again.panel &&
      steps.plain.panel &&
      steps.line.panel,
    steps,
  );
};

/** the card, the grips and a part that leaves no room: where the panel stands then */
const around = async () => {
  await edit({
    does: 'change',
    part: ok,
    set:  { description: 'more words about it. '.repeat(120) },
  });
  // the part goes down behind the card a step at a time
  ab('set', 'viewport', '700', '900');
  await pick(ok);
  const hasCard = () => hand.js(() => !!document.querySelector('[data-about]'));
  if (!(await hasCard())) await press('p');
  await settled();
  await hand.go([ 40, 300 ], 1);
  const cards = [];

  for (let step = 0; step < 14; step += 1) {
    cards.push({
      hasCard: await hasCard(),
      ...(await panel()),
    });
    await hand.wheel(0, -40);
    await settled();
  }
  const seen = cards.filter(({ isOver }) => isOver);
  check(
    'at 700 px it keeps off the card, wherever its part stands',
    seen.length > 4 &&
      seen.every(({ hasCard, isOver }) => hasCard && isOver.length === 0),
    cards.map(({ hasCard, isOver }) => ({ hasCard, isOver })),
  );
  ab('set', 'viewport', '667', '375');
  await pick(ok);
  const low = await panel();
  check(
    'in a window too low for both it is not on the card',
    (await hasCard()) && (low === undefined || low.isOver.length === 0),
    low,
  );

  // a long arrow straight down, in the middle of a phone
  for (const [ y, text ] of [
    [ 0, 'the upper end' ],
    [ 900, 'the lower end' ],
  ])
    await edit({
      does: 'add',
      kind: 'box',
      part: { at: [ 5000, y ], size: [ 160, 60 ], text },
    });
  const ended = await filed();
  const [ upper, lower ] = [ 'the upper end', 'the lower end' ].map(
    (words) => Object.entries(ended).find(([ , { text }]) => text === words)[ 0 ],
  );
  await edit({
    does: 'add',
    kind: 'arrow',
    part: { from: upper, to: lower },
  });
  const [ long ] = Object.entries(await filed()).find(
    ([ , { from }]) => from === upper,
  );
  ab('set', 'viewport', '390', '844');
  await pick(long);
  await hand.go([ 40, 300 ], 1);
  const lines = [];

  for (let step = 0; step < 14; step += 1) {
    lines.push(
      await hand.js(() => {
        const box = document
          .querySelector('[data-panel]')
          ?.getBoundingClientRect();
        const line = document
          .querySelector('.arrow-selected')
          .getBoundingClientRect();

        return box
          ? box.left < line.right &&
              box.right > line.left &&
              box.top < line.bottom &&
              box.bottom > line.top
          : undefined;
      }),
    );
    await hand.wheel(0, step < 5 ? -20 : 40, 2);
    await settled();
  }
  check(
    'on a phone it never lies on its own arrow, and is there once the arrow is short enough',
    lines.includes(false) && !lines.includes(true),
    lines,
  );
  ab('set', 'viewport', '1440', '900');
  await pick(arrow);
  await hand.go([ 720, 450 ], 1);
  const far = [];

  for (let step = 0; step < 14; step += 1) {
    await hand.wheel(0, 40, 2);
    const { zoom } = await settled();
    const now = await panel();
    if (now) far.push({ isOver: now.isOver, zoom });
  }
  check(
    'however far out it keeps off the two grips of an arrow',
    far.length > 5 && far.every(({ isOver }) => isOver.length === 0),
    far,
  );
  await pick(list);
  await hand.go([ 40, 450 ], 1);

  for (let step = 0; step < 12; step += 1) await hand.wheel(0, 200);
  await settled();
  const away = await panel();
  await press('.');
  const unseen = await hand.js(
    () => document.querySelector('output.slab')?.innerText,
  );
  check(
    '`.` on a picked part out of the window says when its panel comes',
    away === undefined && unseen === 'no room: zoom out',
    { away, unseen },
  );
  await pick(list);

  for (let step = 0; step < 14; step += 1) await press('+');
  await settled();
  const filling = await panel();
  await press('.');
  const answer = await hand.js(
    () => document.querySelector('output.slab')?.innerText,
  );
  check(
    '`.` on a part that fills the window says why no panel comes',
    filling === undefined && answer === 'no room: zoom out',
    { answer, filling },
  );
  // a level with an arrow out of its foot, where the panel stands first
  await edit({
    does: 'add',
    kind: 'section',
    part: {
      at:    [ 7000, 0 ],
      level: true,
      size:  [ 200, 60 ],
      text:  'a level over an arrow',
    },
  });
  await edit({
    does: 'add',
    kind: 'box',
    part: { at: [ 7000, 500 ], size: [ 200, 60 ], text: 'under the level' },
  });
  const levelled = Object.entries(await filed());
  const [ level, foot ] = [ 'a level over an arrow', 'under the level' ].map(
    (words) => levelled.find(([ , { text }]) => text === words)[ 0 ],
  );
  await edit({ does: 'add', kind: 'arrow', part: { from: level, to: foot } });
  await pick(level);
  await settled();
  const overArrow = await panel();
  check(
    'beside a level it lies on no arrow where there is free room',
    overArrow?.arrows === 0 && overArrow.isOver.length === 0,
    overArrow,
  );
};

/** the least contrast of words with what they are read on */
const contrast = (words, ground) =>
  hand.js(
    (...ids) => {
      const lightOf = (color) => {
        const pen = document.createElement('canvas').getContext('2d');
        pen.fillStyle = color;
        pen.fillRect(0, 0, 1, 1);
        const [ r, g, b ] = [ ...pen.getImageData(0, 0, 1, 1).data ].map((one) => {
          const part = one / 255;

          return part <= 0.040_45
            ? part / 12.92
            : ((part + 0.055) / 1.055) ** 2.4;
        });

        return 0.2126 * r + 0.7152 * g + 0.0722 * b;
      };
      const [ words, under ] = ids.map((one) =>
        document.querySelector(`.react-flow__node[data-id="${ one }"] [data-id]`),
      );
      const [ low, high ] = [
        lightOf(getComputedStyle(words).color),
        lightOf(getComputedStyle(under).backgroundColor),
      ].toSorted((one, other) => one - other);

      return Math.round(((high + 0.05) / (low + 0.05)) * 100) / 100;
    },
    words,
    ground,
  );
/** a plain text on a round part and on a box, in each colour */
const grounds = async () => {
  const on = [ ok, you ];
  const texts = [];

  for (const part of on) {
    await edit({ does: 'change', part, set: { size: [ 400, 300 ] } });
    const [ x, y ] = (await filed())[ part ].at;
    await edit({
      // an agent's is refused there
      by:   'dima',
      does: 'add',
      kind: 'text',
      part: { at: [ x + 140, y + 60 ], text: `plain on ${ part }` },
    });
    texts.push(
      Object.entries(await filed()).find(
        ([ , { text }]) => text === `plain on ${ part }`,
      )[ 0 ],
    );
  }
  await open();
  const low = [];

  for (const theme of [ 'light', 'dark' ]) {
    ab('set', 'media', theme);

    for (const colour of [ 'blue', 'green', 'yellow', 'red' ]) {
      for (const part of on)
        await edit({ does: 'change', part, set: { colour } });
      await settled();

      for (const [ index, part ] of on.entries()) {
        const is = await contrast(texts[ index ], part);
        if (!(is >= 4.5)) low.push({ colour, is, part, theme });
      }
    }
  }
  ab('set', 'media', 'light');
  check(
    'a plain text on a circle and on a box of each colour reads at 4.5:1, light and dark',
    low.length === 0,
    low,
  );
};

const worn = async () => {
  await pick(list);
  const before = await filed();
  const edits = hisEdits();
  const misses = [];

  for (const [ name, field, value ] of [
    [ 'green', 'colour', 'green' ],
    [ 'large letters', 'letters', 'large' ],
    [ 'pill', 'look', 'pill' ],
  ]) {
    await pressOn((await panel()).buttons[ name ]);
    const { parts } = await settled();
    const now = await filed();
    if (now[ list ][ field ] !== value || !(await panel()).isOn.includes(name))
      misses.push({ is: now[ list ], name });
    if ((await cut()).length > 0) misses.push({ cut: await cut(), name });
    const others = same(before, now, [ list ]);
    if (others.length > 0) misses.push({ others });
    const note = await hand.js(
      () => document.querySelector('output.slab')?.innerText,
    );
    if (note) misses.push({ name, note });
    const [ , , w, h ] = parts[ list ];
    if (!w || !h) misses.push({ h, w });
  }
  check(
    'each choice by the mouse is in the file and marked, no word is cut and no other part changes',
    misses.length === 0 && hisEdits() === edits + 3,
    misses,
  );

  for (let one = 0; one < 3; one += 1) {
    await press('z', COMMAND);
    await settled();
  }
  check(
    'one ⌘Z each takes them back whole',
    JSON.stringify(await filed()) === JSON.stringify(before),
    (await filed())[ list ],
  );
  const cuts = [];

  for (const one of [ you, ok, note, shop, store ]) {
    await pick(one);

    for (const name of [ 'large letters', 'normal letters', 'small letters' ]) {
      await pressOn((await panel()).buttons[ name ]);
      await settled();
      const now = await cut();
      if (now.length > 0) cuts.push({ name, now, one });
    }
  }
  check(
    'to large, back and small, no word of any kind is cut',
    !cuts.length,
    cuts,
  );
  await pick(list);
  await press('.');
  const inside = await panel();
  await press('ArrowRight');
  await press('ArrowRight');
  const right = await panel();
  await press('ArrowDown');
  const down = await panel();
  await press('ArrowUp');
  await press('Enter');
  await settled();
  const still = await panel();
  const is = (await filed())[ list ];
  await press('Escape');
  const out = await hand.js(() =>
    document.activeElement?.matches('[data-drawing]'),
  );
  check(
    'by keys: . goes in, arrows walk over the rows, Enter picks and stays, Esc is back on the part',
    inside.focus === 'none' &&
      right.focus === 'green' &&
      down.focus === 'large letters' &&
      still.focus === 'green' &&
      is.colour === 'green' &&
      out,
    {
      down:   down.focus,
      inside: inside.focus,
      is,
      out,
      right:  right.focus,
      still:  still.focus,
    },
  );
  const heard = await hand.js(
    () => document.querySelector('.drawing > [aria-live]').innerText,
  );
  check('and its colour is read aloud', heard.includes('green box'), heard);
};

/** whether the command calls the words of `one` cut: a part that grew may well lie on its neighbour, which it names too */
const isCutSaid = (one) => {
  const { status, stderr, stdout } = spawnSync(
    'node',
    [
      join(import.meta.dirname, '../../../../cli/vellum.ts'),
      'blueprint',
      'map',
      'check',
    ],
    { encoding: 'utf8', env },
  );
  // 1 is «something reads badly»; anything else is no answer
  if (status !== 0 && status !== 1) throw new Error(stderr);

  return `${ stdout }${ stderr }`.includes(`the words of ${ one } are cut`);
};

const sizes = async () => {
  const LONG =
    'Every word he types is kept and reaches the agent, however long it gets. ';

  for (const [ one, text ] of [
    [ note, LONG.repeat(4).trim() ],
    [ list, LONG.repeat(2).trim() ],
    [ shop, 'the shop and all the cakes that it has today' ],
    [ store, 'the store with all that lies in it and waits' ],
  ])
    await edit({ does: 'change', part: one, set: { text } });

  for (const [ one, what, around ] of [
    [ note, 'a long text', []],
    [ list, 'a box', [ shop ]],
    [ shop, 'a section’s title', []],
    [ store, 'a level’s title', []],
  ]) {
    await pick(one);
    const before = await filed();
    // an agent's words may be longer than the part: his press mends that
    const wasSaid = one === shop || isCutSaid(one);
    const edits = hisEdits();
    const misses = wasSaid
      ? []
      : [ 'the command does not see that the words are cut' ];

    for (const name of [ 'large letters', 'normal letters' ]) {
      await pressOn((await panel()).buttons[ name ]);
      await settled();
      const now = await filed();
      const cutOpen = await cut();
      if (one === store) {
        // its link opens it, and the file has a level closed
        await press('x');
        await settled();
      }
      const drawn = await hand.js((id) => {
        const node = document.querySelector(
          `.react-flow__node[data-id="${ id }"]`,
        );

        return [ node.offsetWidth, node.offsetHeight ];
      }, one);
      const others = same(before, now, [ one, ...around ]);
      const cuts = [ ...cutOpen, ...(await cut()) ].filter(
        (words) => words === now[ one ].text,
      );
      const isSaid = isCutSaid(one);
      if (
        now[ one ].at.join() !== before[ one ].at.join() ||
        now[ one ].size.join() !== drawn.join() ||
        cuts.length > 0 ||
        others.length > 0 ||
        isSaid
      )
        misses.push({ cuts, drawn, is: now[ one ], name, others });
      if (
        name === 'large letters' &&
        now[ one ].size.join() === before[ one ].size.join()
      )
        misses.push({ grew: false, is: now[ one ] });
      if (one === store) await pick(one);
    }
    const did = hisEdits() - edits;

    for (let step = 0; step < 2; step += 1) {
      await press('z', COMMAND);
      await settled();
    }
    check(
      `${ what } to large and back: no word cut, nothing else moved, the page as large as the file, and the command calls none cut`,
      misses.length === 0,
      misses,
    );
    check(
      `${ what }: one ⌘Z each takes it back whole`,
      did === 2 && JSON.stringify(await filed()) === JSON.stringify(before),
      { did, is: (await filed())[ one ], was: before[ one ] },
    );
  }
};

const meanwhile = async () => {
  await pick(list);
  const { buttons } = await panel();
  await edit({ does: 'change', part: list, set: { text: 'said anew' } });
  await pressOn(buttons.green);
  await settled();
  const both = (await filed())[ list ];
  check(
    'an agent’s words and his colour both stand',
    both.text === 'said anew' && both.colour === 'green',
    both,
  );
  const now = await panel();
  await kill();
  await pressOn(now.buttons.red);
  await rest(300);
  const shown = await hand.js(
    (one) => [
      document.querySelector(`.react-flow__node [data-id="${ one }"]`)?.dataset
        .colour,
      document.querySelector('[data-not-saved]') !== null,
    ],
    list,
  );
  await rest(3000);
  const held = await hand.js(
    () => document.querySelector('[data-not-saved]') !== null,
  );
  await serve();
  await edit({ at: [ 900, 700 ], does: 'move', part: list });
  await settled();
  const last = (await filed())[ list ];
  check(
    'with the server away his colour shows and is told as not saved, and lands beside an agent’s move',
    shown[ 0 ] === 'red' &&
      (shown[ 1 ] || held) &&
      last.colour === 'red' &&
      last.at.join() === '900,700',
    { held, last, shown },
  );
};

/** a level in each colour, closed and then open, with a box of the same colour and a plain text in it */
const levels = async () => {
  const one = id('number one');
  await edit({
    // an agent's is refused there
    by:   'dima',
    does: 'add',
    kind: 'text',
    part: { at: [ 40, 60 ], in: store, text: 'plain in the store' },
  });
  const [ text ] = Object.entries(await filed()).find(
    ([ , part ]) => part.text === 'plain in the store',
  );
  const groundOf = (part) =>
    hand.js(
      (one) =>
        getComputedStyle(
          document.querySelector(
            `.react-flow__node[data-id="${ one }"] [data-id]`,
          ),
        ).backgroundColor,
      part,
    );
  const colourOf = (part) =>
    hand.js(
      (one) =>
        document.querySelector(`.react-flow__node[data-id="${ one }"] [data-id]`)
          .dataset.colour,
      part,
    );
  const seen = [];

  for (const isOpen of [ false, true ]) {
    await open(isOpen ? `/${ one }` : '');
    await rest(600);

    for (const theme of [ 'light', 'dark' ]) {
      ab('set', 'media', theme);

      for (const colour of [ 'blue', 'green', 'yellow', 'red' ]) {
        for (const part of [ store, one ])
          await edit({ does: 'change', part, set: { colour } });
        await settled();

        // an agent's edit can be slow to come to a page on a full Mac, and the theme alone changes the ground too
        for (
          let tries = 0;
          tries < 30 && (await colourOf(store)) !== colour;
          tries += 1
        )
          await rest(100);
        const ground = await groundOf(store);
        seen.push({
          colour,
          ground,
          isOpen,
          reads:
            isOpen &&
            Math.min(await contrast(text, store), await contrast(store, store)),
          theme,
        });
      }
    }
  }
  ab('set', 'media', 'light');
  const [ closed, opened ] = [ seen.slice(0, 8), seen.slice(8) ];
  check(
    'a level keeps its colour when it opens, in each colour, light and dark',
    new Set(closed.map(({ ground }) => ground)).size === 8 &&
      opened.every(({ ground }, index) => ground === closed[ index ].ground),
    seen,
  );
  check(
    'its name and a plain text in it read at 4.5:1 on that',
    opened.every(({ reads }) => reads >= 4.5),
    opened,
  );
};

try {
  await { around, grounds, levels, meanwhile, reads, rows, sizes, worn }[
    part
  ]();
  check(
    'nothing an agent asked for was refused',
    room.told.length === 0,
    room.told,
  );
} finally {
  await room.close();
}
room.tally(`blueprint-panel ${ part }`);
