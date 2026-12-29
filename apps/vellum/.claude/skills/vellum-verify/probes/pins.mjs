// pins.mjs all <port> <design> <pid> <session> — a decision whose pin, question or screen goes away under him, one `✅` or `🐞`
// line a check, by real presses and the real command. It adds decisions to the design and drops one of its screens.
import {
  existsSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';

import { drive, fromKit } from './drive.mjs';

const { design, port, session } = fromKit('all');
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
  startWait,
  vellum,
} = drive(port, design, session);

const decisionsPath = join(design, 'decisions.json');
const readDecisions = () => JSON.parse(readFileSync(decisionsPath, 'utf8'));
const screens = join(design, readDecisions().screens);
const edit = (path, change) =>
  writeFileSync(path, change(readFileSync(path, 'utf8')));
const editDecisions = (change) => {
  const decisions = readDecisions();
  change(decisions);
  writeFileSync(decisionsPath, JSON.stringify(decisions));
};
const round = () => {
  const path = join(design, 'replies/round-1.jsonl');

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
const waiter = startWait();
const WAKE = 'wake the designer';

ab('close');
ab('set', 'viewport', '1440', '900');
ab('open', `${ page }/decision/1`);
ab('wait', 'aside');
await rest(700);

// answered, then a save takes the pin of the last open one, and later of an answered one
key('1');
key('Enter');
await until(
  () => round().some(({ ready }) => ready),
  (isTicked) => isTicked,
);
const main = join(screens, readDecisions().decisions[ 0 ].screen);
const second = join(screens, readDecisions().decisions[ 1 ].screen);
edit(second, (html) => html.replace('id="ask-2"', 'id="was-2"'));
await rest(3500);
check(
  'a save that takes the pin of the last open decision wakes nobody, and the button stands for the one he ticked',
  sends() === 0 && button(WAKE) !== null,
  sends(),
  words().slice(-500),
);
edit(second, (html) => html.replace('id="was-2"', 'id="ask-2"'));
edit(main, (html) => html.replace('id="ask-1"', 'id="was-1"'));
await rest(600);
const waits = words();
await at('/decision/2');
key('1');
key('Enter');
await pressButton(WAKE);
await until(sends, (many) => many === 1);
await until(waiter.said, (text) => text.includes('handed over'));
const announced = vellum([ 'round', design ]).said;
check(
  'an answer whose pin went away: the bar, the handover and `round` name it, and it goes with the next call once the pin is back',
  waits.includes('1 waits for its pin') &&
    waiter
      .said()
      .includes(
        "stuck, dima's answer cannot be handed over: decision-1 (no pin on ",
      ) &&
    waiter.said().includes('decision-2@1') &&
    !waiter.said().includes('decision-1@1') &&
    announced.includes(
      "stuck, dima's answer cannot be handed over: decision-1",
    ),
  waits.slice(-300),
  waiter.said(),
  announced,
);
edit(main, (html) => html.replace('id="was-1"', 'id="ask-1"'));
await rest(600);
await pressButton(WAKE);
await until(waiter.said, (text) => text.includes('decision-1@1'));
check(
  'the pin back: the button hands it over',
  waiter.said().includes('decision-1@1'),
  waiter.said(),
);

// a question that goes away under typed words: in the line, and in a refused press
const [ first ] = readDecisions().decisions;
const asked = (id, question) => ({ ...first, id, question, round: undefined });
editDecisions(({ decisions }) =>
  decisions.push(asked('ask-7', 'how thick?'), asked('ask-8', 'how tall?')),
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
await at('/decision/7');
ab('focus', 'aside textarea');
type('half as thick');
await rest(200);
editDecisions(({ decisions }) => {
  decisions.find(({ id }) => id === 'ask-7').question = 'which colour?';
});
await until(words, (text) => text.includes('the question is gone'));
const offered = button('make it a comment on its screen') !== null;
await pressButton('make it a comment on its screen');
const { comments } = await until(
  view,
  (design) => design.comments.length === 1,
);
check(
  'a note whose question changed goes as a comment on the same element with one press, its question with it',
  offered &&
    comments[ 0 ]?.words[ 0 ].text === 'on «how thick?»:\nhalf as thick' &&
    comments[ 0 ].address.text === 'seven' &&
    !words().includes('the question is gone'),
  offered,
  comments,
);

// pressed while decisions.json is half written: held, not refused; and by then the question is another one
const whole = readFileSync(decisionsPath, 'utf8');
await at('/decision/8');
writeFileSync(decisionsPath, whole.slice(0, 200));
ab('focus', 'aside textarea');
type('very tall');
key('Enter');
await until(words, (text) => text.includes('1 of yours not saved'));
const held = words();
writeFileSync(decisionsPath, whole.replace('how tall?', 'how wide?'));
await until(words, (text) => text.includes('not done:'));
const refused = words();
const useless = [ button('press it again'), button('save the words alone') ];
await pressButton('make it a comment on its screen');
const two = await until(view, (design) => design.comments.length === 2);
check(
  'a press on a half-written decisions.json waits; refused since the question changed, it offers only what can work, and its words land as a comment',
  /decisions\.json: line \d+ is no json/.test(held) &&
    !held.includes('not done') &&
    refused.includes('decisions something else now') &&
    useless.every((one) => one === null) &&
    two.comments[ 1 ]?.words[ 0 ].text === 'on «how tall?»:\nvery tall' &&
    !words().includes('not saved'),
  held.slice(-500),
  refused.slice(-500),
  useless,
  two.comments.map((one) => one.words),
);

// a decision with no pin takes his answer as a comment that stays with it
edit(main, (html) => html.replace('id="ask-8"', 'id="was-8"'));
await at('/decision/8');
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
const { answer: early } = (await view()).decisions.find(
  ({ id }) => id === 'ask-8',
);
key('Enter');
const tied = await until(words, (text) => text.includes('you answered in #3'));
await at('/decision/1');
const row = js(
  () => document.querySelector('[data-decision="ask-8"]').innerText,
).replaceAll(/\s+/g, ' ');
await pressButton(WAKE);
await until(waiter.said, (text) => text.includes('as wide as 2 rows'));
check(
  'an answer to a decision with no pin: the decision and its row say «you answered in #3», and the designer reads it under the decision',
  tied.includes('you answered in #3') &&
    row.includes('you answered in #3') &&
    early === undefined &&
    /decision-8, answered in a comment since its pin was gone — how wide\?\n#3 on [^\n]+\n.*as wide as 2 rows/s.test(
      waiter.said(),
    ) &&
    /decision-8 \(no pin on [^)]+, he answered in #3\)/.test(waiter.said()),
  tied.slice(0, 400),
  row,
  waiter.said().slice(-900),
);

// its round is over and cleared with words half typed under it: his to throw away, to have back, to make a comment
editDecisions(({ decisions }) => decisions.push(asked('ask-9', 'how deep?')));
edit(main, (html) =>
  html.replace('<p id="ask-7">', '<p id="ask-9">nine</p><p id="ask-7">'),
);
await at('/decision/9');
ab('focus', 'aside [data-open] textarea');
type('one more step');
await rest(200);
const replies = join(design, 'replies/round-1.jsonl');
renameSync(replies, join(design, 'round-1.binned'));
editDecisions((file) => {
  file.round = 2;

  for (const decision of file.decisions) decision.round ??= 1;
});
const cleared = await until(words, (text) => text.includes('cleared'));
const kept = () => words().split('one more step').length - 1;
const stood = kept();
// they stand over the list, which lies where the open one is in sight
const toTop = () => {
  js(() => document.querySelector('[data-list]').scrollTo({ top: 0 }));

  return rest(200);
};
await toTop();
await pressButton('throw away');
await until(kept, (many) => many === 0);
const thrown = kept();
await pressButton('undo');
const put = await until(kept, (many) => many === 1);
await toTop();
await pressButton('make it a comment on its screen');
const three = await until(view, (design) =>
  design.comments.some((one) => one.words[ 0 ].text.includes('one more step')),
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
renameSync(join(design, 'round-1.binned'), replies);
editDecisions((file) => {
  file.round = 1;
});

// its screen leaves the canvas, then a screen loses its file
const canvas = join(screens, 'canvas.json');
const third = readDecisions().decisions[ 2 ];
edit(canvas, (text) => {
  const json = JSON.parse(text);
  delete json.boards[ third.screen ];

  return JSON.stringify(json);
});
await at(`/decision/${ third.id.slice(4) }`);
await until(words, (text) => text.includes('its screen is gone'));
const gone = words();
await at('/decision/1');
await rest(500);
const ring = js(() => document.querySelector('[data-ring]')?.dataset.ring);
check(
  'a screen taken off the canvas: its decision says so, the page and the other decisions stand',
  gone.includes('its screen is gone') &&
    gone.includes('the designer took its screen away') &&
    ring === 'ask-1' &&
    !js(() => document.body.innerText).includes('showing the last good'),
  gone.slice(0, 600),
  ring,
);
const other = Object.keys(JSON.parse(readFileSync(canvas, 'utf8')).boards).find(
  (file) => !readDecisions().decisions.some(({ screen }) => screen === file),
);
rmSync(join(screens, other));
await rest(700);
const left = await view();
check(
  'a screen with no file is left out, and the rest reads on',
  left.screens.length > 0 && !left.screens.some(({ file }) => file === other),
  left.error,
);

// a browser with no room: the words stay in their line too, until they land
await at('/decision/1');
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
await at('/decision/1');
await rest(500);
const line = js(() => document.querySelector('aside textarea')?.value);
check(
  'a browser with no room: the words land once, and leave the line then',
  round().filter(({ note }) => note === 'no room for this').length === 1 &&
    line === '',
  line,
);

// typed, with no tick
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
const isTold = () => words().includes('a reload loses these words');
await at('/decision/2');
await typeHere('no tick, and more');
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
waiter.stop();
ab('close');
tally('pins');
