// undo.mjs all <port> <design> <pid> <session> — a row that opens wherever it is clicked, the panel put away and back, `r`, and the
// undo of what he took back or threw away, by real presses. One `✅` or `🐞` line a check, the pid of the server last.
import { spawnSync } from 'node:child_process';

import { app, drive, fromKit } from './drive.mjs';

const { design, pid, port, session } = fromKit('all');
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
} = drive(port, design, session);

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
const decided = async () => (await view()).asks[ 0 ].answer?.youDecide;
const pick = async (index) => (await view()).asks[ index ].answer?.pick;

ab('set', 'viewport', '1440', '900');
ab('open', `${ page }/ask/1`);
ab('wait', 'aside');
await rest(1500);

// the list of keys goes with a press elsewhere, on a screen too
const isListed = () => js(() => document.querySelector('[data-keys]') !== null);
const pressAt = ([ x, y ]) => {
  ab('mouse', 'move', String(x), String(y));
  ab('mouse', 'down');
  ab('mouse', 'up');
};
/** each of its corners is seen: the panel cuts what stands out of it */
const isWhole = () =>
  js(() => {
    const list = document.querySelector('[data-keys]');
    const { bottom, left, right, top } = list.getBoundingClientRect();

    return [ left + 12, right - 12 ].every((x) =>
      [ top + 12, bottom - 12 ].every((y) =>
        list.contains(document.elementFromPoint(x, y)),
      ),
    );
  });
const lists = [];
const whole = [];

for (const elsewhere of [ '[data-ring]', 'button[aria-label=keys]' ]) {
  pressAt(spotOf('button[aria-label=keys]'));
  await rest(200);
  const opened = isListed();
  whole.push(isWhole());
  pressAt(spotOf('[data-keys]'));
  await rest(200);
  const inside = isListed();
  pressAt(spotOf(elsewhere));
  await rest(300);
  lists.push([ opened, inside, isListed() ]);
}
check(
  'the list of keys stands whole in the panel',
  whole.every(Boolean),
  JSON.stringify(whole),
);
check(
  'the list of keys: a press in it leaves it, one on a screen or its own button puts it away',
  lists.every(([ opened, inside, after ]) => opened && inside && !after),
  JSON.stringify(lists),
);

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
  '`p` gives the screens the whole window, and no key answers behind it',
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
press(spotOf('[data-panel-fold]'));
await until(isFolded, (is) => !is);
await rest(400);
check(
  'its button brings it back, the same ask open and its line drawn',
  !isFolded() &&
    (await path()) === 'ask/1' &&
    js(() => !document.querySelector('[data-leader]').hasAttribute('hidden')),
);
// he looks somewhere else on the screens, and puts the panel away there
const viewNow = () =>
  js(
    () => document.querySelector('.react-transform-component').style.transform,
  );
js(() => {
  document.querySelector('.react-transform-wrapper').dispatchEvent(
    new WheelEvent('wheel', {
      bubbles:    true,
      cancelable: true,
      clientX:    500,
      clientY:    400,
      deltaY:     2600,
    }),
  );
});
await rest(400);
const looked = viewNow();
key('p');
await rest(800);
const away = viewNow();
key('p');
await rest(800);
check(
  'a view he made by hand stays as the panel goes and comes',
  looked === away && looked === viewNow(),
  looked,
  away,
  viewNow(),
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
    [
      'cli/vellum.ts',
      'comments',
      design,
      'open',
      '--as',
      'clio',
      ...line,
      words,
    ],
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
press(spotOf('[data-screen=admin-1728]'));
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
const own = async () =>
  (await view()).comments.find(({ words }) => words[ 0 ].by === 'dima');
const { number: his } = (await until(own, Boolean)) ?? {};
move(`/comment/${ his }`);
await rest(500);
const hint = js(() => document.querySelector('[data-resolve]')?.title);
key('r');
const settled = await until(own, (one) => one?.state === 'resolved');
move(`/comment/${ his }`);
await rest(500);
await pressButton('reopen');
const mine = await until(own, (one) => one?.state === 'open');
check(
  '`r` settles his own comment that nobody answered, and «reopen» has it back, his to take back',
  hint === 'settle (r)' &&
    settled?.state === 'resolved' &&
    mine?.state === 'open' &&
    mine.canRemove,
  hint,
  settled,
  mine,
);
await pressButton('take back');
await until(view, ({ comments }) => comments.length === 3);
// the ids of the lines that took it away and gave it back are no part of how it stands
const shown = ({ fold: _fold, ...comment } = {}) => comment;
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
    JSON.stringify(shown(back)) === JSON.stringify(shown(mine)) &&
    offers().length === 0,
  offered,
  back,
);

// the panel away, its open comment pressed on the screen
move(`/comment/${ mine?.number }`);
await rest(800);
key('p');
await until(isFolded, (is) => is);
await rest(500);
js((number) => {
  [ ...document.querySelectorAll('.lens-bubble') ]
    .find((one) => one.innerText.trim() === String(number))
    .click();
}, mine?.number);
await rest(300);
check('the bubble of the open comment brings the panel back', !isFolded());

// a press thrown away while the server is gone, and wanted again
move('/ask/1');
await rest(600);
process.kill(pid);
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
// it is news again once the server did not answer it
const isKept = await until(
  () => js(() => !!document.querySelector('[data-unsaved]')),
  Boolean,
);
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

// thrown away, and a newer one landed since: it does not come back on top of it
process.kill(again);
await rest(500);
key('1');
await until(
  () => js(() => document.querySelectorAll('[data-unsaved]').length),
  (many) => many === 1,
);
await pressButton('throw away');
await rest(200);
key('0');
await rest(200);
const last = serve();
await until(
  () => decided().catch(() => undefined),
  (now) => now === true,
);
await pressButton('undo');
await rest(1500);
check(
  'one that something newer stands on already waits for him instead',
  (await decided()) &&
    js(() =>
      document
        .querySelector('[data-unsaved]')
        ?.innerText.includes('saved already'),
    ),
  await pick(0),
  js(() => document.querySelector('[data-unsaved]')?.innerText),
);
await pressButton('throw away');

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
  stood > 0 && offers().length === 0 && !states.includes(mine?.number),
  stood,
  offers(),
  states,
);
ab('close');
console.log(`pid=${ last }`);
tally('undo');
