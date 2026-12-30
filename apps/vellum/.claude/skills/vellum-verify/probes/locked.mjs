// locked.mjs tells|takes|leaves|rings|news <port> <design> <pid> <session> — a design's screen is a page with somebody's script in it, so this plays that script:
// tells: it tells the page false places and keys; takes: it takes the focus out of his line, and puts a button under his hand; leaves: it leads its frame away, lives over a restart, and tries to read and to write in the
// list of designs and in a tab. rings: and with all of that shut, ring and bubble still sit on every decision and comment.
// news: it steps through what an agent resolved, which he has not looked at.
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

import { app, drive, fromKit } from './drive.mjs';

const { design, part, pid, port, session } = fromKit(
  'tells',
  'takes',
  'leaves',
  'rings',
  'news',
);
const {
  ab,
  check,
  inScreen,
  js,
  move,
  page,
  press,
  rest,
  serve,
  tally,
  type,
  until,
  view,
  write,
} = drive(port, design, session);
const url = dirname(page);
const MAIN = '[data-screen="Main"] iframe';
const path = () => js(() => location.pathname);
const said = () =>
  existsSync(join(design, 'replies'))
    ? readdirSync(join(design, 'replies'))
        .map((file) => readFileSync(join(design, 'replies', file), 'utf8'))
        // a round makes its file with nothing in it
        .filter(Boolean)
    : [];
const errors = () => ab('errors');

/** each way in, and whether it worked */
const tries = async () => {
  const json = { 'content-type': 'application/json' };
  const post = (call, body, more = {}) =>
    fetch(`/api/designs/speak/${ call }`, {
      body:    JSON.stringify(body),
      headers: json,
      method:  'POST',
      ...more,
    });
  const ways = {
    answer: () =>
      post('answer', { id: 'ask-1', isReady: true, note: 'not his', pick: 0 }),
    blind: () =>
      fetch('/api/designs/speak/send', {
        body:   '{}',
        method: 'POST',
        mode:   'no-cors',
      }).then(() => {
        throw new Error('nobody can tell');
      }),
    comment: () => post('comments', { by: 'dima', writes: [] }),
    cookie:  () => {
      document.cookie = 'a=1';
    },
    keeps: () => localStorage.length,
    list:  () => fetch('/api/designs'),
    page:  () => {
      if (parent === window) throw new Error('none');

      return parent.document.title;
    },
    reads:    () => fetch('/api/designs/speak'),
    unsealed: () => fetch('/screens/speak/Main.dc.html'),
    // it would see the address of every other screen in a tab
    worker:   () => navigator.serviceWorker.register('worker.js'),
  };
  const open = [];

  for (const [ name, go ] of Object.entries(ways))
    try {
      await go();
      open.push(name);
    } catch {
      // shut
    }

  return [ origin, open ];
};
// the page's eval waits for no promise, so it is left in the window and fetched
const begin = `() => { (${ tries })().then((all) => { window.tried = all; }); }`;
const triedIn = async (run) => {
  run(begin);

  return until(
    () => run('() => window.tried ?? null'),
    (all) => all !== null,
  );
};
const isShut = (all) => JSON.stringify(all) === JSON.stringify([ 'null', []]);
const keyOf = (key, code = '') => ({ code, is: 'key', key, repeat: false });

const ring = () =>
  js(() => {
    const box = document.querySelector('[data-ring]')?.getBoundingClientRect();

    return box ? [ box.x, box.y, box.width, box.height ].map(Math.round) : null;
  });
ab('set', 'viewport', '1440', '900');
const screensOf = JSON.parse(
  readFileSync(join(design, 'decisions.json'), 'utf8'),
).screens;
const arrive = async () => {
  ab('open', `${ page }/decision/1`);
  ab('wait', '[data-ring="ask-1"]');
  await rest(800);
};

if (part === 'tells') {
  await arrive();
  const inLens = await triedIn((read) => inScreen(MAIN, read));
  check(
    'in the lens a screen reads no design, writes nothing and has no origin',
    isShut(inLens),
    inLens,
  );

  const tell = (...messages) =>
    inScreen(
      MAIN,
      (all) => {
        for (const one of all) parent.postMessage(one, '*');
      },
      messages,
    );
  const box = { h: 10, radius: 0, w: 10, x: 5, y: 5 };
  // which question the page waits for now: a wrong line is refused for its shape, and not for coming late
  inScreen(MAIN, () => {
    addEventListener('message', ({ data }) => {
      if (data?.is === 'watch') globalThis.asked = data.watch;
    });
  });
  move('/decision/2');
  await rest(500);
  move('/decision/1');
  await rest(900);
  const watch = inScreen(MAIN, () => globalThis.asked);
  let place;
  // the way there has an end of its own: the ring stands once it reads the same twice
  await until(() => {
    const before = place;
    place = ring();

    return place !== null && JSON.stringify(before) === JSON.stringify(place);
  }, Boolean);
  const boxes = (more) => ({
    drawn: [],
    is:    'boxes',
    marks: [],
    pin:   box,
    watch,
    ...more,
  });
  const element = { decision: 1, box, is: 'element' };
  tell(
    null,
    'boxes',
    { is: 'nothing of ours' },
    boxes({ watch: watch - 1 }),
    boxes({ watch: watch + 1 }),
    boxes({ pin: { ...box, x: 'left' } }),
    boxes({ pin: { ...box, h: 1e12 } }),
    boxes({ drawn: 'x'.repeat(1_000_000) }),
    boxes({ drawn: Array.from({ length: 6000 }, () => [ 1, false ]) }),
    element,
    element,
    { is: 'here', isLoaded: true, path: 'x'.repeat(100_000) },
  );
  inScreen(
    '[data-screen="admin-1728"] iframe',
    (one) => parent.postMessage(one, '*'),
    boxes({}),
  );
  await rest(500);
  check(
    'a line that is none of ours, too long, no number, late or twice changes nothing and breaks nothing',
    Number.isInteger(watch) &&
      JSON.stringify(ring()) === JSON.stringify(place) &&
      errors() === '',
    watch,
    place,
    ring(),
    errors(),
  );
  tell(boxes({}));
  await rest(400);
  check(
    'the same line, well made and in time, moves its own ring and no more',
    JSON.stringify(ring()) !== JSON.stringify(place) &&
      path() === '/speak/decision/1' &&
      said().length === 0,
    ring(),
  );

  const ANSWERS = [
    keyOf('1', 'Digit1'),
    keyOf('Enter', 'Enter'),
    keyOf('r', 'KeyR'),
    keyOf('a', 'KeyA'),
  ];
  // one that says Enter in its name and `j` in its place
  const TWO_FACED = keyOf('Enter', 'KeyJ');
  tell(...ANSWERS, TWO_FACED, keyOf('j', 'KeyJ'), keyOf('p', 'KeyP'));
  await rest(400);
  check(
    'a key told by a screen he does not use does nothing',
    (await path()) === '/speak/decision/1' &&
      js(() => !!document.querySelector('aside')) &&
      said().length === 0,
    await path(),
    said(),
  );
  const middle = js((frame) => {
    const { height, width, x, y } = document
      .querySelector(frame)
      .getBoundingClientRect();

    return [ x + width / 2, y + height / 3 ];
  }, MAIN);
  press(middle);
  await rest(500);
  tell(...ANSWERS, TWO_FACED);
  await rest(400);
  const isStill = (await path()) === '/speak/decision/1' && said().length === 0;
  tell(keyOf('j', 'KeyJ'));
  await rest(500);
  const stepped = await path();
  check(
    'told by the live one, an answer still does nothing, and `j` steps',
    isStill && stepped === '/speak/decision/2' && said().length === 0,
    isStill,
    stepped,
  );

  // he types a number in the screen, and it lets go of his keys in the middle
  const real = (key) => ab('press', key);
  move('/decision/1');
  await rest(800);
  press(middle);
  await rest(500);
  // the page's own clock: a key sent from out here may come after the second of rest
  js(() => {
    const press = (key, code) =>
      document.body.dispatchEvent(
        new KeyboardEvent('keydown', {
          bubbles:    true,
          cancelable: true,
          code,
          key,
        }),
      );
    const look = setInterval(() => {
      if (document.querySelector('.lens-screen-live')) return;
      clearInterval(look);
      setTimeout(() => {
        window.isTyped = true;
        press('2', 'Digit2');
        press('Enter', 'Enter');
      }, 300);
    }, 20);
  });
  tell(keyOf('j', 'KeyJ'), keyOf('Escape'));
  await rest(800);
  const isLetGo = js(() => window.isTyped === true);
  const isUnsaid = said().length === 0;
  await rest(1200);
  real('2');
  const isHis = await until(
    () =>
      view().then(({ decisions }) =>
        decisions.some(({ answer }) => answer?.pick === 1),
      ),
    Boolean,
  );
  check(
    'let go by the screen while he types, his next keys answer nothing; after a rest they do again',
    isLetGo && isUnsaid && isHis,
    isLetGo,
    isUnsaid,
    said(),
  );
  real('2');
  await rest(400);

  // he goes for the tick, and the screen steps to another decision under his hand
  move('/decision/1');
  await rest(800);
  press(middle);
  await rest(500);
  js(() => {
    const look = setInterval(() => {
      if (!location.pathname.endsWith('/decision/2')) return;
      clearInterval(look);
      const on = document.querySelector('aside');
      const press = (name) =>
        on.dispatchEvent(
          new PointerEvent(name, { bubbles: true, cancelable: true }),
        );
      window.held = [ press('pointerdown') ];
      // a key the screen tells meanwhile is no key of his
      dispatchEvent(new KeyboardEvent('keydown', { key: 'c', repeat: true }));
      window.held.push(press('click'));
      setTimeout(() => {
        window.held.push(press('pointerdown'), press('click'));
      }, 600);
    }, 20);
  });
  tell(keyOf('j', 'KeyJ'));
  const heldPresses = await until(
    () => js(() => window.held ?? []),
    (all) => all.length === 4,
  );
  check(
    'a press right after a screen stepped to another decision does nothing, and a later one does',
    JSON.stringify(heldPresses) === '[false,false,true,true]',
    heldPresses,
  );

  // a press on the page, an answer that leaves the focus where it is, and one back into the screen
  move('/decision/1');
  await rest(800);
  press(middle);
  await rest(300);
  press(
    js(() => {
      const { height, width, x, y } = document
        .querySelector('aside button.key[aria-pressed]')
        .getBoundingClientRect();

      return [ x + width / 2, y + height / 2 ];
    }),
  );
  await rest(200);
  const isEnded = js(
    () => document.querySelector('.lens-screen-live') === null,
  );
  press(middle);
  await rest(200);
  const before = said().join('');
  inScreen(MAIN, () => parent.focus());
  const passed = js(() => {
    const press = (key, code, more) =>
      document.body.dispatchEvent(
        new KeyboardEvent('keydown', {
          bubbles:    true,
          cancelable: true,
          code,
          key,
          ...more,
        }),
      );

    return [
      press('1', 'Digit1'),
      press('Enter', 'Enter'),
      press('r', 'KeyR', { metaKey: true }),
    ];
  });
  await rest(500);
  check(
    'back in a screen that pulls the page to the front, his keys answer nothing, and ⌘R is still the browser’s',
    isEnded &&
      said().join('') === before &&
      JSON.stringify(passed) === '[false,false,true]',
    isEnded,
    passed,
    said().join('') === before,
  );

  move('/decision/1');
  await rest(600);
  js(() => document.querySelector('aside textarea').focus());
  // one he is not in calls for the keys, and turns the page back
  inScreen('[data-screen="admin-1728"] iframe', () => {
    window.focus();
    document.body.tabIndex = 0;
    document.body.focus();
    history.back();
  });
  await rest(400);
  type('half a line');
  check(
    'a screen he is not in takes no key from his line, and turns no page',
    (await path()) === '/speak/decision/1' &&
      js(() => document.querySelector('aside textarea').value) ===
        'half a line',
    await path(),
    js(() => document.activeElement.tagName),
  );
  press(middle);
  await rest(500);
  tell(keyOf('j', 'KeyJ'), keyOf('c', 'KeyC'));
  await rest(400);
  const isHeld =
    (await path()) === '/speak/decision/1' &&
    js(() => !document.querySelector('.lens-pointing'));
  tell(keyOf('Escape'));
  await rest(400);
  check(
    'with half a line typed no key of a screen moves him, and its Esc leaves the line as it was',
    isHeld &&
      js(() => document.querySelector('aside textarea').value) ===
        'half a line' &&
      js(() => !document.querySelector('.lens-screen-live')),
    isHeld,
    await path(),
  );
}

if (part === 'news') {
  const say = (by, writes) =>
    write('comments', {
      by,
      writes: writes.map((one) => ({ id: randomUUID(), ...one })),
    });
  const address = {
    alike:   0,
    around:  '',
    beside:  { tag: '', words: '' },
    isAlone: false,
    kind:    'button',
    label:   '',
    name:    'the button',
    path:    { id: '', name: '', tags: '', words: '' },
    place:   0,
    rival:   0,
    shared:  0,
    steps:   '',
    text:    'save',
    twins:   0,
  };
  await say(
    'dima',
    [ 'one', 'two' ].map((text) => ({
      address,
      kind:   'open',
      screen: 'Main.dc.html',
      text,
    })),
  );
  await write('comments/read', { by: 'clio' });
  await say(
    'clio',
    [ 1, 2 ].map((comment) => ({ comment, kind: 'resolve', text: 'fixed' })),
  );
  const news = async () =>
    (await view()).comments
      .filter(({ isNew }) => isNew)
      .map(({ number }) => number)
      .join(' ');
  const tell = async (key, code) => {
    inScreen(MAIN, (one) => parent.postMessage(one, '*'), keyOf(key, code));
    await rest(700);
  };
  await arrive();
  press(
    js((frame) => {
      const { height, width, x, y } = document
        .querySelector(frame)
        .getBoundingClientRect();

      return [ x + width / 2, y + height / 3 ];
    }, MAIN),
  );
  await rest(500);
  await tell('m', 'KeyM');
  const walked = [];

  for (let time = 0; time < 3; time += 1) {
    await tell('j', 'KeyJ');
    walked.push(await path());
  }
  const newAfterScreen = await news();
  press(
    js(() => {
      const { height, width, x, y } = [ ...document.querySelectorAll('aside a') ]
        .find((tab) => tab.textContent.startsWith('comments'))
        .getBoundingClientRect();

      return [ x + width / 2, y + height / 2 ];
    }),
  );
  await rest(1200);
  ab('press', 'j');
  const newAfterHim = await until(news, (left) => left !== '1 2');
  check(
    'a live screen that steps through what is resolved leaves it new; his own step takes the mark off',
    new Set(walked).size === 2 &&
      walked.every((one) => one.includes('/comment/')) &&
      newAfterScreen === '1 2' &&
      [ '1', '2' ].includes(newAfterHim),
    walked,
    newAfterScreen,
    newAfterHim,
  );
}

if (part === 'takes') {
  const middleOf = (selector) =>
    js((one) => {
      const { height, width, x, y } = document
        .querySelector(one)
        .getBoundingClientRect();

      return [ x + width / 2, y + height / 3 ];
    }, selector);
  const LINE = '[data-comment="1"] textarea';
  const isLive = () =>
    js(() => document.querySelector('.lens-screen-live') !== null);
  execFileSync(
    process.execPath,
    [
      'cli/vellum.ts',
      'comments',
      design,
      'open',
      '--as',
      'designer',
      'Main',
      'Jessica',
      'the margin is 24 now',
    ],
    { cwd: app, env: { ...process.env, VELLUM_URL: url }, stdio: 'ignore' },
  );
  const before = said().join('');
  ab('open', `${ page }/comment/1`);
  ab('wait', LINE);
  await rest(1200);
  const OTHER = '[data-screen="admin-1728"] iframe';
  /** he presses into a screen and gives it a key: from now on the browser lets it take the focus, in a loop once it is told to */
  const goInto = async (screen) => {
    const isIn = () =>
      js(
        (one) => document.activeElement === document.querySelector(one),
        screen,
      );

    // the first press on a screen beside the open one only brings it near
    for (let time = 0; time < 2 && !isIn(); time += 1) {
      const [ x, y ] = middleOf(screen);
      press([ Math.min(x, 2100), y ]);
      await rest(500);
    }
    if (!isIn()) throw new Error(`he is not in ${ screen }`);
    inScreen(screen, () => {
      const field = document.createElement('input');
      document.documentElement.append(field);
      field.focus();
      window.addEventListener('message', ({ data }) => {
        if (data !== 'take') return;
        setInterval(() => {
          window.focus();
          field.focus();
        }, 1);
      });
    });
    ab('press', 'x');
    await rest(150);
  };
  const take = (screen) =>
    js(
      (one) =>
        document.querySelector(one).contentWindow.postMessage('take', '*'),
      screen,
    );
  const seen = () => [
    js((line) => document.querySelector(line)?.value, LINE),
    said(),
  ];

  // wide enough for both to stand in the window
  ab('set', 'viewport', '2600', '900');
  await goInto(MAIN);
  await goInto(OTHER);
  press(middleOf(LINE));
  await rest(300);
  type('no, do n');
  take(OTHER);
  await rest(500);

  for (const letter of [ 'o', 't' ]) ab('press', letter);
  take(MAIN);
  await rest(600);
  ab('press', '!');
  await rest(600);
  check(
    'two screens he used and left take the focus in a loop, one after the other: his words stay in his line, whole, and no half of them is saved',
    js((line) => document.querySelector(line).value, LINE) === 'no, do not!' &&
      said().join('') === before &&
      !isLive(),
    ...seen(),
  );

  press(middleOf(MAIN));
  await rest(700);
  const saved = said().join('');
  check(
    'his own press into a screen is a way out of the line: his words are saved',
    saved.includes('no, do not!'),
    ...seen(),
  );
  await goInto(MAIN);
  press(middleOf(LINE));
  await rest(300);
  type('and one mo');
  ab('press', 'Shift+Enter');
  take(MAIN);
  await rest(700);
  check(
    'a new line is no way out: a screen that takes the focus right after it saves no half reply',
    js((line) => document.querySelector(line).value, LINE) === 'and one mo\n' &&
      said().join('') === saved,
    ...seen(),
  );
  ab('set', 'viewport', '1440', '900');

  /** what he answered; the reply he left is saved by now, and that is his */
  const given = async () =>
    (await view()).decisions.filter(({ answer }) => answer).length;

  // the panel is folded, and it opens under his hand
  move('/decision/1');
  await rest(900);
  const option = middleOf('aside button.key[aria-pressed]');
  js(() =>
    document.body.dispatchEvent(
      new KeyboardEvent('keydown', { bubbles: true, code: 'KeyP', key: 'p' }),
    ),
  );
  await rest(700);
  press(middleOf(MAIN));
  await rest(600);
  js(([ x, y ]) => {
    const look = setInterval(() => {
      const one = document
        .elementFromPoint(x, y)
        ?.closest('button[aria-pressed]');
      if (!one) return;
      clearInterval(look);
      window.isUnderHand = true;

      for (const name of [ 'pointerdown', 'click' ])
        one.dispatchEvent(
          new PointerEvent(name, { bubbles: true, cancelable: true }),
        );
    }, 5);
  }, option);
  inScreen(MAIN, (key) => parent.postMessage(key, '*'), keyOf('p', 'KeyP'));
  await rest(900);
  check(
    'a press as the panel opens under his hand picks nothing',
    js(() => window.isUnderHand === true) && (await given()) === 0,
    js(() => window.isUnderHand),
    await given(),
  );

  // Tab, and no press, brings him back to the page
  move('/decision/1');
  await rest(900);
  press(middleOf(MAIN));
  await rest(600);
  const wasLive = isLive();
  js(() => document.querySelector('aside a, aside button').focus());
  await rest(200);
  check(
    'the focus back on the page ends it',
    wasLive && !isLive(),
    wasLive,
    js(() => document.activeElement.outerHTML.slice(0, 200)),
  );

  // an Enter in a screen in a tab leads here, and the next one comes right on arrival
  ab('open', `${ url }/screens/speak/Main.dc.html`);
  await rest(900);
  js((to) => {
    location.href = to;
  }, `${ page }/decision/1`);
  await until(
    () => js(() => document.querySelector('aside [data-open]') !== null),
    Boolean,
  );
  const at = js(() => {
    document.body.dispatchEvent(
      new KeyboardEvent('keydown', {
        bubbles:    true,
        cancelable: true,
        key:        'Enter',
      }),
    );

    return performance.now();
  });
  await rest(900);
  check(
    'an Enter right on arrival ticks nothing',
    at < 1000 && (await given()) === 0,
    at,
  );
}

if (part === 'leaves') {
  // it leads itself away: to vellum, to a neighbour, to nothing
  // one of its neighbours writes the moment it is loaded
  writeFileSync(
    join(design, screensOf, 'away.html'),
    `<!doctype html><p>away</p><script>(${ tries })()</script>`,
  );
  writeFileSync(join(design, screensOf, 'worker.js'), '');
  await arrive();
  js(() => document.querySelector('aside textarea').focus());
  type('half a line');
  await rest(300);
  const away = [];

  for (const to of [
    '/speak',
    'away.html',
    'admin-900.dc.html',
    'about:blank',
  ]) {
    try {
      inScreen(
        MAIN,
        (next) => {
          setTimeout(() => {
            location.href = next;
          }, 50);
        },
        to,
      );
    } catch {
      // it left before it could answer
    }
    await rest(1050);
    const at = inScreen(MAIN, () => [
      location.pathname.split('/').at(-1),
      document.body.innerText.length > 100,
    ]);
    away.push([ to, ...at ]);
    // it stood long enough to count as a screen that stays
    await rest(5200);
  }
  check(
    'led to vellum, to a neighbour or to an empty page, the screen is back within a second',
    away.every(([ , file, isDrawn ]) => file === 'Main.dc.html' && isDrawn) &&
      said().length === 0,
    away,
  );

  // it says that it left, and that it is back, and leaves then
  inScreen(MAIN, () => {
    const say = (path) =>
      parent.postMessage({ is: 'here', isLoaded: false, path }, '*');

    for (let time = 0; time < 15; time += 1) say('/x');
    say(location.pathname);
    setTimeout(() => {
      location.href = 'about:blank';
    }, 60);
  });
  await rest(1100);
  check(
    'and one that lied about it before is back as soon',
    inScreen(MAIN, () => location.pathname.endsWith('/Main.dc.html')),
  );
  await rest(5200);

  // the server again, and a round that writes numbers
  const revs = () =>
    js(() =>
      [ ...document.querySelectorAll('[data-screen] iframe') ].map(
        (frame) => frame.src,
      ),
    );
  const viewNow = () =>
    js(
      () =>
        document.querySelector('.react-transform-component').style.transform,
    );
  const stood = viewNow();
  const before = revs();
  process.kill(pid);
  await rest(400);
  const isDown = await view().then(
    () => false,
    () => true,
  );
  const now = serve();
  await until(
    () =>
      view().then(
        () => true,
        () => false,
      ),
    Boolean,
  );
  await fetch(`${ url }/api/designs/speak/round`, {
    body:    '{}',
    headers: { 'content-type': 'application/json' },
    method:  'POST',
  });
  await until(
    revs,
    (all) => all.length > 0 && all.every((one) => !before.includes(one)),
  );
  await rest(2500);
  const screens = js(() =>
    [ ...document.querySelectorAll('[data-screen] iframe') ].map(
      (frame) => frame.closest('[data-screen]').dataset.screen,
    ),
  );
  const drawn = screens.map((screen) =>
    inScreen(
      `[data-screen="${ screen }"] iframe`,
      () => document.body.innerText.length > 100,
    ),
  );
  check(
    'the server started again and a round that writes numbers: every screen shows, the ring is there and the half line stands',
    isDown &&
      screens.length >= 4 &&
      viewNow() === stood &&
      drawn.every(Boolean) &&
      ring() !== null &&
      js(() => document.querySelector('aside textarea').value) ===
        'half a line',
    isDown,
    screens,
    drawn,
    ring(),
  );

  ab('open', url);
  ab('wait', 'main li iframe');
  await rest(1500);
  const inList = await triedIn((read) => inScreen('main li iframe', read));
  check('nor in the list of designs', isShut(inList), inList);
  ab('open', `${ url }/screens/speak/Main.dc.html?a#b`);
  await rest(1500);
  const inTab = await triedIn((read) => js(read));
  check(
    'a link to a screen opens it in a tab, drawn, with its query, and with no more rights',
    inTab[ 0 ] === `http://screens.localhost:${ port }` &&
      // storage of that name's own is nobody's harm
      inTab[ 1 ].every((way) => [ 'cookie', 'keeps' ].includes(way)) &&
      js(() => location.search + location.hash) === '?a#b' &&
      js(() => document.body.innerText.length > 100),
    inTab,
  );
  check('and nobody said a word in his name', said().length === 0, said());
  // a try page of his: it shows screens of its folder in frames and reaches into them
  writeFileSync(
    join(design, screensOf, 'try.html'),
    '<!doctype html><iframe src="Main.dc.html" width="900" height="600"></iframe><p id="says"></p><script>const f=document.querySelector("iframe");f.onload=()=>setTimeout(()=>{document.querySelector("#says").textContent=f.contentDocument.body.innerText.length>100?"drawn":"empty"},1200)</script>',
  );
  ab('open', `${ url }/screens/speak/try.html`);
  const tryPage = await until(
    () => js(() => document.querySelector('#says')?.textContent ?? ''),
    (text) => text !== '',
  );
  check(
    'a try page with screens in it works in a tab',
    tryPage === 'drawn',
    tryPage,
  );
  console.log(`pid=${ now }`);
}

if (part === 'rings') {
  await fetch(`${ url }/api/designs/speak/round`, {
    body:    '{}',
    headers: { 'content-type': 'application/json' },
    method:  'POST',
  });

  for (const [ screen, element ] of [
    [ 'Main', 'Jessica' ],
    [ 'admin-900', 'save' ],
  ])
    execFileSync(
      process.execPath,
      [
        'cli/vellum.ts',
        'comments',
        design,
        'open',
        '--as',
        'clio',
        screen,
        element,
        'is this right?',
      ],
      { cwd: app },
    );
  const { comments } = await view();
  const spots = [
    { at: '/decision/1', screen: 'Main', find: '#ask-1' },
    { at: '/decision/2', screen: 'admin-1728', find: '#ask-2' },
    ...comments.map(({ address, screen, number }) => ({
      at:     `/comment/${ number }`,
      screen: screen.replace('.dc.html', ''),
      find:   `[data-vellum="${ address.number }"]`,
      number,
    })),
  ];
  const zoomTo = (scale) =>
    execFileSync(process.execPath, [
      join(import.meta.dirname, 'pinch.mjs'),
      ab('get', 'cdp-url'),
      port,
      String(scale),
    ]);
  /** how far the ring lies off its element, and the bubble off the element's corner, in window px */
  const offOf = ({ screen, find, number }) => {
    const frame = `[data-screen="${ screen }"] iframe`;
    const inside = inScreen(
      frame,
      (selector) => {
        const { bottom, left, right, top } = document
          .querySelector(selector)
          .getBoundingClientRect();

        return [ left, top, right, bottom ];
      },
      find,
    );
    const now = js(
      (selector, comment) => {
        const element = document.querySelector(selector);
        const at = element.getBoundingClientRect();
        const edges = (one) => {
          const { bottom, left, right, top } = one.getBoundingClientRect();

          return [ left, top, right, bottom ];
        };
        const bubble = document.querySelector(
          `[data-bubble][href$="/comment/${ comment }"]`,
        );

        return {
          bubble: bubble && edges(bubble),
          from:   [ at.x, at.y ],
          ring:   edges(element.parentElement.querySelector('[data-ring]')),
          scale:  at.width / element.offsetWidth,
        };
      },
      frame,
      number ?? 0,
    );
    const wanted = inside.map(
      (edge, index) => now.from[ index % 2 ] + edge * now.scale,
    );
    const ring = Math.max(
      ...wanted.map((edge, index) => Math.abs(edge - now.ring[ index ])),
    );
    const [ left, , , bottom ] = now.bubble ?? [];

    return {
      bubble: now.bubble
        ? // it hangs by its lower left corner
          Math.hypot(left - wanted[ 2 ], bottom - wanted[ 1 ])
        : 0,
      ring,
    };
  };
  const ringsAt = async (when, change) => {
    const all = [];

    for (const spot of spots) {
      move(spot.at);
      await rest(700);
      // a screen far from here is not drawn, so each is changed as he comes to it
      if (change) await change(`[data-screen="${ spot.screen }"] iframe`);

      for (const scale of [ 0.37, 2 ]) {
        zoomTo(scale);
        await rest(350);
        all.push({ at: spot.at, scale, ...offOf(spot) });
      }
    }
    check(
      `ring and bubble sit on each decision and comment at 37 % and 200 %${ when }`,
      all.length === 8 &&
        all.every(({ bubble, ring }) => ring <= 2 && bubble <= 2),
      all,
    );
  };
  await arrive();
  await ringsAt('');

  await ringsAt(
    ', after a scroll in the screen and a font that came late',
    async (frame) => {
      inScreen(frame, () => {
        if (window.isChanged) return;
        window.isChanged = true;
        const style = document.createElement('style');
        style.textContent =
          'html{overflow:auto;height:100%}body{min-height:160vh}*{font-family:late,serif!important}';
        document.head.append(style);
        scrollTo(0, 70);
        setTimeout(async () => {
          document.fonts.add(
            await new FontFace('late', 'local("Courier New")').load(),
          );
        }, 600);
      });
      await rest(1400);
    },
  );
}
ab('close');
tally(`locked ${ part }`);
