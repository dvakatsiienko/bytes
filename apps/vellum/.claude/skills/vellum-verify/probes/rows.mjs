// rows.mjs wide|phone <port> <design> <pid> <session> — a row of the panel's list: its four marks by their name, the click on a head that folds it, and the arrow
// keys that walk and fold, on the decisions and the comments, in a wide window and on a phone. By real presses and keys. One `✅` or `🐞` line a check.
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { app, drive, fromKit } from './drive.mjs';

const { design, part, port, session } = fromKit('wide', 'phone');
const { ab, check, js, page, press, rest, tally, until, view, write } = drive(
  port,
  design,
  session,
);

const decisionsPath = join(design, 'decisions.json');
const decisions = JSON.parse(readFileSync(decisionsPath, 'utf8'));
const IDS = [ 'ask-11', 'ask-12', 'ask-13', 'ask-14', 'ask-15' ];
const [ first ] = decisions.decisions;
const main = join(design, decisions.screens, first.screen);
decisions.decisions = [
  first,
  ...IDS.map((id) => ({ ...first, id, question: `${ id }: ${ first.question }` })),
];
writeFileSync(decisionsPath, JSON.stringify(decisions));
writeFileSync(
  main,
  readFileSync(main, 'utf8').replace(
    '</x-dc>',
    `${ IDS.map((id) => `<p id="${ id }">x</p>`).join('') }</x-dc>`,
  ),
);
const vellum = (...args) =>
  spawnSync('node', [ 'cli/vellum.ts', ...args ], { cwd: app });
const NOTES = [
  'the first of two long notes, so long that it takes more than one line of the panel to say',
  'and the second one, which is as long as the first and goes on under it, in its own lines',
];
await until(view, ({ decisions: all }) => all?.length === 6);

for (const [ index, note ] of NOTES.entries())
  await write('answer', {
    id:      'ask-1',
    isReady: true,
    note,
    pick:    index ? null : 0,
  });
await write('answer', { id: 'ask-11', isReady: true, note: '', pick: 1 });
vellum('replies', design, '--new');
vellum('mark', design, 'ask-1', 'applied', 'v7');
await write('answer', { id: 'ask-12', isReady: true, note: '', pick: 1 });

for (const words of [ 'right?', 'and this one?' ])
  vellum('comments', design, 'open', '--as', 'clio', 'Main', 'Jessica', words);

const middle = (selector) =>
  js((one) => {
    const { height, width, x, y } = document
      .querySelector(one)
      .getBoundingClientRect();

    return [ x + Math.min(width / 2, 60), y + height / 2 ];
  }, selector);
const seen = () =>
  js(() => {
    const { height, width, x, y } = document
      .querySelector('[data-screen]')
      .getBoundingClientRect();
    const focus = document.activeElement.closest('[data-row]');

    return {
      focus: focus?.dataset.decision ?? focus?.dataset.comment ?? null,
      open:
        document.querySelector('[data-row][data-open]')?.dataset.decision ??
        document.querySelector('[data-row][data-open]')?.dataset.comment ??
        null,
      path: location.pathname,
      view: [ x, y, width, height ].map(Math.round).join(),
    };
  });
const arrow = async (name) => {
  ab('press', name);
  await rest(350);

  return seen();
};

const [ width, height ] = part === 'wide' ? [ 1440, 900 ] : [ 390, 844 ];
const wide = `at ${ width } px`;
ab('set', 'viewport', String(width), String(height));
ab('open', `${ page }/decision/13`);
ab('wait', '[data-ring]');
js(() => localStorage.clear());
ab('reload');
ab('wait', '[data-ring]');
await rest(900);
js(() => document.querySelector('[data-settled] [role=switch]').click());
await rest(400);

const marks = js(() =>
  [ ...document.querySelectorAll('[data-decision] [data-mark]') ].map((one) => [
    one.closest('[data-decision]').dataset.decision,
    one.title,
    one.textContent,
    one.lastElementChild.className + one.lastElementChild.innerHTML,
  ]),
);
const looks = [ 'ask-14', 'ask-12', 'ask-11', 'ask-1' ].map((id) =>
  marks.find(([ decision ]) => decision === id),
);
const said = js(() => {
  const row = document.querySelector('[data-decision="ask-1"]');
  const answer = row.querySelector('[data-said]');

  return {
    hover:   row.querySelector('[data-question]').title,
    isCut:   answer.scrollWidth > answer.clientWidth + 1,
    parts:   [ ...answer.children ].map(({ textContent }) => textContent),
    visible: row.innerText,
  };
});
check(
  `${ wide } four marks that differ, each says its name on hover and to a screen reader`,
  looks.map((look) => look[ 1 ]).join() === 'waits for you,sent,read,built' &&
    looks.every((look) => look[ 1 ] === look[ 2 ]) &&
    new Set(looks.map((look) => look[ 3 ])).size === 4,
  looks,
);
check(
  `${ wide } a settled one shows its pick and both notes whole, its version on hover`,
  said.parts.join('|') === [ first.options[ 0 ], ...NOTES ].join('|') &&
    !said.isCut &&
    said.hover.endsWith('decision-1, v7'),
  said,
);

await until(seen, ({ open }) => open === 'ask-13');
const opened = seen();
press(middle('[data-open] [data-question]'));
await rest(500);
const folded = seen();
press(middle('[data-decision="ask-13"] [data-mark]'));
await rest(900);
const again = seen();
press(middle('[data-open] [data-mark]'));
await rest(500);
const byMark = seen();
check(
  `${ wide } a click on the head, on its question or its mark, folds the open one and leaves the view; the next opens it`,
  opened.open === 'ask-13' &&
    folded.open === null &&
    folded.view === opened.view &&
    again.open === 'ask-13' &&
    byMark.open === null &&
    byMark.view === again.view,
  { again, byMark, folded, opened },
);

press(middle('[data-decision="ask-14"] [data-question]'));
await rest(900);
const [ , before ] = [ ab('mouse', 'move', '5', '5'), seen() ];
const twice = [];

for (const spot of [ 'question', 'mark' ]) {
  ab('dblclick', `[data-decision="ask-14"] [data-${ spot }]`);
  await rest(700);
  twice.push(seen());
}
check(
  `${ wide } a double click on the open head, on a word or its mark, folds nothing and leaves the view`,
  twice.every(({ open, view }) => open === 'ask-14' && view === before.view),
  before,
  twice,
);
js(() => getSelection().removeAllRanges());
const box = js(() => {
  const { left, top, width } = document
    .querySelector('[data-open] [data-question]')
    .getBoundingClientRect();

  return [ left, top, width ];
});
ab('mouse', 'move', String(box[ 0 ] + 20), String(box[ 1 ] + 10));
ab('mouse', 'down');
ab('mouse', 'move', String(box[ 0 ] + 120), String(box[ 1 ] + 10));
ab('mouse', 'move', String(box[ 0 ] + 200), String(box[ 1 ] + 10));
ab('mouse', 'up');
await rest(400);
const selected = js(() => getSelection().toString());
check(
  `${ wide } a drag over the open question selects its words, and folds nothing`,
  selected.length > 5 && seen().open === 'ask-14',
  selected,
  seen(),
);

js(() => getSelection().removeAllRanges());
const start = seen();
const down = await arrow('ArrowDown');
const up = [ await arrow('ArrowUp'), await arrow('ArrowUp') ].at(-1);
const unfolded = await arrow('ArrowRight');
await rest(700);
const rested = seen();
const closed = await arrow('ArrowLeft');
check(
  `${ wide } after a press in the panel ↑ ↓ walk the rows and open none, → unfolds the one he is on, ← folds it and leaves the view`,
  start.open === 'ask-14' &&
    down.focus === 'ask-15' &&
    down.open === 'ask-14' &&
    up.focus === 'ask-13' &&
    up.open === 'ask-14' &&
    unfolded.open === 'ask-13' &&
    closed.open === null &&
    closed.focus === 'ask-13' &&
    closed.view === rested.view,
  { closed, down, rested, start, unfolded, up },
);

await arrow('ArrowRight');
await rest(700);
ab('focus', '[data-open] textarea');
ab('keyboard', 'type', 'ab');
const inLine = [ await arrow('ArrowLeft'), await arrow('ArrowUp') ].at(-1);
ab('press', 'Backspace');
js(() => document.activeElement.blur());
const onPage = await arrow('ArrowLeft');
check(
  `${ wide } in his line the arrows are the line's, and with the focus nowhere they do nothing`,
  inLine.open === 'ask-13' && onPage.open === 'ask-13',
  { inLine, onPage },
);

const waits = js(() => document.querySelector('[data-waiting]').innerText);
press(middle('[data-waiting]'));
await rest(700);
const next = seen();
press(middle('[data-waiting]'));
await rest(700);
check(
  `${ wide } «3 wait for you» leads to the next one that waits, and round again`,
  waits === '3 wait for you' &&
    next.open === 'ask-14' &&
    seen().open === 'ask-15',
  waits,
  next,
  seen(),
);

ab('open', `${ page }/comment/1`);
ab('wait', '[data-ring]');
await rest(900);
const talk = seen();
press(middle('[data-open] [data-topic]'));
await rest(500);
const shut = seen();
const on = await arrow('ArrowDown');
const comment = await arrow('ArrowRight');
await rest(700);
const shown = seen();
const away = await arrow('ArrowLeft');
check(
  `${ wide } the same on the comments: a click on the first words folds, the arrows walk, unfold and fold`,
  talk.open === '1' &&
    shut.open === null &&
    shut.view === talk.view &&
    on.focus !== null &&
    comment.open === on.focus &&
    away.open === null &&
    away.view === shown.view,
  { away, comment, on, shown, shut, talk },
);

ab('open', `${ page }/decision/13`);
ab('wait', '[data-ring]');
await rest(900);
/** the line round the row whose link has the focus by a key */
const lined = (id) => {
  ab('focus', `[data-decision="${ id }"] [data-row-link]`);
  ab('press', 'Shift');

  return js((one) => {
    const { outlineStyle, outlineWidth } = getComputedStyle(
      document.querySelector(`[data-decision="${ one }"]`),
    );

    return `${ outlineStyle } ${ outlineWidth }`;
  }, id);
};
const lines = [ lined('ask-13'), lined('ask-14') ];
check(
  `${ wide } the row whose link has the focus by a key has a line round it, open or folded`,
  lines.join() === 'solid 2px,solid 2px',
  lines,
);
await arrow('ArrowRight');
js(() => {
  for (const key of [ '2', 'Enter' ])
    document.activeElement.dispatchEvent(
      new KeyboardEvent('keydown', { bubbles: true, key }),
    );
});
const [ , , , , ticked ] = (
  await until(view, ({ decisions: all }) => all[ 4 ].state === 'answered')
).decisions;
check(
  `${ wide } unfolded by →, a digit and Enter answer it`,
  ticked.answer?.picked === first.options[ 1 ] && ticked.state === 'answered',
  ticked,
  seen(),
);
ab('close');
tally(`rows ${ part }`);
