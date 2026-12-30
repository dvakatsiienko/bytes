// edit.mjs given|late <port> <design> <pid> <session> — a note he gave stands as text, and «edit» puts it in the line to be changed; a note alone lights
// «you decide»; words that come after the tick are not lost. By real presses, a real paste and the real `wait`.
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { drive, fromKit } from './drive.mjs';

const { design, part, port, session } = fromKit('given', 'late');
const {
  ab,
  button,
  check,
  js,
  key,
  move,
  page,
  panel,
  paste,
  pressButton,
  rest,
  tally,
  type,
  until,
  view,
  write,
  startWait,
} = drive(port, design, session);

const decisionsPath = join(design, 'decisions.json');
const decisions = JSON.parse(readFileSync(decisionsPath, 'utf8'));
const IDS = [ 10, 11, 12, 13, 14, 15 ];
const screen = join(design, decisions.screens, decisions.decisions[ 0 ].screen);

for (const id of IDS)
  decisions.decisions.push({
    ...decisions.decisions[ 0 ],
    id:        `ask-${ id }`,
    question:  `question ${ id }?`,
    recommend: 0,
  });
writeFileSync(decisionsPath, JSON.stringify(decisions));
writeFileSync(
  screen,
  readFileSync(screen, 'utf8').replace(
    '</x-dc>',
    `${ IDS.map((id) => `<p id="ask-${ id }">x</p>`).join('') }</x-dc>`,
  ),
);

const waiter = startWait();

const LINE = 'aside [data-open] textarea';
const words = () => panel().replaceAll(/\s+/g, ' ');
const at = async (id) => {
  move(`/decision/${ id }`);
  await rest(400);
};
const line = () =>
  js((sel) => {
    const one = document.querySelector(sel);

    return [
      one?.value,
      one === document.activeElement,
      one?.selectionStart === one?.value.length,
    ];
  }, LINE);
/** the cursor after the last word, as a click there puts it */
const toEnd = () =>
  js((sel) => {
    const one = document.querySelector(sel);
    one.focus();
    one.setSelectionRange(one.value.length, one.value.length);
  }, LINE);
const rubOut = () => {
  js((sel) => {
    const one = document.querySelector(sel);
    one.focus();
    one.select();
  }, LINE);
  ab('press', 'Backspace');
};
const add = (text) => {
  toEnd();
  type(text);
};
const decision = async (id) =>
  (await view()).decisions.find((one) => one.id === `ask-${ id }`);
const notes = async (id) =>
  ((await decision(id)).answer?.notes ?? []).map(({ text }) => text);
const isPressed = () =>
  js(() => document.querySelector('[data-open] [data-tick]').ariaPressed) ===
  'true';
/** the option that is lit, by its key's place */
const lit = () =>
  js(() =>
    [
      ...document.querySelectorAll('aside [data-open] ol button[aria-pressed]'),
    ].flatMap((one) =>
      one.getAttribute('aria-pressed') === 'true'
        ? [ one.textContent.replace(/^\d/u, '') ]
        : [],
    ),
  );
/** the notes that stand over the line, as he reads them */
const given = () =>
  js(() =>
    [
      ...document.querySelectorAll('aside [data-open] ol[aria-label=notes] li'),
    ].map((one) => {
      const words = one.cloneNode(true);

      for (const button of words.querySelectorAll('button')) button.remove();

      // its time stands before it
      return words.textContent.replace(/^\d\d:\d\d/u, '');
    }),
  );
const heard = async (id, version) =>
  until(waiter.said, (now) => now.includes(`decision-${ id }@${ version }: `));
const count = (text) => waiter.said().split(text).length - 1;

ab('close');
ab('set', 'viewport', '1440', '1100');
ab('open', `${ page }/decision/10`);
await until(
  () => line()[ 0 ],
  (value) => value === '',
);
await rest(800);

if (part === 'given') {
  add('mine: keep both');
  const before = lit();
  key('Enter');
  await rest(500);
  await at(10);
  const own = [
    before,
    lit(),
    given(),
    line()[ 0 ],
    (await decision(10)).answer.youDecide,
  ];
  check(
    'a note with no option, ticked, lights «you decide» and stands as text',
    JSON.stringify(own) ===
      JSON.stringify([[], [ 'you decide' ], [ 'mine: keep both' ], '', false ]),
    own,
  );

  js(() => document.activeElement.blur());
  key('0');
  await rest(500);
  const off = [ lit(), line()[ 0 ], (await decision(10)).state ];
  check(
    'pressed again it goes dark, the decision is open and the note is in its line',
    JSON.stringify(off) === JSON.stringify([[], 'mine: keep both', 'open' ]),
    off,
  );
  add(', and the strip');
  key('Enter');
  await rest(500);
  await at(10);
  check(
    'changed while it waits, it is one note, said once',
    JSON.stringify(await notes(10)) ===
      JSON.stringify([ 'mine: keep both, and the strip' ]),
    await notes(10),
  );
  await pressButton('wake the designer');
  await heard(10, 1);
  check(
    'the designer reads «his own answer» and the note, and never that it may decide',
    waiter.said().includes('decision-10@1: his own answer — ') &&
      waiter.said().includes('note: mine: keep both, and the strip') &&
      !waiter.said().includes('you decide'),
    waiter.said(),
  );

  await until(
    async () => (await decision(10)).state,
    (state) => state === 'read',
  );
  await at(10);
  await pressButton('edit');
  await rest(300);
  const opened = line();
  add('. no, only the strip');
  await rest(300);
  const half = [
    (await decision(10)).state,
    await notes(10),
    words(),
    isPressed(),
  ];
  ab('reload');
  await until(() => line()[ 0 ], Boolean);
  await rest(600);
  const back = line()[ 0 ];
  check(
    '«edit» puts it in the line, the cursor at its end; half changed after it was read: the given note stands, the tick is his to press, and a reload keeps the change',
    opened.join('|') === 'mine: keep both, and the strip|true|true' &&
      half[ 0 ] === 'read' &&
      half[ 1 ].length === 1 &&
      !/not sent|not ticked|changed/u.test(half[ 2 ]) &&
      !half[ 3 ] &&
      back === 'mine: keep both, and the strip. no, only the strip',
    opened,
    half,
    back,
  );
  await pressButton('keep the old words');
  await rest(300);
  const undone = [ line()[ 0 ], button('keep the old words'), given() ];
  await pressButton('undo');
  await rest(300);
  check(
    '«keep the old words» leaves the given ones as they were, and «undo» brings the changed ones back',
    undone[ 0 ] === '' &&
      undone[ 1 ] === null &&
      undone[ 2 ].join() === 'mine: keep both, and the strip' &&
      line()[ 0 ] === back,
    undone,
    line(),
  );
  toEnd();
  key('Enter');
  await rest(500);
  await at(10);
  await pressButton('wake the designer');
  await heard(10, 2);
  await rest(600);
  const file = readFileSync(join(design, 'replies/round-1.jsonl'), 'utf8');
  check(
    'ticked, the designer reads it once, as changed, and the file keeps the old words',
    count('no, only the strip') === 1 &&
      waiter
        .said()
        .includes(
          'note, changed, before it was «mine: keep both, and the strip»: mine',
        ) &&
      file.includes('"note":"mine: keep both, and the strip"') &&
      (await notes(10)).length === 1,
    waiter.said(),
  );

  await until(
    async () => (await decision(10)).state,
    (state) => state === 'read',
  );
  await at(10);
  await pressButton('edit');
  await rest(300);
  rubOut();
  await rest(300);
  const isOff = button('tick') === null;
  key('Enter');
  await rest(500);
  const held = [ (await decision(10)).state, (await decision(10)).answer.picked ];
  js(() => document.activeElement.blur());
  key('2');
  await rest(500);
  key('Enter');
  await rest(500);
  await at(10);
  await pressButton('wake the designer');
  await heard(10, 3);
  check(
    'all rubbed out: Enter takes no recommendation; with an option picked the designer reads that the note is taken away',
    isOff &&
      held[ 0 ] === 'read' &&
      held[ 1 ] === null &&
      /decision-10@3: «[^»]+» — .*\n\s+note taken away: «mine/u.test(
        waiter.said(),
      ) &&
      line()[ 0 ] === '',
    isOff,
    held,
    line(),
    waiter.said().slice(-600),
  );

  await at(11);
  key('0');
  await rest(300);
  key('Enter');
  await rest(500);
  await at(11);
  const plain = lit();
  await pressButton('wake the designer');
  await heard(11, 1);
  check(
    '«you decide» with no note is told in those words',
    plain[ 0 ] === 'you decide' &&
      waiter.said().includes('decision-11@1: you decide — '),
    plain,
    waiter.said().slice(-300),
  );

  await at(13);
  add('one');
  key('Enter');
  await rest(500);
  await at(13);
  await pressButton('wake the designer');
  await heard(13, 1);
  await at(13);
  add('two');
  key('Enter');
  await rest(500);
  await at(13);
  js(() => document.activeElement.blur());
  key('0');
  await rest(500);
  const again = line()[ 0 ];
  add(' more');
  await pressButton('edit');
  await rest(300);
  const both = [ line()[ 0 ], given() ];
  js(() => document.activeElement.blur());
  key('2');
  await rest(500);
  const kept = button('keep the old words') !== null;
  key('Enter');
  await rest(500);
  await at(13);
  check(
    '«edit» with other words in the line: each stands once; an option picked in between keeps the way back',
    again === 'two' &&
      both[ 0 ] === 'one\ntwo more' &&
      both[ 1 ].length === 0 &&
      kept &&
      JSON.stringify(await notes(13)) === JSON.stringify([ 'one\ntwo more' ]),
    again,
    both,
    kept,
    await notes(13),
  );

  await at(12);
  js((sel) => {
    const one = document.querySelector(sel);
    const set = Object.getOwnPropertyDescriptor(
      HTMLTextAreaElement.prototype,
      'value',
    ).set;
    one.focus();
    set.call(one, `${ 'a sentence of what he thinks. '.repeat(70) }THE END`);
    one.dispatchEvent(new Event('input', { bubbles: true }));
  }, LINE);
  key('Enter');
  await rest(500);
  await at(12);
  const text = js(() => {
    const one = document.querySelector(
      'aside [data-open] ol[aria-label=notes] li',
    );

    return {
      end:   one.textContent.includes('THE END'),
      isCut: [ one, ...one.querySelectorAll('*') ].some(
        (part) =>
          getComputedStyle(part).overflowY !== 'visible' &&
          part.scrollHeight > part.clientHeight + 1,
      ),
    };
  });
  // it stands under a long note, which may reach out of the window
  js(() =>
    [ ...document.querySelectorAll('aside [data-open] ol button') ]
      .at(-1)
      ?.scrollIntoView({ block: 'center' }),
  );
  await pressButton('edit');
  await rest(300);
  const box = js((sel) => {
    const one = document.querySelector(sel);
    one.scrollTop = 1e6;
    const { bottom } = one.getBoundingClientRect();

    return {
      end:   one.scrollTop + one.clientHeight >= one.scrollHeight - 1,
      fits:  bottom < innerHeight,
      isCut: one.scrollHeight > one.clientHeight,
      tab:   one.tabIndex,
    };
  }, LINE);
  js((sel) => {
    const one = document.querySelector(sel);
    one.scrollTop = 0;
    one.focus();
    one.setSelectionRange(0, 0);
  }, LINE);

  for (let line = 0; line < 15; line += 1) ab('press', 'ArrowDown');

  await rest(200);
  const byKeys = js((sel) => document.querySelector(sel).scrollTop, LINE);
  check(
    'a long note he gave reads whole, and in the line to its end, by the wheel and by the keys',
    text.end &&
      !text.isCut &&
      box.isCut &&
      box.end &&
      box.fits &&
      box.tab === 0 &&
      byKeys > 0,
    text,
    box,
    byKeys,
  );

  await at(14);
  key('1');
  await rest(300);

  for (const text of [ 'short', 'six lines of it. '.repeat(18).trim() ]) {
    add(text);
    key('Enter');
    await rest(700);
    await at(14);
  }
  const rows = js(() =>
    [
      ...document.querySelectorAll('aside [data-open] ol[aria-label=notes] li'),
    ].map((one) => ({
      ends: [ ...one.querySelectorAll('button') ].map((button) => [
        button.textContent,
        Math.round(button.getBoundingClientRect().right),
      ]),
      isOver:
        one.querySelector('button').getBoundingClientRect().bottom <=
        one.querySelector('p').getBoundingClientRect().top + 1,
      whole: one.querySelector('time').title,
    })),
  );
  check(
    '«edit» and «delete» stand at one spot over a note of a word and over a long one, the full date on the time',
    rows.length === 2 &&
      rows[ 0 ].ends.map(([ name ]) => name).join() === 'edit,delete' &&
      JSON.stringify(rows[ 0 ].ends) === JSON.stringify(rows[ 1 ].ends) &&
      rows.every(({ isOver }) => isOver) &&
      /^\w+day,? \d+ \w+ \d{4}, \d\d:\d\d$/u.test(rows[ 0 ].whole),
    rows,
  );
  await pressButton('wake the designer');
  await heard(14, 1);
  await until(
    async () => (await decision(14)).state,
    (state) => state === 'read',
  );
  await rest(300);
  js(() => {
    const first = () =>
      document.querySelector(
        'aside [data-open] [aria-label^="delete your note"]',
      );
    first().click();
    // the next note comes up under a second click
    setTimeout(() => first()?.click(), 100);
  });
  await rest(800);
  const without = [ given().length, (await decision(14)).stand, lit().length ];
  await pressButton('undo');
  await rest(500);
  const withIt = [ given()[ 0 ], given().length, (await decision(14)).stand ];
  check(
    '«delete» takes one note away, a double click no second one, the pick stays ticked; «undo» brings it back in its place and leaves nothing to tell',
    without.join() === '1,ready,1' && withIt.join() === 'short,2,read',
    without,
    withIt,
  );

  await at(15);
  add('all I say');
  key('Enter');
  await rest(700);
  await at(15);
  await pressButton('delete');
  await rest(500);
  const emptied = [ (await decision(15)).state, given().length, line()[ 0 ] ];
  await pressButton('undo');
  await rest(500);
  check(
    'an answer that was one note alone is open again without it, and ticked again with it',
    emptied.join() === 'open,0,' &&
      (await decision(15)).state === 'answered' &&
      given().join() === 'all I say',
    emptied,
    await decision(15),
  );
  tally('edit given');
}

// a paste goes where the focus is, and into nothing when nothing has it
const late = async (id, wait, text) => {
  await at(id);
  add('first part');
  key('Enter');
  await rest(wait);
  const there = js(() => [ location.pathname, document.activeElement.tagName ]);
  js(() => {
    if (document.activeElement !== document.body) document.activeElement.blur();
  });
  paste(text);
  await rest(500);

  return there;
};
await late(10, 300, 'LATE part');
const landed = [ js(() => location.pathname), line(), await notes(10) ];
check(
  'words pasted after the tick: his decision opens again with them, the cursor after the last one, and what he ticked stands',
  JSON.stringify(landed) ===
    JSON.stringify([
      '/speak/decision/10',
      [ 'first part\nLATE part', true, true ],
      [ 'first part' ],
    ]) && (await decision(10)).state === 'answered',
  landed,
);
check('the tick under them is his to press again', !isPressed(), words());
key('Enter');
await rest(500);
check(
  'his next Enter gives them, as one note',
  JSON.stringify(await notes(10)) ===
    JSON.stringify([ 'first part\nLATE part' ]) &&
    (await decision(10)).state === 'answered',
  await decision(10),
);

await at(15);
add('as it was');
key('Enter');
await rest(500);
await write('send', {});
await rest(500);
await at(15);
await pressButton('edit');
await rest(300);
toEnd();
ab('keyboard', 'inserttext', ' ');
await rest(200);
key('Enter');
await rest(800);
js(() => document.activeElement.blur());
paste('LATE again');
await rest(500);
check(
  'a note ticked with nothing new in it takes late words too',
  line()[ 0 ] === 'as it was\nLATE again',
  line(),
  js(() => localStorage.getItem('unsaved-notes')),
);
key('Enter');
await rest(300);

// a tick the browser has no room for leaves its words in the line until it lands
const fill = () =>
  js(() => {
    let count = 0;

    for (let size = 1_000_000; size > 0; size = Math.floor(size / 2))
      try {
        for (;;) {
          localStorage.setItem(`fill${ count }`, 'x'.repeat(size));
          count += 1;
        }
      } catch {
        // full for this size
      }

    return count;
  });
await at(14);
add('first part');
ab('network', 'route', '**/answer', '--abort');
fill();
key('Enter');
await rest(300);
js(() => document.activeElement.blur());
paste('LATE too');
await rest(500);
const waits = line();
key('Enter');
await rest(300);
ab('network', 'unroute', '**/answer');
const landedBoth = await until(
  () => notes(14),
  (all) => all.join('|').includes('LATE too'),
);
js(() => {
  for (const name of Object.keys(localStorage))
    if (name.startsWith('fill')) localStorage.removeItem(name);
});
check(
  'pasted while a tick still waits, with no room in the browser: one note in the end, his ticked words once',
  waits[ 0 ] === 'first part\nLATE too' &&
    JSON.stringify(landedBoth) === JSON.stringify([ 'first part\nLATE too' ]),
  [ waits, landedBoth ],
);

await late(11, 5300, 'TOO LATE');
check(
  'after five seconds a paste into nothing does nothing',
  !js(() => localStorage.getItem('unsaved-notes') ?? '').includes('TOO LATE') &&
    (await notes(11)).join() === 'first part',
  js(() => localStorage.getItem('unsaved-notes')),
);

await at(12);
add('one');
key('Enter');
await rest(500);
await at(13);
toEnd();
ab('keyboard', 'inserttext', 'into thirteen');
await rest(300);
const drafts = js(() =>
  Object.values(JSON.parse(localStorage.getItem('unsaved-notes') ?? '{}')).map(
    ({ decision: id, text }) => [ id, text ],
  ),
);
check(
  'with a line in focus the words go into that line',
  JSON.stringify(drafts) === JSON.stringify([[ 'ask-13', 'into thirteen' ]]),
  drafts,
);
tally('edit late');
