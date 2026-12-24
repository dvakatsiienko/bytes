// two-hands.mjs tick|tabs|lines|others <port> <job> <pid> <session> — what a double press, a second tab, a dead server and a cut line do to his
// words, by real presses. One `✅` or `🐞` line a check, the pid of the server last.
import { spawnSync } from 'node:child_process';
import {
  appendFileSync,
  existsSync,
  readFileSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';

import { app, drive } from './drive.mjs';

const [ part, port, job, first, session ] = process.argv.slice(2);
if (!(port && job && first && session)) {
  console.error(
    'two-hands: tick|tabs|lines|others <port> <job> <pid> <session>',
  );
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
  press,
  pressButton,
  rest,
  serve,
  tally,
  type,
  until,
  view,
  write,
} = drive(port, job, session);

let pid = Number(first);
const isUp = () =>
  fetch(`http://localhost:${ port }/api/health`).then(
    () => true,
    () => false,
  );
const start = async () => {
  pid = serve();
  await until(isUp, Boolean);
};
const stop = async () => {
  process.kill(pid);
  await until(isUp, (is) => !is);
};
const read = (file) => {
  const path = join(job, 'replies', file);

  return existsSync(path) ? readFileSync(path, 'utf8') : '';
};
const round = () =>
  read('round-1.jsonl')
    .split('\n')
    .flatMap((line) => {
      try {
        return [ JSON.parse(line) ];
      } catch {
        return [];
      }
    });
const ticks = (ask) =>
  round().filter(
    (line) => line.kind === 'answer' && line.ask === ask && line.ready,
  ).length;
const sends = () => round().filter(({ kind }) => kind === 'sent').length;
const isTicked = () =>
  js(
    () =>
      document
        .querySelector('[data-open] [data-tick]')
        ?.getAttribute('aria-pressed') === 'true',
  );
const TICK = '[data-open] [data-tick]';
const go = async (path, ready) => {
  ab('open', `${ page }${ path }`);
  ab('wait', ready);
  await rest(900);
};
const lineOf = (number) =>
  js(
    (one) =>
      document.querySelector(`[data-comment="${ one }"] textarea`)?.value ?? null,
    number,
  );
const inLine = (number) =>
  js((one) => {
    document.querySelector(`[data-comment="${ one }"] textarea`).focus();
  }, number);
const left = () =>
  js(
    () =>
      document.querySelector('[aria-label="typed and not saved"]')?.innerText ??
      '',
  );
const tabs = () => {
  const { data, tabs: bare } = JSON.parse(ab('tab', 'list', '--json'));

  return (data?.tabs ?? bare).map(({ tabId }) => tabId);
};
const say = (by, one) =>
  write('comments', { by, writes: [{ id: crypto.randomUUID(), ...one }] });
/** an element of the board, as the command finds it */
const addressOf = async () => {
  const { comments } = await view();
  if (comments[ 0 ]) return comments[ 0 ].address;
  spawnSync(
    'node',
    [
      'cli/vellum.ts',
      'comments',
      job,
      'open',
      '--as',
      'designer',
      'Main',
      'Jessica',
      'the first',
    ],
    { cwd: app },
  );

  return addressOf();
};
const opened = async (text, by = 'designer', asks) => {
  const [{ comment }] = await say(by, {
    address: await addressOf(),
    asks,
    board:   'Main.dc.html',
    kind:    'open',
    text,
  });

  return comment;
};
const unsaved = () =>
  js(() => document.querySelector('[data-unsaved]')?.innerText ?? '');
/** the calls that wait in the browser */
const waiting = () =>
  js(() =>
    Object.keys(localStorage)
      .filter((one) => one.startsWith('unsent-press/'))
      .map((one) => JSON.parse(localStorage.getItem(one)).call),
  );
const count = (text, word) => text.split(word).length - 1;

ab('set', 'viewport', '1440', '900');

const parts = {
  // the last tick: the one place where no other question opens under his hand
  async tick() {
    await write('answer', { id: 'ask-2', isReady: true, note: '', pick: 0 });
    await go('/ask/1', '[data-open] [data-tick]');
    key('1');
    await rest(500);
    ab('dblclick', TICK);
    await until(sends, (many) => many > 0);
    await rest(500);
    check(
      'a double click on the last tick sends the round and takes nothing back',
      sends() === 1 && ticks('ask-1') === 1 && isTicked(),
      round(),
    );
    await rest(700);
    ab('click', TICK);
    const isBack = await until(isTicked, (is) => !is);
    check('a press a second later still takes it back', !isBack, round());
    // another answer, or there is nothing new to send
    key('2');
    await rest(700);
    key('Enter');
    key('Enter');
    await until(sends, (many) => many > 1);
    await rest(500);
    check(
      'Enter pressed twice does the same',
      sends() === 2 && ticks('ask-1') === 2 && isTicked(),
      round(),
    );
    // «resolve» and «reopen» stand in one place
    const settled = await opened('the margin is 24 px now');
    const kinds = () =>
      read('comments.jsonl')
        .split('\n')
        .flatMap((line) =>
          line.includes('"dima"') ? [ JSON.parse(line).kind ] : [],
        )
        .filter((kind) => kind === 'reopen' || kind === 'resolve')
        .join();
    const seen = [];

    for (const words of [ 'resolve', 'reopen' ]) {
      await go(`/comment/${ settled }`, `[data-comment="${ settled }"]`);
      const at = await until(() => button(words), Boolean);
      press(at);
      // the row may have moved from under his hand: the other button is pressed wherever it is
      js(
        (other) =>
          [ ...document.querySelectorAll('[data-comment] button') ]
            .find(({ innerText }) => innerText.startsWith(other))
            ?.click(),
        words === 'resolve' ? 'reopen' : 'resolve',
      );
      await rest(700);
      seen.push(kinds());
    }
    check(
      'a second press right after «resolve», and after «reopen», does not take it back',
      seen.join(' ') === 'resolve resolve,reopen',
      seen,
    );
  },

  // two tabs on one plain comment
  async tabs() {
    const plain = [];

    for (const name of [ 'one', 'two', 'three', 'four' ])
      plain.push(await opened(`a note, ${ name }`));
    const [ byKey, byLink, byClose, killed ] = plain;
    const ways = [
      [ 'j', byKey, () => key('j') ],
      [ 'a link', byLink, () => move('/ask/1') ],
      [ 'closing the tab', byClose, (tab) => ab('tab', 'close', tab) ],
    ];

    for (const [ way, number, leave ] of ways) {
      const words = `half of ${ number }`;
      await go(`/comment/${ number }`, '[data-line]');
      const [ mine ] = tabs();
      ab('tab', 'new', `${ page }/comment/${ number }`);
      ab('wait', '[data-line]');
      await rest(700);
      const other = tabs().find((tab) => tab !== mine);
      ab('tab', mine);
      inLine(number);
      type(words);
      await rest(300);
      ab('tab', other);
      const seen = await until(
        () => lineOf(number),
        (text) => text === words,
      );
      // he only looked into the line there
      inLine(number);
      js(() => document.activeElement.blur());
      leave(other);
      await rest(1000);
      if (tabs().includes(other)) ab('tab', 'close', other);
      ab('tab', mine);
      const isWhole =
        seen === words &&
        lineOf(number) === words &&
        !read('comments.jsonl').includes(words);
      inLine(number);
      type(' and the rest');
      ab('press', 'Enter');
      await until(
        () => count(read('comments.jsonl'), words),
        (many) => many > 0,
      );
      await rest(300);
      check(
        `a second tab that leaves by ${ way } saves none of his half sentence, and Enter saves it whole, once`,
        isWhole &&
          count(read('comments.jsonl'), `${ words } and the rest`) === 1 &&
          count(read('comments.jsonl'), words) === 1,
        seen,
        lineOf(number),
        read('comments.jsonl').split('\n').slice(-3),
      );
    }

    await go(`/comment/${ killed }`, '[data-line]');
    const [ mine ] = tabs();
    ab('tab', 'new', `${ page }/comments`);
    await rest(900);
    const other = tabs().find((tab) => tab !== mine);
    ab('tab', mine);
    inLine(killed);
    type('cut off here');
    await rest(300);
    ab('tab', 'close', mine);
    ab('tab', other);
    await rest(500);
    const beside = left();
    await go('/comments', 'aside');
    check(
      'words of a tab that is gone stand once under «typed and not saved», in the tab beside it and in a fresh page',
      count(beside, 'cut off here') === 1 &&
        count(left(), 'cut off here') === 1 &&
        !read('comments.jsonl').includes('cut off here'),
      beside,
      left(),
    );

    // his own comment, opened for new words with none typed yet
    const own = await opened('my own words', 'dima');
    const isWaiting = () => count(left(), 'my own words') > 0;
    await go(`/comment/${ own }`, `[data-comment="${ own }"]`);
    const [ his ] = tabs();
    await pressButton('reword');
    await rest(300);
    ab('tab', 'new', `${ page }/comment/${ own }`);
    ab('wait', '[data-line]');
    await rest(700);
    const passing = tabs().find((tab) => tab !== his);
    js(() => document.activeElement.blur());
    await rest(300);
    key('j');
    await rest(600);
    ab('tab', his);
    const stays = lineOf(own);
    check(
      'a second tab that passes by leaves his comment in the line he rewords it in',
      stays === 'my own words',
      stays,
    );
    ab('tab', 'close', his);
    ab('tab', passing);
    // an agent reads it, so new words would go under it
    spawnSync('node', [ 'cli/vellum.ts', 'comments', job, '--as', 'designer' ], {
      cwd: app,
    });
    await go('/comments', 'aside');
    const wasLeft = isWaiting();
    js(() =>
      [
        ...document.querySelectorAll(
          '[aria-label="typed and not saved"] li button',
        ),
      ]
        .find(
          (one) =>
            one.innerText.trim() === 'save' &&
            one.closest('li').innerText.includes('my own words'),
        )
        ?.click(),
    );
    await rest(800);
    check(
      'an old comment left open for new words, with none typed, is not said twice',
      wasLeft &&
        !isWaiting() &&
        count(read('comments.jsonl'), 'my own words') === 1,
      wasLeft,
      left(),
      read('comments.jsonl').split('\n').slice(-3),
    );
  },

  async lines() {
    await write('answer', { id: 'ask-2', isReady: true, note: '', pick: 0 });
    await write('answer', { id: 'ask-1', isReady: true, note: '', pick: 0 });
    const spoken = await opened('a note');
    // a line of his answers that a crash cut, in the middle and at the end
    const path = join(job, 'replies/round-1.jsonl');
    const whole = readFileSync(path, 'utf8');
    const lines = whole.trimEnd().split('\n');
    const cut = [ lines[ 0 ], '{"kind":"answ', ...lines.slice(1), '{"kind"' ].join(
      '\n',
    );
    writeFileSync(path, cut);
    await go('/ask/1', '[data-open]');
    const notice = () =>
      js(
        () =>
          [ ...document.querySelectorAll('aside [role=alert]') ].find((one) =>
            one.innerText.includes('cannot be read'),
          )?.innerText ?? '',
      );
    const told = notice();
    const isSame = readFileSync(path, 'utf8') === cut && isTicked();
    writeFileSync(path, whole);
    const after = await until(notice, (text) => text === '');
    check(
      'a cut line of his answers is named by its place, and the notice goes once it is mended',
      told.includes('round-1.jsonl line 2') &&
        told.includes(`round-1.jsonl line ${ lines.length + 2 }`) &&
        isSame &&
        after === '',
      told,
      after,
    );

    // «send all» over a tick that sent it all already: the server is away, so all three wait in the browser
    await rest(700);
    ab('click', TICK);
    await until(isTicked, (is) => !is);
    await rest(700);
    key('2');
    await rest(500);
    const before = sends();
    await stop();
    await rest(500);
    ab('click', TICK);
    await rest(600);
    await pressButton('send all');
    await rest(300);
    move(`/comment/${ spoken }`);
    await rest(700);
    inLine(spoken);
    type('one more thing');
    ab('press', 'Enter');
    await rest(300);
    await start();
    await until(
      () => count(read('comments.jsonl'), 'one more thing'),
      (many) => many > 0,
    );
    await rest(800);
    check(
      '«send all» after the tick that sent the round is done, and what he says next lands',
      sends() === before + 1 &&
        count(read('comments.jsonl'), 'one more thing') === 1 &&
        unsaved() === '',
      sends() - before,
      unsaved(),
    );
  },

  async others() {
    // another agent's question: no send takes his answer, so none is offered and none is made
    const crows = await opened('which blue?', 'crow', { pick: 'the dark one' });
    const counts = [];
    const sum = () =>
      js(() => document.querySelector('aside output').innerText);
    await write('send', { key: crypto.randomUUID() });
    // one picked and not ticked is no reason to refuse the hold
    await write('answer', { id: 'ask-1', note: '', pick: 1 });
    const sent = sends();
    await go(
      `/comment/${ crows }`,
      '[data-open] [data-tick], [data-comment] [data-tick]',
    );
    counts.push(sum());
    const crowTick = js((one) => {
      const { height, width, x, y } = document
        .querySelector(`[data-comment="${ one }"] [data-tick]`)
        .getBoundingClientRect();

      return [ x + width / 2, y + height / 2 ];
    }, crows);
    ab('mouse', 'move', ...crowTick.map(String));
    ab('mouse', 'down');
    await rest(1300);
    ab('mouse', 'up');
    counts.push(sum());
    await until(view, ({ comments }) =>
      comments.some(
        ({ asks, number }) => number === crows && asks?.is === 'ticked',
      ),
    );
    await rest(500);
    counts.push(sum());
    check(
      'his answer to another agent, held too, is nothing to send before, while and after it lands',
      sends() === sent &&
        unsaved() === '' &&
        counts.every((text) => !text.includes('not sent')),
      counts,
      sends() - sent,
    );

    // a refused tick, and another answer that stands behind it
    const asked = await opened('is it round?', 'designer', { pick: 'yes' });
    await go(`/comment/${ asked }`, `[data-comment="${ asked }"] [data-tick]`);
    await rest(500);
    await stop();
    await rest(500);
    key('Enter');
    await rest(600);
    move('/ask/2');
    await rest(900);
    js(() => document.querySelector('[data-open] textarea').focus());
    type('a note behind it');
    await rest(200);
    ab('click', TICK);
    await rest(500);
    // the bar's own, and not the tick of the last open ask
    js(() =>
      [ ...document.querySelectorAll('aside button') ]
        .findLast((one) => one.innerText.startsWith('send '))
        ?.click(),
    );
    await rest(300);
    // the agent spoke meanwhile: its line is in the file before the server is back
    const now = JSON.stringify({
      at:      new Date().toISOString(),
      author:  'designer',
      asks:    { pick: 'no' },
      comment: asked,
      id:      crypto.randomUUID(),
      kind:    'reply',
      text:    'or square?',
    });
    appendFileSync(join(job, 'replies/comments.jsonl'), `${ now }\n`);
    await start();
    const refused = await until(unsaved, (text) => text.includes('not done'));
    await pressButton('throw away the first one and the send');
    await rest(200);
    const gone = waiting();
    await pressButton('undo');
    await rest(200);
    const again = waiting();
    check(
      'a send that went with it comes back with «undo»',
      !gone.includes('send') &&
        again.includes('send') &&
        again.includes('comments'),
      gone,
      again,
    );
    await pressButton('throw away all of them');
    await until(
      () => count(read('round-1.jsonl'), 'a note behind it'),
      (many) => many > 0,
    );
    await rest(500);
    check(
      'a refused tick goes alone, and the answer that stood behind it lands once',
      refused.includes('not done') &&
        count(read('round-1.jsonl'), 'a note behind it') === 1 &&
        unsaved() === '',
      refused,
      unsaved(),
      read('comments.jsonl').split('\n').slice(-3),
    );
  },

  // what he did later stays on top, and words of a tab that is gone stay in sight
  async later() {
    const answerTwo = async (pick, note) => {
      await move('/ask/2');
      await rest(900);
      key(pick);
      await rest(300);
      js(() => document.querySelector('[data-open] textarea').focus());
      type(note);
      await rest(200);
      ab('click', TICK);
      await rest(600);
    };
    const last = () =>
      read('round-1.jsonl')
        .split('\n')
        .findLast((one) => one.includes('"ask-2"')) ?? '';

    for (const [ index, [ way, button ]] of [
      [ 'the first one goes', 'throw away the first one alone' ],
      [ 'all are pressed again', 'press them again' ],
    ].entries()) {
      const asked = await opened(`is it round, ${ way }?`, 'designer', {
        pick: 'yes',
      });
      await go(`/comment/${ asked }`, `[data-comment="${ asked }"] [data-tick]`);
      await rest(500);
      await stop();
      await rest(500);
      key('Enter');
      await rest(600);
      await answerTwo('1', `old ${ index }`);
      const now = JSON.stringify({
        at:      new Date().toISOString(),
        author:  'designer',
        asks:    { pick: 'no' },
        comment: asked,
        id:      crypto.randomUUID(),
        kind:    'reply',
        text:    'or square?',
      });
      appendFileSync(join(job, 'replies/comments.jsonl'), `${ now }\n`);
      await start();
      await until(unsaved, (text) => text.includes('not done'));
      await move('/ask/1');
      await rest(900);
      await answerTwo('2', `new ${ index }`);
      await until(last, (text) => text.includes(`new ${ index }`));
      await pressButton(button);
      await rest(1500);
      check(
        `an older answer never lies over his later one: ${ way }`,
        last().includes(`new ${ index }`) && unsaved().includes(`old ${ index }`),
        last(),
        unsaved(),
      );
      js(() => {
        for (const key of Object.keys(localStorage))
          if (key.startsWith('unsent-press/')) localStorage.removeItem(key);
      });
    }

    const own = await opened('my own words', 'dima');
    await go(`/comment/${ own }`, `[data-comment="${ own }"]`);
    const [ his ] = tabs();
    await pressButton('reword');
    await rest(300);
    type(' and half');
    await rest(300);
    ab('tab', 'new', `${ page }/ask/1`);
    await rest(700);
    const other = tabs().find((tab) => tab !== his);
    ab('tab', his);
    ab('tab', 'close', his);
    ab('tab', other);
    await go(`/comment/${ own }`, `[data-comment="${ own }"] textarea`);
    inLine(own);
    ab('press', 'Escape');
    await rest(500);
    const kept = lineOf(own);
    key('j');
    await rest(700);
    const listed = left();
    await go(`/comment/${ own }`, `[data-comment="${ own }"] textarea`);
    inLine(own);
    ab('press', 'Enter');
    await rest(900);
    check(
      'new words of a tab that is gone stay in sight, and Enter saves them once',
      kept === 'my own words and half' &&
        listed.includes('my own words and half') &&
        count(read('comments.jsonl'), 'my own words and half') === 1 &&
        !left().includes('and half'),
      kept,
      listed,
      left(),
    );
  },
};
await parts[ part ]();

ab('close');
console.log(`pid=${ pid }`);
tally(`two hands, ${ part }`);
