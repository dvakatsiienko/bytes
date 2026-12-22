// undo.mjs all <port> <job> <pid> <session> — a row that opens wherever it is clicked, the panel put away and back, `r`, and the
// undo of what he took back or threw away, by real presses. One `✅` or `🐞` line a check, the pid of the server last.
import { spawnSync } from 'node:child_process';

import { app, drive } from './drive.mjs';

const [ , port, job, pid, session ] = process.argv.slice(2);
if (!(port && job && pid && session)) {
  console.error('undo: all <port> <job> <pid> <session>');
  process.exit(2);
}
const {
  ab,
  check,
  js,
  key,
  move,
  page,
  press,
  pressButton,
  rest,
  serve,
  tally,
  type,
  until,
  view,
} = drive(port, job, session);

const path = () => js(() => location.pathname.split('/').slice(2).join('/'));
const at = (wanted) => until(path, (now) => now === wanted);
const spotOf = (selector) =>
  js((wanted) => {
    const box = document.querySelector(wanted)?.getBoundingClientRect();

    return box && [ box.x + box.width / 2, box.y + box.height / 2 ];
  }, selector);
const isFolded = () => js(() => !document.querySelector('aside'));
const offers = () =>
  js(() =>
    [ ...document.querySelectorAll('[data-undo] li span') ].map(
      (one) => one.innerText,
    ),
  );
const pick = async (index) => (await view()).asks[ index ].answer?.pick;

ab('set', 'viewport', '1440', '900');
ab('open', `${ page }/ask/1`);
ab('wait', 'aside');
await rest(1500);

// the words of a closed ask: a drag selects them, a click opens it
const box = js(() => {
  const { height, x, y } = document
    .querySelector('[data-ask=ask-3] [data-question]')
    .getBoundingClientRect();

  return { x: x + 40, y: y + height / 2 - 6 };
});
ab('mouse', 'move', String(box.x), String(box.y));
ab('mouse', 'down');
ab('mouse', 'move', String(box.x + 60), String(box.y));
ab('mouse', 'move', String(box.x + 120), String(box.y));
ab('mouse', 'up');
await rest(300);
const selected = js(() => getSelection().toString());
check(
  'a drag over a closed question selects its words and opens nothing',
  selected.length > 5 && (await path()) === 'ask/1',
  selected,
  await path(),
);
press([ box.x - 20, box.y ]);
check('a click beside them opens it', (await at('ask/3')) === 'ask/3');

// the panel put away: nothing in it answers unseen
move('/ask/1');
await rest(500);
key('p');
await until(isFolded, (is) => is);
const wide = js(
  () => document.querySelector('.react-transform-wrapper').clientWidth,
);
key('1');
key('Enter');
await rest(500);
check(
  '`p` gives the boards the whole window, and no key answers behind it',
  isFolded() && wide === 1440 && (await pick(0)) === undefined,
  wide,
  await pick(0),
);
check(
  'the line goes with it, the ring stays',
  js(
    () =>
      document.querySelector('[data-leader]').hasAttribute('hidden') &&
      !!document.querySelector('[data-ring]'),
  ),
);
press(spotOf('[data-fold]'));
await until(isFolded, (is) => !is);
await rest(400);
check(
  'its button brings it back, the same ask open and its line drawn',
  !isFolded() &&
    (await path()) === 'ask/1' &&
    js(() => !document.querySelector('[data-leader]').hasAttribute('hidden')),
);
key('p');
await rest(300);
key('j');
await rest(300);
check('and so does `j`', !isFolded() && (await path()) === 'ask/1');

// comments: three of an agent, one of his
const say = (words, ...line) =>
  spawnSync(
    'node',
    [ 'cli/vellum.ts', 'comments', job, 'open', '--as', 'clio', ...line, words ],
    { cwd: app },
  );
say('one?', 'Main', 'Jessica');
say('two?', 'admin-1728', 'save');
say('three?', 'admin-900', 'save');
move('/comment/3');
await until(
  () => js(() => !!document.querySelector('[data-resolve]')),
  (is) => is,
);
await rest(500);
key('r');
await at('comment/2');
key('r');
await rest(700);
let states = (await view()).comments.map(({ state }) => state);
check(
  '`r` resolves and the next opens; a second one of the same hand resolves nothing',
  (await path()) === 'comment/2' && states.join() === 'open,open,resolved',
  await path(),
  states,
);

// his own, by hand, then taken back and wanted again
key('c');
press(spotOf('[data-board=admin-1728]'));
await until(
  () => js(() => document.activeElement.tagName),
  (tag) => tag === 'TEXTAREA',
);
check(
  'the comment’s line says what Enter does',
  js(() =>
    document
      .getElementById(document.activeElement.getAttribute('aria-describedby'))
      ?.innerText.startsWith('Enter saves it'),
  ),
);
type('make it calm');
key('Enter');
key('Escape');
const mine = (
  await until(view, ({ comments }) => comments.length === 4)
).comments.find(({ words }) => words[ 0 ].by === 'dima');
move(`/comment/${ mine?.number }`);
await rest(500);
await pressButton('take back');
await until(view, ({ comments }) => comments.length === 3);
const offered = offers();
const isAway = (await view()).comments.length === 3;
await pressButton('undo');
const back = (
  await until(view, ({ comments }) => comments.length === 4)
).comments.find(({ number }) => number === mine?.number);
check(
  'a comment taken back comes back whole with «undo»',
  isAway &&
    offered.join() === `#${ mine?.number } is taken back` &&
    JSON.stringify(back) === JSON.stringify(mine) &&
    offers().length === 0,
  offered,
  back,
);

// a press thrown away while the server is gone, and wanted again
move('/ask/1');
await rest(600);
process.kill(Number(pid));
await rest(500);
key('2');
await until(
  () => js(() => document.querySelectorAll('[data-unsaved]').length),
  (many) => many === 1,
);
await pressButton('throw away');
await rest(300);
const isThrown = js(() => !document.querySelector('[data-unsaved]'));
const saysThrown = offers();
await pressButton('undo');
await rest(300);
const isKept = js(() => !!document.querySelector('[data-unsaved]'));
const again = serve();
const landed = await until(
  () => pick(0).catch(() => undefined),
  (now) => now === 1,
);
check(
  'a press thrown away comes back with «undo» and lands',
  isThrown && isKept && saysThrown.length === 1 && landed === 1,
  isThrown,
  saysThrown,
  isKept,
  landed,
);

// an offer ends by itself
await rest(600);
move(`/comment/${ mine?.number }`);
await rest(500);
await pressButton('take back');
await rest(1000);
ab('mouse', 'move', '300', '500');
const stood = offers().length;
await rest(10_500);
states = (await view()).comments.map(({ number }) => number);
check(
  'the offer ends by itself after ten seconds',
  stood === 1 && offers().length === 0 && !states.includes(mine?.number),
  stood,
  offers(),
  states,
);
ab('close');
console.log(`pid=${ again }`);
tally('undo');
