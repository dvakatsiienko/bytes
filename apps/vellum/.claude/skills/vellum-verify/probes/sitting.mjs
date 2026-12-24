// sitting.mjs sitting|build <port> <job> <pid> <session> [old app] [job to copy] — «your words must never get lost»: one long sitting, every word he types
// looked for at its end. sitting: two tabs, a second server on the same jobs, two restarts, a late picture, an agent that asks
// twice. build: what the build of the old app left in the browser, opened by this one. With a job to copy it sits over that, in place of the test job.
import { spawn, spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import {
  appendFileSync,
  cpSync,
  existsSync,
  readFileSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { basename, dirname, join } from 'node:path';

import { app, drive, PNG } from './drive.mjs';

const [ part, port, job, first, session, old, from ] = process.argv.slice(2);
if (
  !([ 'build', 'sitting' ].includes(part) && port && job && first && session) ||
  (part === 'build' && !old)
) {
  console.error(
    'sitting: sitting|build <port> <job> <pid> <session> [old app] [job to copy]',
  );
  process.exit(2);
}
const {
  ab,
  check,
  js,
  key,
  move,
  page,
  paste,
  press,
  pressButton,
  rest,
  tally,
  type,
  until,
  view,
} = drive(port, job, session);

/** a server of a checkout; the second one takes another port over the same jobs */
const second = String(Number(port) + 3);
const running = new Map();
const isUp = (at) =>
  fetch(`http://localhost:${ at }/api/health`).then(
    () => true,
    () => false,
  );
const start = async (at = port, from = app) => {
  const child = spawn('node', [ 'server/main.ts' ], {
    cwd:   from,
    env:   { ...process.env, PORT: at, VELLUM_JOBS: dirname(job) },
    stdio: 'ignore',
  });
  running.set(at, child);
  await until(() => isUp(at), Boolean);
};
const stop = async (at = port, how = 'SIGTERM') => {
  running.get(at).kill(how);
  await until(
    () => isUp(at),
    (is) => !is,
  );
};
process.on('exit', () => {
  for (const child of running.values()) child.kill();
});
const vellum = (...args) =>
  spawnSync('node', [ 'cli/vellum.ts', ...args ], {
    cwd:      app,
    encoding: 'utf8',
    env:      { ...process.env, VELLUM_JOBS: dirname(job) },
  });

process.kill(Number(first));
await until(
  () => isUp(port),
  (is) => !is,
);
if (from) cpSync(from, job, { force: true, recursive: true });

// a round of three questions, each with a pin of its own on the board most of the job is about
const ASKS = [ 'ask-901', 'ask-902', 'ask-903' ];
const asksFile = join(job, 'asks.json');
const given = JSON.parse(readFileSync(asksFile, 'utf8'));
const { board } = given.asks.at(-1).round ? given.asks.at(-1) : given.asks[ 0 ];
const boardFile = join(job, given.boards, board);
let pins = 0;
writeFileSync(
  boardFile,
  readFileSync(boardFile, 'utf8').replaceAll(
    /<(?:div|h1|h2|p|section|span)(?=[ >])(?![^>]*\sid=)/gu,
    (tag) => {
      const pin = ASKS[ pins ];
      if (pin === undefined) return tag;
      pins += 1;

      return `${ tag } id="${ pin }"`;
    },
  ),
);
writeFileSync(
  asksFile,
  JSON.stringify(
    {
      ...given,
      asks: [
        ...given.asks.filter(({ round }) => round !== undefined),
        ...ASKS.map((id) => ({
          board,
          id,
          kind:      'pick',
          options:   [ 'yes', 'no' ],
          question:  `Is ${ id } right?`,
          recommend: 0,
          why:       'a sitting asks',
        })),
      ],
      round: given.round + 1,
    },
    null,
    2,
  ),
);
await start(port, part === 'build' ? old : app);
const announced = vellum('round', job);
if (announced.status !== 0) console.log(`🐞 no round — ${ announced.stderr }`);
ab('set', 'viewport', '1440', '900');

const say = async (author, writes, at = port) =>
  (
    await fetch(`http://localhost:${ at }/api/jobs/${ basename(job) }/comments`, {
      body:    JSON.stringify({ by: author, writes }),
      headers: { 'content-type': 'application/json' },
      method:  'POST',
    })
  ).json();
let address;
/** an agent's comment: with `asks` one that he ticks */
const opened = async (text, asks) => {
  const at = running.has(second) ? second : port;
  const one = address
    ? { address, asks, kind: 'open' }
    : { kind: 'open at pin', pin: ASKS[ 0 ] };
  const [{ comment }] = await say(
    'designer',
    [{ ...one, board, id: randomUUID(), text }],
    at,
  );
  address ??= (await view()).comments.find(
    ({ number }) => number === comment,
  ).address;

  return comment;
};
const asksAnew = (comment, text) =>
  say(
    'designer',
    [{ asks: {}, comment, id: randomUUID(), kind: 'reply', text }],
    running.has(second) ? second : port,
  );
const go = async (path, ready = '[data-line]') => {
  ab('open', `${ page }${ path }`);
  ab('wait', ready);
  await rest(600);
};
const inPage = async (path) => {
  move(path);
  await rest(600);
};
const atComment = (number) =>
  js((one) => {
    document.querySelector(`[data-comment="${ one }"] textarea`).focus();
  }, number);
const atNote = () =>
  js(() => document.querySelector('[data-open] textarea').focus());
const enter = () => ab('press', 'Enter');
const tabs = () => {
  const { data, tabs: bare } = JSON.parse(ab('tab', 'list', '--json'));

  return (data?.tabs ?? bare).map(({ tabId }) => tabId);
};
const unsaved = () =>
  js(() => document.querySelector('[data-unsaved]')?.innerText ?? '');
const waits = () =>
  js(
    () =>
      Object.keys(localStorage).filter((one) => one.startsWith('unsent-press/'))
        .length,
  );
const asides = (number) =>
  js(
    (one) =>
      [
        ...document.querySelectorAll(`[data-comment="${ one }"] [data-aside]`),
      ].map(({ innerText }) => innerText),
    number,
  );

/** every word he typed: what it is, the question or comment it is for, and whether it should be in the log or in sight; a line of a plain comment is saved once he looked in and left, so either is right */
const typed = [];
const his = (place, end, words = `said ${ typed.length + 1 } for ${ place }`) => {
  typed.push({ end, place, words });

  return words;
};
const saidAt = async (words) => {
  const { asks, comments } = await view();

  return [
    ...asks.map(({ answer, id }) => [
      id,
      (answer?.notes ?? []).map(({ text }) => text),
    ]),
    ...comments.map((one) => [ one.number, one.words.map(({ text }) => text) ]),
  ].flatMap(([ place, texts ]) =>
    texts.filter((text) => text?.includes(words)).map(() => place),
  );
};
/** what the browser still holds of them: a line, or a press */
const heldBy = (words) =>
  js(
    (text) =>
      Object.keys(localStorage).flatMap((name) => {
        const held = localStorage.getItem(name);
        if (!held.includes(text)) return [];
        if (name.startsWith('unsent-press/')) return [ 'press' ];

        return Object.entries(JSON.parse(held)).flatMap(([ line, draft ]) =>
          JSON.stringify(draft).includes(text) ? [ line ] : [],
        );
      }),
    words,
  );
const shown = () =>
  js(() => ({
    left: [ 'typed and not saved', 'notes without a question' ]
      .map(
        (name) =>
          document.querySelector(`[aria-label="${ name }"]`)?.innerText ?? '',
      )
      .join('\n'),
    lines: [
      ...document.querySelectorAll(
        '[data-comment] textarea, [data-open] textarea',
      ),
    ].map(({ value }) => value),
    presses: document.querySelector('[data-unsaved]')?.innerText ?? '',
    aside:   [ ...document.querySelectorAll('[data-aside]') ].map(
      ({ innerText }) => innerText,
    ),
  }));
const pathOf = (place) =>
  typeof place === 'number'
    ? `/comment/${ place }`
    : place.startsWith('ask-')
      ? `/ask/${ place.slice('ask-'.length) }`
      : '/comments';

/** each word once, where he said it, in the log or in sight as not sent */
const audit = async (when) => {
  const views = new Map();
  await go('/comments', 'aside');

  for (const { place } of typed) {
    const path = pathOf(place);
    if (views.has(path)) continue;
    await inPage(path);
    views.set(path, shown());
  }
  const lost = [];

  for (const { end, place, words } of typed) {
    const inLog = await saidAt(words);
    const held = heldBy(words);
    const seen = [ ...views ].flatMap(
      ([ path, { aside, left, lines, presses }]) => [
        ...(left.includes(words) ? [ 'the list' ] : []),
        ...(presses.includes(words) ? [ 'the presses' ] : []),
        ...[ ...aside, ...lines ]
          .filter((text) => text.includes(words))
          .map(() => path),
      ],
    );
    const isRight =
      end === 'said' || (end === 'either' && inLog.length > 0)
        ? inLog.length === 1 && inLog[ 0 ] === place && held.length === 0
        : inLog.length === 0 &&
          held.length === 1 &&
          seen.length > 0 &&
          seen.every(
            (one) =>
              one === 'the list' ||
              one === 'the presses' ||
              one === pathOf(place),
          );
    if (!isRight) lost.push({ end, held, inLog, place, seen, words });
  }
  check(
    `${ typed.length } times he typed, ${ when }: each is in the log or in sight as not sent, once and in its own place`,
    lost.length === 0,
    lost,
  );
};

const parts = {
  async sitting() {
    await start(second);
    const plain = await opened('the margin is 24 px now');
    const asking = await opened('Shall it be bigger?', {});
    const away = await opened('the colour is darker');
    const pictured = await opened('which one do you mean');
    const raced = await opened('Shall it be rounder?', {});

    // a double click on a tick with words, and dictated words that come after the next tick
    await go('/ask/901', '[data-open] textarea');
    key('1');
    atNote();
    type(his('ask-901', 'said'));
    await rest(200);
    ab('dblclick', '[data-open] [data-tick]');
    await rest(1500);
    await inPage('/ask/902');
    key('1');
    await rest(300);
    key('Enter');
    await rest(700);
    js(() => document.activeElement?.blur());
    paste(his('ask-902', 'in sight'));
    await rest(900);
    await inPage('/ask/903');
    atNote();
    type(his('ask-903', 'in sight'));
    await rest(300);

    // two tabs on one comment, the other one leaves first
    await go(`/comment/${ plain }`);
    const half = his(plain, 'said');
    atComment(plain);
    type(half);
    await rest(300);
    const [ mine ] = tabs();
    ab('tab', 'new', `${ page }/comment/${ plain }`);
    ab('wait', '[data-line]');
    await rest(900);
    const other = tabs().find((tab) => tab !== mine);
    atComment(plain);
    js(() => document.activeElement.blur());
    key('j');
    await rest(700);
    ab('tab', mine);
    atComment(plain);
    type(' and the rest');
    enter();
    await rest(700);

    // the agent asks something new there twice, each time under half typed words
    await go(`/comment/${ asking }`);
    atComment(asking);
    type(his(asking, 'in sight'));
    await rest(300);
    await asksAnew(asking, 'Or smaller?');
    await until(
      () => asides(asking),
      ({ length }) => length === 1,
    );
    atComment(asking);
    const wanted = his(asking, 'said');
    type(wanted);
    await rest(300);
    await asksAnew(asking, 'Or gone?');
    const both = await until(
      () => asides(asking),
      ({ length }) => length === 2,
    );
    js((words) => {
      [ ...document.querySelectorAll('[data-aside]') ]
        .find(({ innerText }) => innerText.includes(words))
        .querySelector('button')
        .click();
    }, wanted);
    await rest(500);
    atComment(asking);
    enter();
    await rest(900);
    check(
      'words half typed for two questions stand aside, both, and the one brought back is what his tick says',
      both.length === 2 &&
        (await view()).comments.find(({ number }) => number === asking).asks
          .is === 'ticked',
      both,
    );

    // the first restart: a word and a send wait for it, while the agent goes on by the other server
    await inPage(`/comment/${ away }`);
    await stop(port, 'SIGKILL');
    atComment(away);
    type(his(away, 'said'));
    enter();
    await rest(400);
    await pressButton('send …');
    const waited = waits();
    await start();
    await until(waits, (count) => count === 0);

    // a picture that comes late, Enter and a send right behind it
    await go(`/comment/${ pictured }`);
    atComment(pictured);
    type(his(pictured, 'said'));
    js((bytes) => {
      const small = Uint8Array.from(atob(bytes), (one) => one.charCodeAt());
      const large = new Uint8Array(15 * 1024 * 1024);
      large.set(small);
      const data = new DataTransfer();
      data.items.add(new File([ large ], 'late.png', { type: 'image/png' }));
      const line = document.activeElement;
      line.dispatchEvent(
        new ClipboardEvent('paste', {
          bubbles:       true,
          cancelable:    true,
          clipboardData: data,
        }),
      );
      line.dispatchEvent(
        new KeyboardEvent('keydown', { bubbles: true, key: 'Enter' }),
      );
      setTimeout(() => {
        [ ...document.querySelectorAll('aside button') ]
          .find((one) => one.innerText.trim().startsWith('send '))
          ?.click();
      }, 60);
    }, PNG.toString('base64'));
    const late = await until(
      async () =>
        (await view()).comments
          .find(({ number }) => number === pictured)
          .words.at(-1),
      ({ pictures }) => pictures?.length > 0,
    );
    await until(waits, (count) => count === 0);
    const picture = join(job, 'replies/pictures', late.pictures?.[ 0 ] ?? '-');
    check(
      'a word and a send wait out a dead server, and a large picture lands whole with its words',
      waited > 0 &&
        existsSync(picture) &&
        statSync(picture).size === 15 * 1024 * 1024,
      waited,
      late,
    );

    // the second restart: his tick waits, and the agent changes the question before it lands
    await go(`/comment/${ raced }`);
    await stop();
    atComment(raced);
    type(his(raced, 'in sight'));
    enter();
    await rest(500);
    await asksAnew(raced, 'Or square?');
    await start();
    const refused = await until(unsaved, (text) => text.includes('not done'));
    // he goes on beside it, in the same moment as the agent writes by the other server
    await inPage(`/comment/${ away }`);
    atComment(away);
    type(his(away, 'said'));
    await Promise.all([
      asksAnew(plain, 'And at night?'),
      Promise.resolve().then(enter),
    ]);
    await rest(900);
    check(
      'a tick on a question that changed meanwhile is refused in words, and what he says elsewhere lands',
      refused.includes('not done'),
      refused,
    );

    // a comment of his own, half typed when the page goes
    await go(`/board/${ board.replace('.dc.html', '') }`, '[data-board]');
    key('c');
    await rest(1200);
    press(
      js(
        (name) => {
          const box = document
            .querySelector(`[data-board="${ name }"] iframe`)
            .getBoundingClientRect();
          const wide = document
            .querySelector('aside')
            .getBoundingClientRect().x;

          return [
            (Math.max(box.x, 0) + Math.min(box.right, wide)) / 2,
            (Math.max(box.y, 60) + Math.min(box.bottom, 860)) / 2,
          ];
        },
        board.replace('.dc.html', ''),
      ),
    );
    await until(
      () => js(() => document.querySelector('[data-line*="/open/"]') !== null),
      Boolean,
    );
    js(() => document.querySelector('[data-line*="/open/"]').focus());
    type(his('a new one', 'in sight'));
    await rest(500);
    await go('/comments', 'aside');
    ab('tab', 'close', other);

    await audit('at the end of the sitting');
    await stop();
    await start();
    await audit('after one more restart');
  },

  async build() {
    const plain = await opened('the margin is 24 px now');
    const asking = await opened('Shall it be bigger?', {});
    const away = await opened('the colour is darker');
    const refused = await opened('Shall it be rounder?', {});

    // words under a question that the designer words anew
    await go('/ask/901', '[data-open] textarea');
    atNote();
    type(his('ask-901', 'in sight'));
    await inPage('/ask/903');
    atNote();
    type(his('ask-903', 'in sight'));
    await rest(300);
    writeFileSync(
      asksFile,
      readFileSync(asksFile, 'utf8').replace(
        'Is ask-903 right?',
        'Is ask-903 too wide?',
      ),
    );
    await until(
      () => shown().left,
      (left) => left.includes('for ask-903'),
    );

    // half typed, under one that asks and under one that does not
    for (const number of [ asking, plain ]) {
      await go(`/comment/${ number }`);
      atComment(number);
      type(his(number, number === plain ? 'either' : 'in sight'));
      await rest(400);
    }

    // a tick that is refused, and a word that waits
    await go(`/comment/${ refused }`);
    await stop();
    atComment(refused);
    type(his(refused, 'in sight'));
    enter();
    await rest(500);
    appendFileSync(
      join(job, 'replies/comments.jsonl'),
      `${ JSON.stringify({ asks: {}, at: new Date().toISOString(), author: 'designer', comment: refused, id: 'meanwhile', kind: 'reply', text: 'Or square?' }) }\n`,
    );
    await start(port, old);
    await until(unsaved, (text) => text.includes('not done'));
    await inPage(`/comment/${ away }`);
    await stop();
    atComment(away);
    type(his(away, 'said'));
    enter();
    await rest(500);
    const left = [ waits(), shown().presses ];
    check(
      'the build before leaves a refused tick, a waiting word, three half typed lines and one set aside',
      left[ 0 ] === 2 &&
        left[ 1 ].includes('not done') &&
        typed.every(({ words }) => heldBy(words).length === 1),
      left,
      typed.map(({ words }) => [ words, heldBy(words) ]),
    );

    await start();
    ab('reload');
    await until(waits, (count) => count === 1);
    await audit('opened by the new build');
    await asksAnew(asking, 'Or smaller?');
    await rest(500);
    await audit('once the agent asked anew');
  },
};
await parts[ part ]();
ab('close');
tally(part);
