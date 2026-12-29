// numbers.mjs all <port> <design> <pid> <session> — the number of every comment at once, by `n` and its button: far out, where one mark counts them, and
// of resolved ones, which are off the screens. By real presses. One `✅` or `🐞` line a check.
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
    counted: [ ...document.querySelectorAll('[data-crowd]') ].map(
      (one) => one.innerText,
    ),
    isOn: document
      .querySelector('button[aria-label="show all comments"]')
      ?.getAttribute('aria-pressed'),
    numbers: [ ...document.querySelectorAll('[data-bubble]') ]
      .filter((one) => one.checkVisibility())
      .map((one) => one.dataset.bubble)
      .toSorted(),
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
ab('open', `${ page }/comments`);
ab('wait', '[data-crowd]');
await rest(900);
const far = await seen();
key('n');
await rest(300);
const all = await seen();
key('n');
await rest(300);
const again = await seen();
press(middle('button[aria-label="show all comments"]'));
await rest(300);
const byButton = await seen();
const isEach = ({ counted, isOn, numbers: shown }) =>
  counted.length === 0 &&
  isOn === 'true' &&
  JSON.stringify(shown) === JSON.stringify(numbers);
check(
  'far out one mark counts them; `n` shows the number of each, a resolved one too, `n` hides them, and its button does the same',
  far.counted.length === 1 &&
    far.numbers.length === 0 &&
    isEach(all) &&
    JSON.stringify(again) === JSON.stringify(far) &&
    isEach(byButton),
  far,
  all,
  again,
  byButton,
);

ab('open', `${ page }/comment/${ numbers[ 1 ] }`);
ab('wait', `[data-ring="${ numbers[ 1 ] }"]`);
await rest(700);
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
  inLine.isOn === 'false' && typed === 'n',
  inLine,
  typed,
);
tally('numbers');
