// bar.mjs all <port> <job> <pid> <session> — who listens, where each comment stands, what is not sent and a dead server, one
// `✅` or `🐞` line a check. It stops <pid> and starts a server of its own, whose pid it prints.
import { spawn, spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';

import { app, drive } from './drive.mjs';

const [ part, port, job, pid, session ] = process.argv.slice(2);
if (!(part && port && job && pid && session)) {
  console.error('bar: all <port> <job> <pid> <session>');
  process.exit(2);
}
const {
  ab,
  button,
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
} = drive(port, job, session);

let server = Number(pid);
let waiter;
process.once('exit', () => {
  waiter?.kill('SIGKILL');
  console.log(`the server runs again, pid=${ server }`);
});
let said = '';
const wait = () => {
  waiter = spawn('node', [ 'cli/vellum.ts', 'wait', job ], { cwd: app });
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
const { board } = (await view()).asks[ 0 ];
const comment = (text) => ({
  board,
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
await pressButton('send 1 comment');
stands.push(
  await until(
    () => standing(1),
    (word) => word === 'sent, not read yet',
  ),
);
waiter.kill('SIGCONT');
stands.push(
  await until(
    () => standing(1),
    (word) => word === 'the designer has it',
  ),
);
const arrived = await until(words, (text) =>
  text.includes('the designer has it since'),
);
vellum('', 'comments', job, 'claim', '--as', 'clio');
stands.push(
  await until(
    () => standing(1),
    (word) => word.includes('is on it'),
  ),
);
check(
  'a comment says where it stands: not sent; sent, not read yet; the designer has it; clio is on it',
  stands.join('|') ===
    'not sent|sent, not read yet|the designer has it|clio is on it',
  stands,
);

// clio answers it, asks something of her own, and he answers that
vellum('#1 reply how thin?\n', 'comments', job, 'answer', '--as', 'clio');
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
await pressButton('send 1 comment');
await until(
  () => said,
  (text) => text.includes('and one for the designer'),
);
await rest(700);
const waits = standing(3);
const list = vellum('', 'comments', job, '--as', 'clio');
const read = await until(
  () => standing(3),
  (word) => word === 'the designer has it',
);
check(
  'his answer to clio waits for clio, and no send takes it; the designer is told what clio answered; her own list has it first',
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

// the round goes, then he leaves three more
await write('answer', { id: 'ask-1', isReady: true, note: '', pick: 0 });
await write('send', { key: randomUUID() });
await at('');
const partly = await until(words, (text) =>
  /the designer has it since [\d:]+, 1 still open/.test(text),
);
check(
  'the bar says that a send arrived: the comments under the comments, some of the answers while an ask is still open',
  arrived.includes('the designer has it since') &&
    /the designer has it since [\d:]+, 1 still open/.test(partly),
  arrived.slice(-160),
  partly.slice(-160),
);
await write('answer', {
  id:      'ask-2',
  isReady: true,
  note:    'as it was',
  pick:    0,
});
const before = await until(
  () => js(() => document.title),
  (title) => title.startsWith('(1)'),
);
await say('dima', comment('a'), comment('b'), comment('c'));
await until(
  () => button('send 3 comments'),
  (found) => found !== null,
);
const isSolid = js(
  () =>
    getComputedStyle(
      [ ...document.querySelectorAll('aside button') ].find(
        (one) => one.innerText === 'send 3 comments',
      ),
    ).backgroundColor,
);
const loud = js(() => document.title);
await pressButton('send 3 comments');
await until(
  () => js(() => document.title),
  (title) => title === before,
);
check(
  'three comments after the round: the tab counts them, the button is solid and says «send 3 comments», and once sent all is quiet',
  Number(/\d+/.exec(loud)?.[ 0 ]) === Number(/\d+/.exec(before)?.[ 0 ] ?? 0) + 3 &&
    !/rgba\(0, 0, 0, 0\)|rgb\(255, 255, 255\)/.test(isSolid) &&
    js(() => document.title) === before,
  before,
  loud,
  isSolid,
  js(() => document.title),
);

// nobody listens: what is sent is kept, and one line says so
waiter.kill('SIGKILL');
await heard('no');
await at('/ask/2');
await pressButton('reopen');
await until(words, (text) => text.includes('1 taken back, not sent'));
const senders = js(() =>
  [ ...document.querySelectorAll('aside button') ]
    .map((one) => one.innerText)
    .filter((text) => text.startsWith('send')),
);
const marked = js(() =>
  [ ...document.querySelectorAll('aside [data-open] ol button') ]
    .filter((one) => one.innerText.includes('you sent this'))
    .map((one) => one.innerText.replaceAll(/\s+/g, ' ')),
);
check(
  'a reopened answer: one button sends, it says what goes, and the pick the designer has is marked',
  senders.join() === 'send «taken back»' &&
    marked.length === 1 &&
    marked[ 0 ].startsWith('1 '),
  senders,
  marked,
);
// another pick on an answer the designer has, and off it again
const bar = () =>
  js(() => {
    const found = [ ...document.querySelectorAll('aside button') ].at(-1);

    return [ found.disabled, found.innerText.trim(), found.title ];
  });
const pickSecond = async () => {
  await rest(700);
  js(() => document.querySelectorAll('aside [data-open] ol button')[ 1 ].click());
};
await pickSecond();
const picked = [
  await until(words, (text) => text.includes('changed, not ticked')),
  bar(),
  js(() => document.querySelector('aside [data-open] form p')?.innerText ?? ''),
];
// with a comment to send beside it, the button goes, and its title names what goes with it
const [{ comment: beside }] = await say('dima', comment('and this one'));
await until(bar, ([ isOff ]) => !isOff);
picked.push(bar());
await say('dima', { comment: beside, id: randomUUID(), kind: 'remove' });
await pickSecond();
await until(words, (text) => text.includes('1 taken back, not sent'));
check(
  'another option on a sent answer: nothing says «taken back», the button waits for the tick and says so, and so does the line under it; off again, it is taken back',
  picked[ 0 ].includes('1 changed, not ticked') &&
    !picked[ 0 ].includes('taken back') &&
    picked[ 1 ].join() ===
      'true,tick it to send,the designer still has your old answer: the new one goes with its tick' &&
    picked[ 2 ].startsWith('changed: ') &&
    picked[ 3 ][ 2 ].startsWith('an answer you changed goes as «taken back»') &&
    bar()[ 1 ] === 'send «taken back»',
  picked,
  bar(),
);
await pressButton('send «taken back»');
const kept = await until(words, (text) => text.includes('saved.'));
await say('dima', comment('one more'));
await at('/comments');
const more = await until(words, (text) => text.includes('not sent yet'));
const heads = js(() =>
  [ ...document.querySelectorAll('aside h2') ].map((one) =>
    one.innerText.replace(/\s*\d+$/, ''),
  ),
);
check(
  'sent with nobody there: «saved. the designer gets it when they are back», and no «nobody listens» beside it, also once more waits',
  kept.includes('saved. the designer gets it when they are back') &&
    !kept.includes('nobody listens') &&
    more.includes('what you sent before is saved, the rest is not sent yet') &&
    !more.includes('nobody listens'),
  kept.slice(-200),
  more.slice(-200),
);
check(
  'a comment nobody sent stands first, under «not sent yet»',
  heads[ 0 ] === 'not sent yet' && heads.length > 1,
  heads,
);
await pressButton('send 1 comment');
await until(
  () =>
    js(() =>
      Object.keys(localStorage).some((one) => one.startsWith('unsent-press/')),
    ),
  (waits) => !waits,
);
await until(words, (text) => text.includes('saved.'));

// the server dies
process.kill(server, 'SIGTERM');
const dead = await heard('gone');
const other = js(() => document.querySelectorAll('[role=alert]').length);
const count = js(() => document.body.innerText).includes('last good version');
server = serve();
const back = await until(listens, (word) => word !== 'gone');
check(
  'a dead server: the bar alone says so within 5 s, and it is gone once the server is back, with no «nobody listens» in its first seconds',
  dead < 5000 && other === 1 && !count && back === '',
  dead,
  other,
  count,
  back,
);
ab('close');
tally('bar');
