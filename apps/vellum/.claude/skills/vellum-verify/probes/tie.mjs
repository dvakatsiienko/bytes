// tie.mjs all <port> <design> <pid> <session> — what ties an open comment to its spot: the line and four corners on white, black and violet art, away
// once the view stood still, off and on by its number in the list and on the screen and by Esc. By real presses. One `✅` or `🐞` line a check.
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { drive, fromKit } from './drive.mjs';

const { design, port, session } = fromKit('all');
const { ab, check, js, page, press, rest, tally, until, vellumOrThrow, view } =
  drive(port, design, session);

const ART = { black: '#000', violet: 'oklch(0.56 0.26 314)', white: '#fff' };
const { screens: folder } = JSON.parse(
  readFileSync(join(design, 'decisions.json'), 'utf8'),
);
const main = join(design, folder, 'Main.dc.html');
writeFileSync(
  main,
  readFileSync(main, 'utf8')
    .replace(
      '</x-dc>',
      `${ Object.entries(ART)
        .map(
          ([ name, color ], index) =>
            `<div style="position:absolute;top:120px;left:${ 160 + index * 240 }px;width:240px;height:220px;background:${ color };z-index:9"><button style="position:absolute;left:70px;top:80px;width:100px;height:50px;color:#888">${ name } one</button></div>`,
        )
        .join(
          '',
        ) }<button id="walks" style="position:absolute;left:300px;top:420px;width:100px;height:50px">the walker</button></x-dc>`,
    )
    .replace(
      '</body>',
      `<script>setInterval(() => document.getElementById('walks')?.style.setProperty('margin-left', (Date.now() / 50) % 60 + 'px'), 50)</script></body>`,
    ),
);
await until(view, ({ screens }) => screens?.length > 0);

for (const name of Object.keys(ART))
  vellumOrThrow([
    'comments',
    design,
    'open',
    '--as',
    'clio',
    'Main',
    `${ name } one`,
    `on ${ name }?`,
  ]);
vellumOrThrow([
  'comments',
  design,
  'open',
  '--as',
  'clio',
  'Main',
  'the walker',
  'does it walk?',
]);
const { comments } = await view();
const walker = comments.at(-1).number;
const numbers = comments.slice(0, -1).map(({ number }) => number);
const [ one, two ] = numbers;

/** what he sees of it: away it is still there, with no ink */
const tie = () =>
  js(() => {
    const ring = document.querySelector('[data-ring]');
    const line = document.querySelector('[data-leader]');
    const inkOf = (part) => Number(part ? getComputedStyle(part).opacity : 0);

    const at = ring?.getBoundingClientRect();
    // the middle of each side is free, and so is the element
    const isClear =
      !!at &&
      [ ...ring.children ].every((corner) => {
        const { bottom, left, right, top } =
          corner.lastElementChild.getBoundingClientRect();
        const x = (left + right) / 2 < at.left + at.width / 2 ? left : right;
        const y = (top + bottom) / 2 < at.top + at.height / 2 ? top : bottom;

        return (
          right - left < at.width / 2 &&
          !(x > at.left && x < at.right) &&
          !(y > at.top && y < at.bottom)
        );
      });

    return {
      isClear,
      corners: ring?.children.length ?? 0,
      line:    inkOf(line),
      number:  ring?.dataset.ring,
      ring:    inkOf(ring),
    };
  });
const isSeen = ({ corners, isClear, line, ring }) =>
  corners === 4 && isClear && line === 1 && ring === 1;
const isAway = ({ line, ring }) => line === 0 && ring === 0;
const middle = (selector) =>
  js((wanted) => {
    const { height, width, x, y } = document
      .querySelector(wanted)
      .getBoundingClientRect();

    return [ x + width / 2, y + height / 2 ];
  }, selector);
const inList = (number) => `[data-comment="${ number }"] button[aria-pressed]`;
const onScreen = (number) => `[data-bubble="${ number }"]`;
const esc = () =>
  js(() =>
    dispatchEvent(
      new KeyboardEvent('keydown', {
        bubbles:    true,
        cancelable: true,
        code:       'Escape',
        key:        'Escape',
      }),
    ),
  );
const drag = async () => {
  ab('mouse', 'move', '500', '700');
  ab('mouse', 'down');
  ab('mouse', 'move', '520', '690');
  ab('mouse', 'move', '500', '700');
  // let go while it moves, the view would run on
  await rest(150);
  ab('mouse', 'up');
  await rest(300);
};
const open = async (number) => {
  ab('open', `${ page }/comment/${ number }`);
  ab('wait', `[data-ring="${ number }"]`);
  await rest(900);
};

ab('set', 'viewport', '1440', '900');
const looks = [];

for (const number of numbers) {
  await open(number);
  looks.push(await tie());
}
check(
  'an open comment has its line and four corners on white, black and violet art',
  looks.every(
    (look, index) => isSeen(look) && look.number === String(numbers[ index ]),
  ),
  looks,
);

await open(one);
const before = await tie();
await rest(4000);
const still = await until(tie, isAway, 4000);
await drag();
const moved = await tie();
check(
  'the view stood still for 5 s: the line and the corners are away, and a drag of it shows them again',
  isSeen(before) && isAway(still) && isSeen(moved),
  before,
  still,
  moved,
);

await rest(4000);
await until(tie, isAway, 4000);
press(middle(inList(one)));
await rest(400);
const asked = await tie();
press(middle(inList(one)));
await rest(400);
const off = await tie();
await drag();
const offMoved = await tie();
press(middle(inList(one)));
await rest(400);
const on = await tie();
check(
  'its number in the list: away, a press brings them back; the next one turns them off, a drag too; one more, on',
  isSeen(asked) && off.corners === 0 && offMoved.corners === 0 && isSeen(on),
  asked,
  off,
  offMoved,
  on,
);

press(middle(onScreen(one)));
await rest(400);
const offOnScreen = await tie();
const path = js(() => location.pathname);
press(middle(onScreen(one)));
await rest(400);
const onOnScreen = await tie();
check(
  'its number on the screen does the same, and the comment stays open',
  offOnScreen.corners === 0 &&
    isSeen(onOnScreen) &&
    path.endsWith(`/comment/${ one }`),
  offOnScreen,
  onOnScreen,
  path,
);

esc();
await rest(400);
const escaped = await tie();
await drag();
const stays = await tie();
press(middle(onScreen(two)));
await rest(900);
const other = await tie();
check(
  '`esc` turns them off for good, and another comment starts with its own',
  escaped.corners === 0 &&
    stays.corners === 0 &&
    isSeen(other) &&
    other.number === String(two),
  escaped,
  stays,
  other,
);

// a screen that moves the element by itself is no move of the view
await open(walker);
const walks = await tie();
const leftOf = () =>
  js(() => document.querySelector('[data-ring]')?.getBoundingClientRect().left);
const from = await leftOf();
await rest(500);
const to = await leftOf();
const walked = await until(tie, isAway, 8000);
await rest(700);
const staysAway = await tie();
await drag();
const backAgain = await tie();
check(
  'the element walks by itself: the ring goes with it, and both are away after 5 s all the same, till the view moves',
  from !== to &&
    isSeen(walks) &&
    isAway(walked) &&
    isAway(staysAway) &&
    isSeen(backAgain),
  { from, to },
  walks,
  walked,
  staysAway,
  backAgain,
);
await open(two);

// a list of keys, the pointer and a live screen each take Esc first
const kept = [];

for (const key of [ '?', 'c' ]) {
  js(
    (pressed) =>
      dispatchEvent(
        new KeyboardEvent('keydown', {
          bubbles:    true,
          cancelable: true,
          key:        pressed,
        }),
      ),
    key,
  );
  await rest(200);
  esc();
  await rest(300);
  kept.push(await tie());
}
press(middle('[data-screen="Main"] > button'));
await until(
  () => js(() => !!document.querySelector('.lens-screen-live')),
  Boolean,
);
esc();
await rest(300);
kept.push(await tie());
esc();
await rest(300);
const last = await tie();
check(
  '`?`, the pointer and a live screen have their `esc` first',
  kept.every(isSeen) && last.corners === 0,
  kept,
  last,
);
tally('tie');
