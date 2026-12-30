// chat.mjs all <port> <design> <pid> <session> [folder for shots] — an open comment as a chat, one `✅` or `🐞` line a check:
// whose words stand where, one size, a name where the speaker changes, the time on hover, and the chip that says the screen.
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';

import { drive, fromKit } from './drive.mjs';

const { design, more, port, session } = fromKit('all');
const { ab, check, js, key, page, rest, tally, until, vellum, view, write } =
  drive(port, design, session);
const [ folder ] = more;
const shoot = (name) =>
  folder && ab('screenshot', join(folder, `chat-${ name }.png`));

const say = (by, one) =>
  write('comments', { by, writes: [{ id: randomUUID(), ...one }] });
const { screen } = (await view()).decisions[ 0 ];
const open = (by, text, more = {}) =>
  say(by, { kind: 'open at pin', pin: 'ask-1', screen, text, ...more });
/** an agent reads it before it answers */
const answer = (by, text) => {
  vellum([ 'comments', design, '--as', by ]);
  const said = vellum(
    [ 'comments', design, 'answer', '--as', by ],
    `#1 reply ${ text }\n`,
  );
  if (said.code !== 0) console.log(`🐞 ${ by } could not answer`, said);
};
const sawNow = async (number) =>
  (await view()).comments.find((one) => one.number === number).words.length;

// one of his, two agents under it; one of an agent that asks, which he ticks
await open('dima', 'make this one thinner\nand lighter');
answer('clio', 'how thin? 1 px or 2');
answer('clio', 'and the shadow under it too?');
await say('dima', { comment: 1, kind: 'reply', text: '1 px, no shadow' });
answer('codie', 'the token is `--line`');
await say('dima', {
  comment: 1,
  kind:    'reply',
  text:    'a long one, so it wraps: the shadow made it look like a button, and it is none, so away with it',
});
vellum([
  'comments',
  design,
  'open',
  '--as',
  'clio',
  '--pick',
  'the round one',
  'Main',
  'Jessica',
  'which font for the big number?',
]);

const talk = () =>
  js(() => {
    const row = document.querySelector('[data-comment][data-open]');
    const list = row.querySelector('[data-chat]').getBoundingClientRect();

    return {
      entries: [ ...row.querySelectorAll('[data-said-by]') ].map((entry) => {
        const bubble = entry.querySelector('[data-bubble-of-words]');
        const box = bubble.getBoundingClientRect();
        const text = bubble.querySelector('.select-text');

        return {
          by:   entry.dataset.saidBy,
          name: entry.querySelector('[data-name]')?.innerText ?? '',
          side:
            Math.abs(box.right - list.right) < 1 && box.left > list.left + 8
              ? 'right'
              : Math.abs(box.left - list.left) < 1 && box.right < list.right - 8
                ? 'left'
                : 'both',
          size:  text && getComputedStyle(text).fontSize,
          title: bubble.title,
          words: bubble.innerText,
        };
      }),
      wide: row.scrollWidth <= row.clientWidth,
    };
  });
const chip = (number) =>
  js((one) => {
    const row = document.querySelector(`[data-comment="${ one }"]`);
    const all = [ ...row.querySelectorAll('[data-chip]') ];

    return {
      count:  all.length,
      isLink: all[ 0 ].closest('a').getAttribute('href'),
      name:   all[ 0 ].querySelector('[title]').title,
      spoken: all[ 0 ].closest('a').innerText.replaceAll(/\s+/g, ' '),
      words:  all[ 0 ].querySelector('span > span').innerText,
    };
  }, String(number));

for (const wide of [ '1440', '390' ]) {
  ab('set', 'viewport', wide, wide === '390' ? '844' : '900');
  ab('open', `${ page }/comment/1`);
  await until(() => js(() => !!document.querySelector('[data-chat]')), Boolean);
  await rest(700);
  const { entries, wide: isWhole } = talk();
  shoot(wide);
  check(
    `${ wide } his words stand at the right, an agent's at the left, each in a bubble of its own and of one size`,
    isWhole &&
      entries.length === 6 &&
      entries.every(
        ({ by, side }) => side === (by === 'dima' ? 'right' : 'left'),
      ) &&
      new Set(entries.map(({ size }) => size)).size === 1 &&
      entries[ 0 ].words.includes('make this one thinner\nand lighter'),
    entries,
  );
  check(
    `${ wide } the name stands once where the speaker changes, and the whole time on each bubble's hover`,
    entries.map(({ name }) => name).join() === 'you,clio,,you,codie,you' &&
      entries.every(({ title: at }) =>
        /^\w+,? \d+ \w+ \d{4}, \d\d:\d\d$/.test(at),
      ),
    entries.map(({ name, title: at }) => [ name, at ]),
  );
  const shown = chip(1);
  check(
    `${ wide } one chip says the screen, a link that folds it; the element is on its hover and read aloud`,
    shown.count === 1 &&
      shown.isLink.endsWith('/comments') &&
      shown.name.endsWith(`, on ${ shown.words.split('\n')[ 0 ] }`) &&
      shown.spoken.includes(shown.name.split(', on ')[ 0 ]),
    shown,
  );
  key('Escape');
}

// what an agent would take, and his tick, in the bubbles they belong to
ab('set', 'viewport', '1440', '900');
ab('open', `${ page }/comment/2`);
await until(() => js(() => !!document.querySelector('[data-replay]')), Boolean);
await rest(700);
shoot('decisions');
const before = await sawNow(2);
key('Enter');
await until(
  () => sawNow(2),
  (count) => count > before,
);
ab('open', `${ page }/comment/2`);
await until(() => js(() => !!document.querySelector('[data-chat]')), Boolean);
await rest(700);
const asked = talk().entries;
shoot('ticked');
check(
  'what an agent would take stands in its bubble, «ticked it» in his',
  asked.length === 2 &&
    asked[ 0 ].side === 'left' &&
    asked[ 0 ].words.includes('clio would take: the round one') &&
    asked[ 1 ].side === 'right' &&
    asked[ 1 ].words.includes('ticked it'),
  asked,
);

ab('open', `${ page }/comments`);
await until(() => js(() => !!document.querySelector('[data-chip]')), Boolean);
await rest(500);
shoot('folded');
const folded = js(() => {
  const row = document.querySelector('[data-comment="1"]');

  return {
    chat:  !!row.querySelector('[data-chat]'),
    first: getComputedStyle(row.querySelector('[data-topic]')).fontSize,
    words: row.innerText,
  };
});
check(
  'folded it is as before: the first words large, the last ones under them, and the chip',
  !folded.chat &&
    folded.first === '17px' &&
    folded.words.includes('make this one thinner') &&
    folded.words.includes('you: a long one') &&
    chip(1).count === 1,
  folded,
);
ab('close');
tally('chat');
