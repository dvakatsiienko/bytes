// pins.mjs all <port> <job> <pid> <session> — an ask whose pin, question or board goes away under him, one `✅` or `🐞`
// line a check, by real presses and the real command. It adds asks to the job and drops one of its boards.
import { spawn, spawnSync } from 'node:child_process';
import {
  existsSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';

import { app, drive } from './drive.mjs';

const [ part, port, job, pid, session ] = process.argv.slice(2);
if (!(part && port && job && pid && session)) {
  console.error('pins: all <port> <job> <pid> <session>');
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
  tally,
  type,
  until,
  view,
} = drive(port, job, session);

const asksPath = join(job, 'asks.json');
const readAsks = () => JSON.parse(readFileSync(asksPath, 'utf8'));
const boards = join(job, readAsks().boards);
const edit = (path, change) =>
  writeFileSync(path, change(readFileSync(path, 'utf8')));
const editAsks = (change) => {
  const asks = readAsks();
  change(asks);
  writeFileSync(asksPath, JSON.stringify(asks));
};
const round = () => {
  const path = join(job, 'replies/round-1.jsonl');

  return existsSync(path)
    ? readFileSync(path, 'utf8')
        .trim()
        .split('\n')
        .filter(Boolean)
        .map((line) => JSON.parse(line))
    : [];
};
const sends = () => round().filter(({ kind }) => kind === 'sent').length;
const words = () => panel().replaceAll(/\s+/g, ' ');
const at = async (path) => {
  move(path);
  await rest(300);
};
const vellum = (...args) => {
  const { stderr, stdout } = spawnSync('node', [ 'cli/vellum.ts', ...args ], {
    cwd:      app,
    encoding: 'utf8',
  });

  return stdout + stderr;
};
let said = '';
const waiter = spawn('node', [ 'cli/vellum.ts', 'wait', job ], { cwd: app });
waiter.stdout.on('data', (chunk) => {
  said += chunk;
});
process.once('exit', () => waiter.kill('SIGKILL'));

ab('close');
ab('set', 'viewport', '1440', '900');
ab('open', `${ page }/ask/1`);
ab('wait', 'aside');
await rest(700);

// answered, then a save takes the pin of the last open one, and later of an answered one
key('1');
key('Enter');
await until(
  () => round().some(({ ready }) => ready),
  (isTicked) => isTicked,
);
const main = join(boards, readAsks().asks[ 0 ].board);
const second = join(boards, readAsks().asks[ 1 ].board);
edit(second, (html) => html.replace('id="ask-2"', 'id="was-2"'));
await rest(3500);
check(
  'a save that takes the pin of the last open ask sends nothing by itself, and the bar says what does',
  sends() === 0 &&
    words().includes('nothing else is open: «send all» sends them'),
  sends(),
  words().slice(-500),
);
edit(second, (html) => html.replace('id="was-2"', 'id="ask-2"'));
edit(main, (html) => html.replace('id="ask-1"', 'id="was-1"'));
await rest(600);
const waits = words();
await at('/ask/2');
key('1');
key('Enter');
await until(sends, (many) => many === 1);
await until(
  () => said,
  (text) => text.includes('handed over'),
);
const announced = vellum('round', job);
check(
  'an answer whose pin went away: the bar, the handover and `round` name it, and it goes with the next send once the pin is back',
  waits.includes('1 waits for its pin') &&
    said.includes(
      "stuck, dima's answer cannot be handed over: ask-1 (no pin on ",
    ) &&
    said.includes('ask-2@1') &&
    !said.includes('ask-1@1') &&
    announced.includes("stuck, dima's answer cannot be handed over: ask-1"),
  waits.slice(-300),
  said,
  announced,
);
edit(main, (html) => html.replace('id="was-1"', 'id="ask-1"'));
await rest(600);
await pressButton('send all');
await until(
  () => said,
  (text) => text.includes('ask-1@1'),
);
check('the pin back: «send all» hands it over', said.includes('ask-1@1'), said);

// a question that goes away under typed words: in the line, and in a refused press
const [ first ] = readAsks().asks;
const asked = (id, question) => ({ ...first, id, question, round: undefined });
editAsks(({ asks }) =>
  asks.push(asked('ask-7', 'how thick?'), asked('ask-8', 'how tall?')),
);
edit(main, (html) =>
  html
    .replace('id="ask-1"', 'id="ask-1" ')
    .replace(
      '</x-dc>',
      '<p id="ask-7">seven</p><p id="ask-8">eight</p></x-dc>',
    ),
);
await rest(700);
await at('/ask/7');
ab('focus', 'aside textarea');
type('half as thick');
await rest(200);
editAsks(({ asks }) => {
  asks.find(({ id }) => id === 'ask-7').question = 'which colour?';
});
await until(words, (text) => text.includes('the question is gone'));
const offered = button('make it a comment on its board') !== null;
await pressButton('make it a comment on its board');
const { comments } = await until(view, (job) => job.comments.length === 1);
check(
  'a note whose question changed goes as a comment on the same element with one press, its question with it',
  offered &&
    comments[ 0 ]?.words[ 0 ].text === 'on «how thick?»:\nhalf as thick' &&
    comments[ 0 ].address.text === 'seven' &&
    !words().includes('the question is gone'),
  offered,
  comments,
);

// pressed while asks.json is half written: held, not refused; and by then the question is another one
const whole = readFileSync(asksPath, 'utf8');
await at('/ask/8');
writeFileSync(asksPath, whole.slice(0, 200));
ab('focus', 'aside textarea');
type('very tall');
key('Enter');
await until(words, (text) => text.includes('1 of yours not saved'));
const held = words();
writeFileSync(asksPath, whole.replace('how tall?', 'how wide?'));
await until(words, (text) => text.includes('not done:'));
const refused = words();
const useless = [ button('press it again'), button('save the words alone') ];
await pressButton('make it a comment on its board');
const two = await until(view, (job) => job.comments.length === 2);
check(
  'a press on a half-written asks.json waits; refused since the question changed, it offers only what can work, and its words land as a comment',
  held.includes('asks.json is not valid json') &&
    !held.includes('not done') &&
    refused.includes('asks something else now') &&
    useless.every((one) => one === null) &&
    two.comments[ 1 ]?.words[ 0 ].text === 'on «how tall?»:\nvery tall' &&
    !words().includes('not saved'),
  held.slice(-500),
  refused.slice(-500),
  useless,
  two.comments.map((one) => one.words),
);

// an ask with no pin takes his answer as a comment that stays with it
edit(main, (html) => html.replace('id="ask-8"', 'id="was-8"'));
await at('/ask/8');
await until(words, (text) => text.includes('its spot is gone'));
ab('focus', 'aside [data-open] textarea');
type('as wide ');
// the designer pins it again under his hands, and takes the pin off once more: his keys stay in the line
edit(main, (html) => html.replace('id="was-8"', 'id="ask-8"'));
await until(words, (text) => !text.includes('its spot is gone'));
type('as 2 ');
edit(main, (html) => html.replace('id="ask-8"', 'id="was-8"'));
await until(words, (text) => text.includes('its spot is gone'));
type('rows');
const { answer: early } = (await view()).asks.find(({ id }) => id === 'ask-8');
key('Enter');
const tied = await until(words, (text) => text.includes('you answered in #3'));
await at('/ask/1');
const row = js(
  () => document.querySelector('[data-ask="ask-8"]').innerText,
).replaceAll(/\s+/g, ' ');
await pressButton('send …');
await until(
  () => said,
  (text) => text.includes('as wide as 2 rows'),
);
check(
  'an answer to an ask with no pin: the ask and its row say «you answered in #3», and the designer reads it under the ask',
  tied.includes('you answered in #3') &&
    row.includes('you answered in #3') &&
    early === undefined &&
    /ask-8, answered in a comment since its pin was gone — how wide\?\n#3 on [^\n]+\n.*as wide as 2 rows/s.test(
      said,
    ) &&
    /ask-8 \(no pin on [^)]+, he answered in #3\)/.test(said),
  tied.slice(0, 400),
  row,
  said.slice(-900),
);

// its round is over and cleared with words half typed under it: his to throw away, to have back, to make a comment
editAsks(({ asks }) => asks.push(asked('ask-9', 'how deep?')));
edit(main, (html) =>
  html.replace('<p id="ask-7">', '<p id="ask-9">nine</p><p id="ask-7">'),
);
await at('/ask/9');
ab('focus', 'aside [data-open] textarea');
type('one more step');
await rest(200);
const replies = join(job, 'replies/round-1.jsonl');
renameSync(replies, join(job, 'round-1.binned'));
editAsks((file) => {
  file.round = 2;

  for (const ask of file.asks) ask.round ??= 1;
});
const cleared = await until(words, (text) =>
  text.includes('its replies are cleared'),
);
const kept = () => words().split('one more step').length - 1;
const stood = kept();
await pressButton('throw away');
await until(kept, (many) => many === 0);
const thrown = kept();
await pressButton('undo');
const put = await until(kept, (many) => many === 1);
await pressButton('make it a comment on its board');
const three = await until(view, (job) =>
  job.comments.some((one) => one.words[ 0 ].text.includes('one more step')),
);
check(
  'words under a question of a cleared round: thrown away, back by undo, and made a comment on its element',
  cleared.includes('not sent') &&
    stood === 1 &&
    thrown === 0 &&
    put === 1 &&
    three.comments.at(-1).words[ 0 ].text === 'on «how deep?»:\none more step' &&
    three.comments.at(-1).address.text === 'nine' &&
    !words().includes('not sent: the question'),
  cleared.slice(0, 500),
  [ stood, thrown, put ],
  three.comments.at(-1),
  words().slice(0, 500),
);
renameSync(join(job, 'round-1.binned'), replies);
editAsks((file) => {
  file.round = 1;
});

// its board leaves the canvas, then a board loses its file
const canvas = join(boards, 'canvas.json');
const third = readAsks().asks[ 2 ];
edit(canvas, (text) => {
  const json = JSON.parse(text);
  delete json.boards[ third.board ];

  return JSON.stringify(json);
});
await at(`/ask/${ third.id.slice(4) }`);
await until(words, (text) => text.includes('its board is gone'));
const gone = words();
await at('/ask/1');
await rest(500);
const ring = js(() => document.querySelector('[data-ring]')?.dataset.ring);
check(
  'a board taken off the canvas: its ask says so, the page and the other asks stand',
  gone.includes('its board is gone') &&
    gone.includes('the designer took its board away') &&
    ring === 'ask-1' &&
    !js(() => document.body.innerText).includes('showing the last good'),
  gone.slice(0, 600),
  ring,
);
const other = Object.keys(JSON.parse(readFileSync(canvas, 'utf8')).boards).find(
  (file) => !readAsks().asks.some(({ board }) => board === file),
);
rmSync(join(boards, other));
await rest(700);
const left = await view();
check(
  'a board with no file is left out, and the rest reads on',
  left.boards.length > 0 && !left.boards.some(({ file }) => file === other),
  left.error,
);

// a browser with no room: the words stay in their line too, until they land
await at('/ask/1');
js(() => {
  Storage.prototype.setItem = () => {
    throw new Error('full');
  };
});
ab('focus', 'aside textarea');
type('no room for this');
key('Enter');
await until(
  () => round().filter(({ note }) => note === 'no room for this').length,
  (many) => many === 1,
);
await at('/ask/1');
await rest(500);
const line = js(() => document.querySelector('aside textarea')?.value);
check(
  'a browser with no room: the words land once, and leave the line then',
  round().filter(({ note }) => note === 'no room for this').length === 1 &&
    line === '',
  line,
);

// typed, with no tick: they go to the store that has room, and a reload finds them
const lineIs = (text) =>
  until(
    () => js(() => document.querySelector('aside textarea')?.value ?? null),
    (value) => value === text,
  );
const typeHere = async (text) => {
  js(() => {
    Storage.prototype.setItem = () => {
      throw new Error('full');
    };
  });
  ab('focus', 'aside textarea');
  type(text);
  await rest(400);
};
const isTold = () => words().includes('your browser has no room to keep');
await at('/ask/2');
await typeHere('no tick yet');
const quiet = isTold();
ab('reload');
const found = await lineIs('no tick yet');
ab('reload');
check(
  'a browser with no room: words with no tick stand after a reload, and after one more once there is room',
  !quiet && found === 'no tick yet' && (await lineIs(found)) === found,
  quiet,
  found,
);
// a second tab that knows of none in the other store has the line after them
ab('tab', 'new', `${ page }/ask/2`);
await lineIs('no tick yet');
ab('tab', 't1');
await typeHere('older, ');
ab('tab', 't2');
// it has heard what the first one typed, with the cursor behind it
ab('focus', 'aside textarea');
type('newer, ');
await rest(400);
ab('tab', 'close');
ab('tab', 't1');
ab('reload');
const newest = await lineIs('older, no tick yetnewer, ');
await rest(500);
check(
  'words another tab typed since are not put back to older ones by a reload',
  newest === 'older, no tick yetnewer, ' && (await lineIs(newest)) === newest,
  newest,
);
js(() => {
  IDBFactory.prototype.open = () => {
    throw new Error('blocked');
  };
});
await typeHere(', and more');
const told = [
  isTold(),
  js(() => !dispatchEvent(new Event('beforeunload', { cancelable: true }))),
];
key('Enter');
await until(
  () => round().filter(({ note }) => note?.includes('and more')).length,
  (many) => many === 1,
);
check(
  'a browser that keeps nothing says so beside the line, and asks before a reload; Enter still gives the words',
  told.every(Boolean) &&
    round().filter(({ note }) => note?.includes('and more')).length === 1 &&
    !isTold(),
  told,
  words(),
);
waiter.kill('SIGKILL');
ab('close');
tally('pins');
