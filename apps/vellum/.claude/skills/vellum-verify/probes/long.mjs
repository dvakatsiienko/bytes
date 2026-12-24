// long.mjs all <port> <job> <pid> <session> — a send of 40 answers and one of 30 long comments, as the Monitor of the
// designer gets it: a print a part, cut at 500 characters a line and 3,000 in all. No browser.
import { execSync, spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { app, drive } from './drive.mjs';

const [ part, port, job, pid, session ] = process.argv.slice(2);
if (!(part && port && job && pid && session)) {
  console.error('long: all <port> <job> <pid> <session>');
  process.exit(2);
}
const { check, rest, tally, write } = drive(port, job, session);

const path = join(job, 'asks.json');
const asks = JSON.parse(readFileSync(path, 'utf8'));
const [ first ] = asks.asks;
const main = join(job, asks.boards, first.board);
const names = Array.from({ length: 40 }, (_, index) => `ask-${ index + 101 }`);
asks.asks = names.map((id) => ({
  ...first,
  id,
  question: `what about ${ id }?`,
}));
writeFileSync(path, JSON.stringify(asks));
writeFileSync(
  main,
  readFileSync(main, 'utf8').replace(
    '</x-dc>',
    `${ names.map((id) => `<p id="${ id }">${ id }</p>`).join('') }</x-dc>`,
  ),
);
// one long line, or a few short ones: both ways he types
const noteOf = (index) =>
  `${ index % 2 === 0 ? 'and a word more '.repeat(index) : 'a line\n'.repeat(index % 7) }\u001B]0;x\u0007\u009B2J\rend of note ${ index }`;
const tick = (index) =>
  write('answer', {
    id:      names[ index ],
    isReady: true,
    key:     randomUUID(),
    note:    noteOf(index),
    pick:    0,
  });

for (let index = 0; index < 39; index += 1) await tick(index);

const prints = [];
let last = 0;
const waiter = spawn('node', [ 'cli/vellum.ts', 'wait', job ], { cwd: app });
waiter.stdout.on('data', (chunk) => {
  // what lands within 200 ms is one event
  if (Date.now() - last > 200) prints.push('');
  last = Date.now();
  prints[ prints.length - 1 ] += chunk;
});
process.once('exit', () => waiter.kill('SIGKILL'));
/** the prints of one send, once its last line is out */
const printed = async () => {
  for (let tries = 0; tries < 60; tries += 1) {
    await rest(250);
    if (prints.at(-1)?.includes('--handover')) break;
  }
  await rest(500);

  return prints.splice(0);
};
const unfolded = (text) =>
  text
    .replaceAll(/^(?:part \d+ of \d+|\(the one above goes on\))\n/gm, '')
    // what goes on stands four spaces further in than the line it is of
    .replaceAll(/\\\n {6,8}/g, '');
const isWhole = (some) =>
  some.every(
    (print) =>
      print.length < 2900 &&
      print.split('\n').every((line) => line.length < 490),
  );
const ledger = () =>
  [ 'round-1.jsonl', 'comments.jsonl' ].map((name) => {
    const file = join(job, 'replies', name);

    return existsSync(file) ? readFileSync(file, 'utf8') : '';
  });
const run = (call) => execSync(call, { cwd: app, encoding: 'utf8' });
const callOf = (some) =>
  some.at(-1).trimEnd().split('\n').at(-1).split('marked by it: ')[ 1 ] ??
  'false';

await tick(39);
const answers = await printed();
const said = unfolded(answers.join(''));
const wanted = names.map((_, index) => `end of note ${ index }\n`);
const before = ledger();
const again = run(callOf(answers));
check(
  `40 answers in one send: ${ answers.length } parts, none that a Monitor cuts, every word in them; the last line, run, prints it again and writes nothing down`,
  answers.length > 3 &&
    answers.length <= 8 &&
    isWhole(answers) &&
    answers[ 0 ].startsWith(`part 1 of ${ answers.length }\n`) &&
    wanted.every((words) => said.includes(words)) &&
    said.startsWith(again) &&
    ledger().join() === before.join(),
  answers.map(({ length }) => length),
  wanted.filter((words) => !said.includes(words)),
  callOf(answers),
);

const folded = answers.join('').match(/bun run vellum mark [^]*?VERSION/)?.[ 0 ];
const marked = run(folded.replace('VERSION', 'v9'));
check(
  'a note with codes for a terminal in it prints without them',
  ledger()[ 0 ].includes(String.raw`\u001b`) &&
    !/[^\P{Cc}\n\t]/u.test(answers.join('') + again),
);
check(
  'the mark line, folded over two, runs as it stands',
  folded.includes('\\\n') &&
    ledger()[ 0 ].split('"kind":"applied"').length === 41,
  folded,
  marked,
);

await write('comments', {
  by:     'dima',
  writes: Array.from({ length: 30 }, (_, index) => ({
    board: first.board,
    id:    randomUUID(),
    kind:  'open at pin',
    pin:   names[ index ],
    text:  `${ 'over here too '.repeat(index * 6) }end of comment ${ index }`,
  })),
});
await write('send', { key: randomUUID() });
const comments = await printed();
const all = run(callOf(comments));
check(
  '30 long comments, more than a Monitor lets through in a row: eight prints, the last says so, and its call has them all',
  comments.length === 8 &&
    isWhole(comments) &&
    comments[ 7 ].includes('too long for here') &&
    Array.from({ length: 30 }, (_, index) => `end of comment ${ index }\n`).every(
      (words) => all.includes(words),
    ),
  comments.map(({ length }) => length),
  all.length,
);
waiter.kill('SIGKILL');
tally('long');
