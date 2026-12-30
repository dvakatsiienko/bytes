// bar.mjs all <port> <design> <pid> <session> — who listens, where each comment stands, the one button that wakes and a dead server, one
// `✅` or `🐞` line a check. It stops <pid> and starts a server of its own, whose pid it prints.
import { spawn, spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { globSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { app, drive, fromKit } from './drive.mjs';

const { design, pid, port, session } = fromKit('all');
const {
  ab,
  check,
  js,
  key,
  move,
  page,
  panel,
  pressButton,
  rest,
  serve,
  tally,
  type,
  until,
  view,
  write,
} = drive(port, design, session);

let server = pid;
let waiter;
process.once('exit', () => {
  waiter?.kill('SIGKILL');
  console.log(`the server runs again, pid=${ server }`);
});
let said = '';
const wait = () => {
  waiter = spawn('node', [ 'cli/vellum.ts', 'wait', design ], { cwd: app });
  waiter.stdout.on('data', (chunk) => {
    said += chunk;
  });
};
const vellum = (input, ...args) =>
  spawnSync('node', [ 'cli/vellum.ts', ...args ], {
    cwd:      app,
    encoding: 'utf8',
    input,
  }).stdout;
const listens = () =>
  js(() => document.querySelector('[data-listens]')?.dataset.listens ?? '');
/** what the bar says once it says that, and how long it took */
const heard = async (wanted) => {
  const from = Date.now();

  while (listens() !== wanted && Date.now() - from < 8000) await rest(100);

  return listens() === wanted ? Date.now() - from : Infinity;
};
const standing = (number) =>
  js(
    (id) =>
      document.querySelector(`[data-comment="${ id }"] [data-standing]`)
        ?.innerText ?? '',
    String(number),
  );
const at = async (path) => {
  move(path);
  await rest(300);
};
const words = () => panel().replaceAll(/\s+/g, ' ');
/** the foot: is the button there and lit, and what stands in its place */
const foot = () =>
  js(() => {
    const wakes = [ ...document.querySelectorAll('[data-wake]') ];

    return [
      wakes.map((one) => one.innerText.trim()).join(),
      wakes.some((one) => one.matches('.key-lit')) ? 'lit' : 'unlit',
      document.querySelector('[data-called]')?.innerText ?? '',
    ].join('|');
  });
const command = (name) =>
  js((pressed) => {
    (document.activeElement ?? document.body).dispatchEvent(
      new KeyboardEvent('keydown', {
        bubbles: true,
        key:     pressed,
        metaKey: true,
      }),
    );
  }, name);
const WAKE = 'wake the designer';
const CALLED = /^\|unlit\|called \d\d:\d\d$/;
const UNHEARD = /^\|unlit\|called \d\d:\d\d, waits for the designer$/;
const QUIET = '|unlit|';
const { screen } = (await view()).decisions[ 0 ];
const comment = (text) => ({
  screen,
  id:   randomUUID(),
  kind: 'open at pin',
  pin:  'ask-1',
  text,
});
const say = (by, ...writes) => write('comments', { by, writes });

ab('close');
ab('set', 'viewport', '1440', '900');
ab('open', page);
ab('wait', 'aside');
const early = listens();
const nobody = await heard('no');
wait();
const somebody = await heard('yes');
waiter.kill('SIGKILL');
const gone = await heard('no');
check(
  'who listens: nobody, then the designer once a `wait` runs, then nobody, each within 5 s; an open page never counts',
  [ '', 'no' ].includes(early) && nobody < 6000 && somebody < 5000 && gone < 5000,
  early,
  nobody,
  somebody,
  gone,
);

// the life of one comment
await say('dima', comment('make it thinner'));
await at('/comments');
const stands = [ await until(() => standing(1), Boolean) ];
wait();
await heard('yes');
waiter.kill('SIGSTOP');
const calls = [ foot() ];
await pressButton(WAKE);
calls.push(await until(foot, (now) => now.includes('called')));
waiter.kill('SIGCONT');
stands.push(
  await until(
    () => standing(1),
    (word) => word === 'the designer has it',
  ),
);
calls.push(await until(foot, (now) => now === QUIET));
vellum('', 'comments', design, 'claim', '--as', 'clio');
stands.push(
  await until(
    () => standing(1),
    (word) => word.includes('is on it'),
  ),
);
check(
  'a comment says where it stands: sent; the designer has it; clio is on it',
  stands.join('|') === 'sent|the designer has it|clio is on it',
  stands,
);

check(
  'a comment of his: the button is there and not lit; pressed, «called 13:20» stands in its place till the designer has it, then nothing',
  calls[ 0 ] === `${ WAKE }|unlit|` && CALLED.test(calls[ 1 ]) && calls[ 2 ] === QUIET,
  calls,
);

// clio answers it, asks something of her own, and he answers that
vellum('#1 reply how thin?\n', 'comments', design, 'answer', '--as', 'clio');
const { comments } = await view();
await say('dima', comment('and one for the designer'));
await write('comments', {
  by:     'clio',
  writes: [
    {
      ...comment('which font?'),
      address: comments[ 0 ].address,
      kind:    'open',
      pin:     undefined,
    },
  ],
});
await until(
  () => words(),
  (text) => text.includes('which font?'),
);
await at('/comment/3');
ab('focus', '[data-line]');
type('the round one');
key('Escape');
await until(() => standing(3), Boolean);
said = '';
await pressButton(WAKE);
await until(
  () => said,
  (text) => text.includes('and one for the designer'),
);
await rest(700);
const waits = standing(3);
const list = vellum('', 'comments', design, '--as', 'clio');
const read = await until(
  () => standing(3),
  (word) => word === 'the designer has it',
);
check(
  'his answer to clio waits for clio, and no call takes it; the designer is told what clio answered; her own list has it first',
  waits === 'waiting for clio' &&
    !said.includes('the round one') &&
    said.includes('answered by clio, and waiting for dima now: #1') &&
    list.startsWith('#3 ') &&
    read === 'read by clio',
  waits,
  said,
  list.slice(0, 300),
  read,
);

// two ticks, then three comments
await write('answer', { id: 'ask-1', isReady: true, note: '', pick: 0 });
await at('');
const ticked = [
  await until(foot, (now) => now.startsWith(WAKE)),
  words().includes('1 waits for you'),
];
said = '';
await write('answer', {
  id:      'ask-2',
  isReady: true,
  note:    'as it was',
  pick:    0,
});
await rest(2500);
const slept = said;
await until(words, (text) => !text.includes('waits for you'));
await pressButton(WAKE);
await until(
  () => said,
  (text) => text.includes('note: as it was'),
);
ticked.push(await until(foot, (now) => now === QUIET));
check(
  'all ticked: no `wait` prints a thing and the button is lit; pressed, one block brings both answers, and the button is gone',
  ticked[ 0 ] === `${ WAKE }|lit|` &&
    ticked[ 1 ] &&
    slept === '' &&
    said.includes('2 answers') &&
    ticked[ 2 ] === QUIET,
  ticked,
  slept,
  said.slice(0, 300),
);
const before = js(() => document.title);
await say('dima', comment('a'), comment('b'), comment('c'));
const loose = await until(foot, (now) => now.startsWith(WAKE));
const after = js(() => document.title);
await pressButton(WAKE);
const quiet = await until(foot, (now) => now === QUIET);
check(
  'three comments and no answer: the button is there and not lit, the tab counts none of them, and once they are read it is gone',
  loose === `${ WAKE }|unlit|` && before === after && quiet === QUIET,
  loose,
  before,
  after,
  quiet,
);

// nobody listens: what is sent is kept, and one line says so
waiter.kill('SIGKILL');
await heard('no');
await at('/decision/2');
await pressButton('reopen');
const reopened = [
  await until(foot, (now) => now.startsWith(WAKE)),
  js(() =>
    [ ...document.querySelectorAll('aside [data-open] ol button') ].map(
      (one) => one.ariaPressed,
    ),
  ).indexOf('true'),
  words().includes('1 waits for you'),
];
check(
  'a reopened answer: its pick stays, it waits for him again, and the button is there to tell it',
  reopened[ 0 ] === `${ WAKE }|unlit|` && reopened[ 1 ] === 0 && reopened[ 2 ],
  reopened,
);
// another pick on an answer the designer has, and off it again
const pickAt = async (index) => {
  await rest(700);
  js(
    (at) =>
      document
        .querySelectorAll('aside [data-open] ol button')
        [ Number(at) ].click(),
    String(index),
  );
};
const isTicked = () =>
  js(() => document.querySelector('[data-tick]').ariaPressed) === 'true';
const openDecision = () =>
  js(() =>
    document
      .querySelector('aside [data-open]')
      .innerText.replaceAll(/\s+/g, ' '),
  );
await pickAt(1);
const stillBack = [
  await until(foot, (now) => now.startsWith(WAKE)),
  isTicked(),
];
await pickAt(0);
check(
  'reopened, and another option pressed: what he took back is still there to tell; the old one again, it stands as before',
  stillBack[ 0 ] === `${ WAKE }|unlit|` &&
    !stillBack[ 1 ] &&
    (await until(isTicked, Boolean)) &&
    foot() === QUIET,
  stillBack,
  foot(),
);
await pickAt(1);
const picked = [
  await until(foot, (now) => now === QUIET),
  openDecision(),
  js(() => document.querySelector('[data-tick]').matches('.key-lit')),
  vellum('', 'replies', design, '--decision', 'ask-2').split('\n')[ 0 ],
];
await pickAt(0);
picked.push(await until(isTicked, Boolean), foot());
check(
  'another option on a read answer: the pressed option, a lit «tick» and «read», no other word, and nothing to wake for; the old one again, it is ticked as before',
  picked[ 0 ] === QUIET &&
    picked[ 1 ].startsWith('read decision-2 ') &&
    !/ready|changed|taken back|not ticked|you sent/.test(picked[ 1 ]) &&
    picked[ 2 ] &&
    picked[ 4 ] &&
    picked[ 5 ] === QUIET,
  picked,
);
await rest(700);
await pressButton('reopen');
await until(foot, (now) => now.startsWith(WAKE));
await pressButton(WAKE);
const missed = [ await until(foot, (now) => UNHEARD.test(now)) ];
await say('dima', comment('one more'));
missed.push(await until(foot, (now) => now.startsWith(WAKE)));
await pressButton(WAKE);
missed.push(await until(foot, (now) => UNHEARD.test(now)));
const firstSaid = await (async () => {
  said = '';
  wait();
  await until(
    () => said,
    (text) => text.includes('one more'),
  );
  waiter.kill('SIGKILL');

  return said;
})();
missed.push(await until(foot, (now) => now === QUIET));
said = '';
wait();
await rest(2000);
waiter.kill('SIGKILL');
check(
  'called with nobody there: «called 13:20, waits for the designer» in its place, the button again once he says more; the next `wait` has both calls, the one after it none',
  UNHEARD.test(missed[ 0 ]) &&
    missed[ 1 ] === `${ WAKE }|unlit|` &&
    UNHEARD.test(missed[ 2 ]) &&
    missed[ 3 ] === QUIET &&
    firstSaid.includes('decision-2') &&
    firstSaid.includes('taken back') &&
    !said.includes('handed over'),
  missed,
  firstSaid.slice(0, 400),
  said.slice(0, 200),
);

// two wait for him, and the call is of another day: its line is long
await at('/decision/1');
await rest(700);
await pressButton('reopen');
await until(foot, (now) => now.startsWith(WAKE));
await pressButton(WAKE);
await until(foot, (now) => UNHEARD.test(now));

for (const file of globSync(join(design, 'replies/round-*.jsonl')))
  writeFileSync(
    file,
    readFileSync(file, 'utf8')
      .split('\n')
      .map((line) => {
        const message = line && JSON.parse(line);

        return message.kind === 'sent'
          ? JSON.stringify({ ...message, at: '2026-12-24T10:22:00.000Z' })
          : line;
      })
      .join('\n'),
  );
await until(foot, (now) => now.includes('24 Dec'));
const lines = [ '1440', '390' ].map((wide) => {
  ab('set', 'viewport', wide, '900');

  return js(() =>
    [ '[data-waiting]', '[data-called]' ].map((one) => {
      const words = document.querySelector(one);
      const range = document.createRange();
      range.selectNodeContents(words);
      const rows = new Set(
        [ ...range.getClientRects() ].map(({ bottom }) => Math.round(bottom / 8)),
      );
      const { bottom, top } = words.getBoundingClientRect();

      return { bottom, rows: rows.size, top, words: words.innerText };
    }),
  );
});
ab('set', 'viewport', '1440', '900');
check(
  '«2 wait for you» stands on one line, a call of another day whole on one under it, at 1440 and 390',
  lines.every(
    ([ waits, call ]) =>
      waits.words === '2 wait for you' &&
      /^called 24 Dec \d\d:\d\d, waits for the designer$/.test(call.words) &&
      waits.rows === 1 &&
      call.rows === 1 &&
      call.top >= waits.bottom - 6,
  ),
  lines,
);

// the designer comes by itself, with no `wait`: the call is spent, and so is its line
await write('answer', { id: 'ask-2', isReady: true, note: '', pick: 1 });
await until(foot, (now) => now.startsWith(WAKE));
await pressButton(WAKE);
const alone = [ await until(foot, (now) => UNHEARD.test(now)) ];
vellum('', 'replies', design, '--new');
alone.push(await until(foot, (now) => now === QUIET));
said = '';
wait();
await rest(2000);
waiter.kill('SIGKILL');
check(
  'called with nobody there, then read by `replies --new`: «waits for the designer» goes, and the next `wait` prints nothing of it',
  UNHEARD.test(alone[ 0 ]) && alone[ 1 ] === QUIET && !said.includes('handed over'),
  alone,
  said.slice(0, 200),
);

// he ticks and comments with no call, and a session of the designer's begins: its `wait` says so first
await write('answer', { id: 'ask-1', isReady: true, note: '', pick: 1 });
await say('dima', comment('and this one'));
await until(foot, (now) => now.startsWith(WAKE));
said = '';
wait();
await until(
  () => said,
  (text) => text.includes('with no call'),
);
waiter.kill('SIGKILL');
const loud = said;
const { number: last } = (await view()).comments.at(-1);
await pressButton(WAKE);
await until(foot, (now) => UNHEARD.test(now));
vellum('', 'replies', design, '--new');
const half = foot();
vellum('', 'comments', design, '--as', 'designer');
const spent = await until(foot, (now) => now === QUIET);
said = '';
wait();
await rest(2000);
waiter.kill('SIGKILL');
check(
  'ticked and said with no call: a `wait` that starts names both, with the two calls; called with nobody there, both calls spend it and the next `wait` prints nothing of it',
  loud.includes(`nobody read it: decision-1, #${ last } — `) &&
    loud.includes('--new; ') &&
    loud.includes(`--as designer ${ last }`) &&
    !loud.includes('handed over') &&
    UNHEARD.test(half) &&
    spent === QUIET &&
    !said.includes('handed over') &&
    !said.includes('with no call'),
  loud,
  half,
  spent,
  said,
);

// he calls with nobody there, and then says more to two of the three: the next `wait` prints each as it was called, and names those two
const three = [ 'first', 'second', 'third' ];

for (const text of three) await say('dima', comment(text));
const called = (await view()).comments.slice(-3).map(({ number }) => number);
await until(foot, (now) => now.startsWith(WAKE));
await pressButton(WAKE);
await until(foot, (now) => UNHEARD.test(now));
await say('dima', {
  comment: called[ 0 ],
  id:      'more-1',
  kind:    'reply',
  text:    'said after',
});
await say('dima', {
  comment: called[ 1 ],
  id:      'more-2',
  kind:    'resolve',
  text:    'settled after',
});
said = '';
wait();
await until(
  () => said,
  (text) => text.includes('third') && text.includes('with no call'),
);
waiter.kill('SIGKILL');
vellum('', 'comments', design, '--as', 'designer', ...called.map(String));
await until(foot, (now) => now === QUIET);
check(
  'said more after a call nobody heard: a `wait` that starts prints the comment as it was called, and names it as said since, but not the one he left',
  three.every((text) => said.includes(text)) &&
    said.includes(`nobody read it: #${ called[ 0 ] }, #${ called[ 1 ] } — `) &&
    !said.includes('said after'),
  called,
  said,
);

// an answer the designer has, and a comment nobody read: both ways of the tick wake for the comment
const late = [];

for (const way of [ 'keys', 'hold' ]) {
  await say('dima', comment(`by ${ way }`));
  await at('/decision/2');
  late.push(await until(foot, (now) => now.startsWith(WAKE)));
  await rest(700);
  if (way === 'keys') command('Enter');
  else {
    const [ x, y ] = js(() => {
      const { height, width, x, y } = document
        .querySelector('[data-tick]')
        .getBoundingClientRect();

      return [ x + width / 2, y + height / 2 ];
    });
    ab('mouse', 'move', String(x), String(y));
    ab('mouse', 'down');
    await rest(1300);
    ab('mouse', 'up');
  }
  late.push(await until(foot, (now) => UNHEARD.test(now)), isTicked());
}
check(
  '⌘Enter and a held tick on an answer the designer has: it stays ticked, and they wake for the comment nobody read',
  late.every((one, index) =>
    index % 3 === 0
      ? one === `${ WAKE }|unlit|`
      : index % 3 === 1
        ? UNHEARD.test(one)
        : one,
  ),
  late,
);

// the server dies
process.kill(server, 'SIGTERM');
const dead = await heard('gone');
const other = js(() => document.querySelectorAll('[role=alert]').length);
const count = js(() => document.body.innerText).includes('last good version');
const told = () =>
  js(
    () =>
      document.body.innerText.split('the local server does not answer').length -
      1,
  );
const once = [ told() ];
await at('/comments');
once.push(told());
await at('/decision/1');
await pickAt(0);
await until(words, (text) => text.includes('not saved'));
once.push(told());
server = serve();
const back = await until(listens, (word) => word !== 'gone');
check(
  'a dead server: the page says so within 5 s and once, on the comments and beside a press that waits too, and it is gone once the server is back, with no «nobody listens» in its first seconds',
  dead < 5000 &&
    other === 1 &&
    !count &&
    once.join() === '1,1,1' &&
    back === '',
  dead,
  other,
  count,
  once,
  back,
);
ab('close');
tally('bar');
