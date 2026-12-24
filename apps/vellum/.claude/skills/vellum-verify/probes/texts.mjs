// texts.mjs all <port> <job> <pid> <session> [folder for pictures] — what the panel calls where an answer is: a sent one, one the designer has, an ask
// whose spot is gone, his own comment with «settle», and a settled question with a long answer on one row. One `✅` or `🐞` line a check.
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { drive } from './drive.mjs';

const [ part, port, job, pid, session, shots ] = process.argv.slice(2);
if (!(part && port && job && pid && session)) {
  console.error('texts: all <port> <job> <pid> <session>');
  process.exit(2);
}
const { ab, check, js, key, page, rest, tally, until, view, write } = drive(
  port,
  job,
  session,
);
const go = async (to) => {
  ab('open', `${ page }${ to }`);
  ab('wait', 'aside');
  await rest(900);
};
const words = () => js(() => document.querySelector('aside').innerText);
const LONG =
  'the second one, with the wide column left as it is and the small one under it, since that is how he reads the page from top to bottom';
const asksPath = join(job, 'asks.json');
const asks = JSON.parse(readFileSync(asksPath, 'utf8'));
asks.asks[ 0 ].question =
  'which of the two layouts should the voice page open with, once the list is longer than the window?';
asks.asks[ 0 ].options[ 0 ] = LONG;
writeFileSync(asksPath, JSON.stringify(asks));
await rest(600);

await go('/ask/3');
const lost = await words();
check(
  'an ask whose spot is gone says so, on its row and open',
  lost.split('its spot is gone, the designer marks it anew').length === 3,
  lost.slice(0, 900),
);

for (const id of [ 'ask-1', 'ask-2' ])
  await write('answer', { id, isReady: true, note: '', pick: 0 });
await write('send', { key: randomUUID() });
await go('/ask/1');
const sent = await words();
execFileSync('node', [ 'cli/vellum.ts', 'mark', job, 'ask-1', 'seen' ]);
const read = await until(words, (text) => text.includes('the designer has it'));
check(
  'an answer he sent says «sent, not read yet», and «the designer has it» once it is read',
  sent.includes('sent, not read yet') &&
    !sent.includes('the designer has it') &&
    read.includes('the designer has it'),
  sent.slice(0, 700),
  read.slice(0, 700),
);

for (const [ width, high ] of [
  [ 1440, 900 ],
  [ 768, 900 ],
  [ 390, 844 ],
]) {
  ab('set', 'viewport', String(width), String(high));
  await go('/ask/2');
  if (
    await js(
      () =>
        document.querySelector('[data-settled] [role=switch]')?.ariaChecked ===
        'false',
    )
  )
    js(() => document.querySelector('[data-settled] [role=switch]').click());
  await rest(400);
  const row = await js(() => {
    const li = document.querySelector('[data-ask="ask-1"]');
    const [ question, answer ] = [ '[data-question]', '[data-said]' ].map((one) =>
      li.querySelector(one),
    );

    return {
      answer: answer.textContent,
      half:
        question.getBoundingClientRect().width /
        li.getBoundingClientRect().width,
      high:  li.getBoundingClientRect().height,
      isCut: answer.scrollWidth > answer.clientWidth,
      isInside:
        answer.getBoundingClientRect().right <=
        li.getBoundingClientRect().right,
      row:   li.getBoundingClientRect().width,
      seen:  answer.clientWidth,
      title: answer.title,
      whole: question.title,
    };
  });
  if (shots) ab('screenshot', `${ shots }/texts-${ width }.png`);
  check(
    `at ${ width } px a settled question keeps half of its row, and its long answer is the one cut, whole in its title`,
    row.half >= 0.5 &&
      row.isCut &&
      row.isInside &&
      row.high < 45 &&
      row.seen > 20 &&
      row.answer.startsWith(LONG) &&
      row.title.includes(LONG) &&
      row.whole.startsWith('which of the two layouts'),
    row,
  );
}
ab('set', 'viewport', '1440', '900');

await write('comments', {
  by:     'dima',
  writes: [ 1, 2 ].map((one) => ({
    board: asks.asks[ 0 ].board,
    id:    randomUUID(),
    kind:  'open at pin',
    pin:   'ask-1',
    text:  `thinner ${ one }`,
  })),
});
const [ first, second ] = (await view()).comments.map(({ number }) => number);
const button = () =>
  js(() => {
    const one = document.querySelector('[data-resolve]');

    return one && { says: one.innerText.trim(), title: one.title };
  });
await go(`/comment/${ first }`);
const settle = await button();
await rest(500);
js(() => document.querySelector('[data-resolve]')?.click());
const state = async (number) =>
  (await view()).comments.find((one) => one.number === number)?.state;
const pressed = await until(
  () => state(first),
  (now) => now === 'resolved',
);
await go(`/comment/${ second }`);
await rest(500);
key('r');
const keyed = await until(
  () => state(second),
  (now) => now === 'resolved',
);
check(
  'his own open comment has «settle», its key in the hint; the button and the key both settle it',
  settle?.says === 'settle' &&
    settle.title === 'settle (r)' &&
    pressed === 'resolved' &&
    keyed === 'resolved',
  settle,
  pressed,
  keyed,
);
tally('texts');
