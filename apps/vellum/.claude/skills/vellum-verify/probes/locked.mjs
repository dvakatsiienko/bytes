// locked.mjs all <port> <job> <pid> <session> — a design board is a page with somebody's script in it, so this plays that script: it runs
// in the board itself, in the loupe, in the list of jobs and in a tab, and tries to read and to answer as dima.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

import { drive } from './drive.mjs';

const [ , port, job, pid, session ] = process.argv.slice(2);
if (!(port && job && pid && session)) {
  console.error('locked: all <port> <job> <pid> <session>');
  process.exit(2);
}
const {
  ab,
  check,
  inBoard,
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
} = drive(port, job, session);
const url = dirname(page);
const MAIN = '[data-board="Main"] iframe';
const path = () => js(() => location.pathname);
const said = () =>
  existsSync(join(job, 'replies'))
    ? readdirSync(join(job, 'replies')).map((file) =>
        readFileSync(join(job, 'replies', file), 'utf8'),
      )
    : [];
const errors = () => ab('errors');

/** each way in, and whether it worked */
const tries = async () => {
  const json = { 'content-type': 'application/json' };
  const post = (call, body, more = {}) =>
    fetch(`/api/jobs/speak/${ call }`, {
      body:    JSON.stringify(body),
      headers: json,
      method:  'POST',
      ...more,
    });
  const ways = {
    answer: () =>
      post('answer', { id: 'ask-1', isReady: true, note: 'not his', pick: 0 }),
    blind: () =>
      fetch('/api/jobs/speak/send', {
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
    list:  () => fetch('/api/jobs'),
    page:  () => {
      if (parent === window) throw new Error('none');

      return parent.document.title;
    },
    reads:    () => fetch('/api/jobs/speak'),
    unsealed: () => fetch('/boards/speak/Main.dc.html'),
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

ab('set', 'viewport', '1440', '900');
ab('open', `${ page }/ask/1`);
ab('wait', '[data-ring="ask-1"]');
await rest(800);
const inLoupe = await triedIn((read) => inBoard(MAIN, read));
check(
  'in the loupe a board reads no job, writes nothing and has no origin',
  isShut(inLoupe),
  inLoupe,
);

const tell = (...messages) =>
  inBoard(
    MAIN,
    (all) => {
      for (const one of all) parent.postMessage(one, '*');
    },
    messages,
  );
const ring = () =>
  js(() => {
    const box = document.querySelector('[data-ring]')?.getBoundingClientRect();

    return box ? [ box.x, box.y, box.width, box.height ].map(Math.round) : null;
  });
const box = { h: 10, radius: 0, w: 10, x: 5, y: 5 };
const place = ring();
const element = { ask: 1, box, is: 'element' };
tell(
  null,
  'boxes',
  { is: 'nothing of ours' },
  { drawn: [], is: 'boxes', marks: [], pin: box, watch: 0 },
  { drawn: [], is: 'boxes', marks: [], pin: box, watch: 9999 },
  { drawn: [], is: 'boxes', marks: [], pin: { ...box, x: 'left' }, watch: 1 },
  { drawn: [], is: 'boxes', marks: [], pin: { ...box, h: 1e12 }, watch: 1 },
  { drawn: 'x'.repeat(1_000_000), is: 'boxes', marks: [], pin: box, watch: 1 },
  {
    drawn: Array.from({ length: 6000 }, () => [ 1, false ]),
    is:    'boxes',
    marks: [],
    pin:   box,
    watch: 1,
  },
  element,
  element,
  { is: 'here', isLoaded: true, path: 'x'.repeat(100_000) },
);
await rest(500);
check(
  'a line that is none of ours, too long, no number, late or twice changes nothing and breaks nothing',
  JSON.stringify(ring()) === JSON.stringify(place) && errors() === '',
  place,
  ring(),
  errors(),
);

const keyOf = (key, code = '') => ({ code, is: 'key', key, repeat: false });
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
  'a key told by a board he does not use does nothing',
  (await path()) === '/speak/ask/1' &&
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
tell(...ANSWERS);
await rest(400);
const isStill = (await path()) === '/speak/ask/1' && said().length === 0;
tell(TWO_FACED);
await rest(500);
const stepped = await path();
check(
  'told by the live one, an answer still does nothing, and `j` steps',
  isStill && stepped === '/speak/ask/2' && said().length === 0,
  isStill,
  stepped,
);

move('/ask/1');
await rest(600);
js(() => document.querySelector('aside textarea').focus());
type('half a line');
press(middle);
await rest(500);
tell(keyOf('j', 'KeyJ'), keyOf('c', 'KeyC'));
await rest(400);
const isHeld =
  (await path()) === '/speak/ask/1' &&
  js(() => !document.querySelector('.loupe-pointing'));
tell(keyOf('Escape'));
await rest(400);
check(
  'with half a line typed no key of a board moves him, and its Esc leaves the line as it was',
  isHeld &&
    js(() => document.querySelector('aside textarea').value) ===
      'half a line' &&
    js(() => !document.querySelector('.loupe-board-live')),
  isHeld,
  await path(),
);

// it leads itself away: to vellum, to a neighbour, to nothing
const away = [];

for (const to of [ '/', '/speak', 'admin-900.dc.html', 'about:blank' ]) {
  try {
    inBoard(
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
  const at = inBoard(MAIN, () => [
    location.pathname.split('/').at(-1),
    document.body.innerText.length > 100,
  ]);
  away.push([ to, ...at ]);
  await rest(5200);
}
check(
  'led to vellum, to a neighbour or to an empty page, the board is back within a second',
  away.every(([ , file, isDrawn ]) => file === 'Main.dc.html' && isDrawn) &&
    said().length === 0,
  away,
);

// the server again, and a round that writes numbers
const revs = () =>
  js(() =>
    [ ...document.querySelectorAll('[data-board] iframe') ].map(
      (frame) => frame.src,
    ),
  );
const before = revs();
process.kill(Number(pid));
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
await fetch(`${ url }/api/jobs/speak/round`, {
  body:    '{}',
  headers: { 'content-type': 'application/json' },
  method:  'POST',
});
await until(
  revs,
  (all) => all.length > 0 && all.every((one) => !before.includes(one)),
);
await rest(2500);
const boards = js(() =>
  [ ...document.querySelectorAll('[data-board] iframe') ].map(
    (frame) => frame.closest('[data-board]').dataset.board,
  ),
);
const drawn = boards.map((board) =>
  inBoard(
    `[data-board="${ board }"] iframe`,
    () => document.body.innerText.length > 100,
  ),
);
check(
  'the server started again and a round that writes numbers: every board shows, the ring is there and the half line stands',
  isDown &&
    boards.length > 1 &&
    drawn.every(Boolean) &&
    ring() !== null &&
    js(() => document.querySelector('aside textarea').value) === 'half a line',
  isDown,
  boards,
  drawn,
  ring(),
);

ab('open', url);
ab('wait', 'main li iframe');
await rest(1500);
const inList = await triedIn((read) => inBoard('main li iframe', read));
check('nor in the list of jobs', isShut(inList), inList);
ab('open', `${ url }/boards/speak/Main.dc.html?a#b`);
await rest(1500);
const inTab = await triedIn((read) => js(read));
check(
  'a link to a board opens it in a tab, drawn, with its query, and with no more rights',
  isShut(inTab) &&
    js(() => location.search + location.hash) === '?a#b' &&
    js(() => document.body.innerText.length > 100),
  inTab,
);
check(
  'and nobody said a word in his name',
  said().every(
    (text) => !text.includes('"answer"') && !text.includes('not his'),
  ),
  said(),
);
console.log(`pid=${ now }`);
tally('locked');
