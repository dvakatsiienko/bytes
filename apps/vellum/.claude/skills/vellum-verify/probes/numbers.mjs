// numbers.mjs all <port> <design> <pid> <session> — the numbers of the comments on the screens, on or off by `n` and its button: far out, over a reload, with
// one opened from the panel, and with `c`. By real presses. One `✅` or `🐞` line a check.
import { drive, fromKit } from './drive.mjs';

const { design, port, session } = fromKit('all');
const {
  ab,
  check,
  js,
  key,
  page,
  press,
  rest,
  tally,
  type,
  until,
  vellumOrThrow,
  view,
} = drive(port, design, session);

const open = (words) =>
  vellumOrThrow([
    'comments',
    design,
    'open',
    '--as',
    'clio',
    'Main',
    'Jessica',
    words,
  ]);

for (const words of [ 'one?', 'two?', 'three?', 'four?' ]) open(words);
const { comments } = await view();
const numbers = comments.map(({ number }) => String(number)).toSorted();
vellumOrThrow(
  [ 'comments', design, 'answer', '--as', 'clio' ],
  `#${ numbers[ 0 ] } resolve done\n`,
);

const seen = () =>
  js(() => ({
    counted: document.querySelectorAll('[data-crowd]').length,
    numbers: [ ...document.querySelectorAll('[data-bubble]') ]
      .filter((one) => one.checkVisibility())
      .map((one) => one.dataset.bubble)
      .toSorted(),
    panel: [ ...document.querySelectorAll('[data-comment], [role=tab]') ]
      .map((one) => one.innerText)
      .join(' '),
    path: location.pathname,
    says: document.querySelector('button[aria-label$="all comments"]')
      ?.ariaLabel,
  }));
const middle = (selector) =>
  js((wanted) => {
    const { height, width, x, y } = document
      .querySelector(wanted)
      .getBoundingClientRect();

    return [ x + width / 2, y + height / 2 ];
  }, selector);

ab('set', 'viewport', '1440', '900');
// the resolved one was seen, so it is off the screens
ab('open', `${ page }/comments`);
ab('wait', '[data-comment]');
await rest(900);
js(() =>
  [ ...document.querySelectorAll('button') ]
    .find((one) => one.innerText.trim() === 'mark all read')
    ?.click(),
);
await rest(600);
const [ , ...open4 ] = numbers;
const shows = ({ counted, numbers: shown }, wanted) =>
  counted === 0 && JSON.stringify(shown) === JSON.stringify(wanted);
const go = async (path) => {
  ab('open', `${ page }${ path }`);
  ab('wait', '[data-comment]');
  await rest(900);

  return seen();
};
const pressed = async (name) => {
  key(name);
  await rest(300);

  return seen();
};
const button = 'button[aria-label$="all comments"]';
const far = await go('/comments');
check(
  'far out each open one has its number, a resolved one none, with nothing pressed',
  shows(far, open4) && far.says === 'hide all comments',
  far,
);
const off = await pressed('n');
const reloaded = await go('/comments');
check(
  '`n` takes every trace of them off the screens and leaves the panel as it was, over a reload too',
  [ off, reloaded ].every(
    (one) =>
      shows(one, []) &&
      one.says === 'show all comments' &&
      one.panel === far.panel,
  ),
  off,
  reloaded,
);
const own = await go(`/comment/${ open4[ 1 ] }`);
check(
  'with them off, one he opened from the panel shows its own number',
  shows(own, [ open4[ 1 ] ]),
  own,
);
await pressed('c');
const adding = await pressed('Escape');
check('`c` turns them all on', shows(adding, open4), adding);
await go('/comments');
press(middle(button));
await rest(300);
const byButton = await seen();
press(middle(button));
await rest(300);
const back = await seen();
press(middle(`[data-bubble="${ open4[ 0 ] }"]`));
await rest(900);
const opened = await seen();
check(
  'its button does the same, and far out a number opens its comment',
  shows(byButton, []) &&
    shows(back, open4) &&
    opened.path.endsWith(`/comment/${ open4[ 0 ] }`),
  byButton,
  back,
  opened,
);
js(() => document.querySelector('[data-comment] textarea').focus());
type('n');
await rest(300);
const inLine = await seen();
const typed = await until(
  () => js(() => document.querySelector('[data-comment] textarea').value),
  Boolean,
);
check(
  'in a line `n` is a letter',
  shows(inLine, open4) && typed === 'n',
  inLine,
  typed,
);
tally('numbers');
