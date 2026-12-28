// told.mjs heard|away|hands|back|tabs <port> <job> <pid> <session> — what the page says of a tick and a send against what the server says, while a
// press is on its way, refused, or landed and not read back, by real presses. One `✅` or `🐞` line a check, the pid of the server last.
import { spawnSync } from 'node:child_process';
import {
  appendFileSync,
  existsSync,
  readFileSync,
  writeFileSync,
} from 'node:fs';
import { basename, join } from 'node:path';

import { app, drive } from './drive.mjs';

const [ part, port, job, first, session ] = process.argv.slice(2);
if (!(port && job && first && session)) {
  console.error(
    'told: heard|away|hands|back|tabs <port> <job> <pid> <session>',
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
  panel,
  paste,
  rest,
  serve,
  tally,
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
const lines = (file) => {
  const path = join(job, 'replies', file);

  return existsSync(path)
    ? readFileSync(path, 'utf8')
        .split('\n')
        .flatMap((line) => (line === '' ? [] : [ JSON.parse(line) ]))
    : [];
};
const sends = () =>
  lines('round-1.jsonl').filter(({ kind }) => kind === 'sent').length;
const go = async (path, ready) => {
  ab('open', `${ page }${ path }`);
  ab('wait', ready);
  await rest(900);
};
const say = (by, one) =>
  write('comments', { by, writes: [{ id: crypto.randomUUID(), ...one }] });
const as = (name) =>
  spawnSync('node', [ 'cli/vellum.ts', 'comments', job, '--as', name ], {
    cwd: app,
  });
const asked = async (text, by = 'designer') => {
  const { comments } = await view();
  if (!comments[ 0 ]) {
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

    return asked(text, by);
  }
  const [{ comment }] = await say(by, {
    address: comments[ 0 ].address,
    asks:    {},
    board:   'Main.dc.html',
    kind:    'open',
    text,
  });

  return comment;
};
const commentOf = async (number) =>
  (await view()).comments.find((one) => one.number === number);
/** the open comment as he sees it */
const row = (number) =>
  js((one) => {
    const found = document.querySelector(`[data-comment="${ one }"]`);
    const tick = found?.querySelector('[data-tick]');

    return {
      isTicked: tick?.ariaPressed === 'true',
      line:     found?.querySelector('textarea')?.value ?? null,
      standing: found?.querySelector('[data-standing]')?.textContent ?? '',
      tick:     tick?.textContent ?? '',
    };
  }, number);
const unsaved = () =>
  js(() => document.querySelector('[data-unsaved]')?.innerText ?? '');
/** the bar's button, off or on */
const sender = () =>
  js(() => {
    const found = [ ...document.querySelectorAll('aside button') ].at(-1);

    return { isOff: found.disabled, says: found.innerText.trim() };
  });
const spotOf = (selector) =>
  js((what) => {
    const { height, width, x, y } = document
      .querySelector(what)
      .getBoundingClientRect();

    return [ x + width / 2, y + height / 2 ];
  }, selector);
const tabs = () => {
  const { data, tabs: bare } = JSON.parse(ab('tab', 'list', '--json'));

  return (data?.tabs ?? bare).map(({ tabId }) => tabId);
};

const parts = {
  async heard() {
    const looked = await asked('Bigger?');
    await go(`/comment/${ looked }`, `[data-comment="${ looked }"] textarea`);
    key('Enter');
    await until(
      () => commentOf(looked),
      ({ asks }) => asks.is === 'ticked',
    );
    as('clio');
    // the next one opened by itself
    await go(`/comment/${ looked }`, `[data-comment="${ looked }"] textarea`);
    const ready = sender();
    key('Enter');
    const back = await until(
      () => commentOf(looked),
      ({ asks }) => asks.is === 'open',
    );
    await rest(300);
    const { unsentComments } = await view();
    check(
      'a tick another agent looked at, taken off before any send, leaves nothing to send',
      !ready.isOff &&
        back.words.length === 1 &&
        unsentComments === 0 &&
        sender().isOff,
      ready,
      back.words,
      unsentComments,
      sender(),
    );

    // the server took his tick, and dies before the page reads it back
    const lost = await asked('Rounder?');
    await go(`/comment/${ lost }`, `[data-comment="${ lost }"] textarea`);
    ab('network', 'route', `**/api/jobs/${ basename(job) }`, '--abort');
    key('Enter');
    await until(
      () => lines('comments.jsonl'),
      (all) => all.some(({ comment, mark }) => comment === lost && mark),
    );
    await stop();
    move(`/comment/${ lost }`);
    await rest(900);
    const stays = row(lost);
    check(
      'a tick on a comment that landed stays a tick when the server dies right after it',
      stays.isTicked && stays.standing.startsWith('ticked'),
      stays,
    );
    ab('network', 'unroute');
    await start();
  },

  async away() {
    await write('answer', { id: 'ask-1', isReady: true, note: '', pick: 0 });
    await write('send', {});
    await go('/ask/1', '[data-open] [data-tick]');
    const before = sender();
    await stop();
    const tap = () => {
      const spot = spotOf('[data-open] [data-tick]');
      ab('mouse', 'move', ...spot.map(String));
      ab('mouse', 'down');
      ab('mouse', 'up');
    };
    tap();
    await rest(600);
    const between = sender();
    move('/ask/1');
    tap();
    await rest(600);
    const after = sender();
    await start();
    await until(unsaved, (text) => text === '');
    await rest(500);
    const [ ask ] = (await view()).asks;
    check(
      'a tick taken off and put back with the server away is nothing to send, and no red line comes once it is back',
      before.isOff &&
        !between.isOff &&
        after.isOff &&
        unsaved() === '' &&
        ask.stand === 'sent' &&
        sends() === 1,
      before,
      between,
      after,
      unsaved(),
      ask.stand,
    );

    // the last tick sends the round: it waits, and he takes it off
    await go('/ask/2', '[data-open] [data-tick]');
    await stop();
    key('1');
    await rest(300);
    key('Enter');
    await rest(600);
    const waits = { bar: panel().slice(-260), ...sender() };
    move('/ask/2');
    await rest(700);
    // in sight or not under the list of what waits
    ab('click', '[data-open] [data-tick]');
    await rest(600);
    const news = sender();
    await start();
    await until(unsaved, (text) => text === '');
    await rest(500);
    const off = (await view()).asks.find(({ id }) => id === 'ask-2');
    check(
      'a last tick that waits and is taken off is news to send, and till then the bar claims nothing as sent',
      waits.isOff &&
        waits.bar.includes('waits to be saved') &&
        !news.isOff &&
        news.says.includes('taken back') &&
        off.stand === 'taken back' &&
        !sender().isOff,
      waits,
      news,
      off.stand,
      sender(),
    );
    await write('send', {});

    // a resolve behind a tick the server refuses
    const more = await asked('Wider?');
    await go(`/comment/${ more }`, `[data-comment="${ more }"] textarea`);
    await stop();
    key('Enter');
    await rest(600);
    move(`/comment/${ more }`);
    await rest(500);
    key('r');
    await rest(300);
    appendFileSync(
      join(job, 'replies/comments.jsonl'),
      `${ JSON.stringify({ asks: {}, at: new Date().toISOString(), author: 'designer', comment: more, id: 'meanwhile', kind: 'reply', text: 'Or narrower?' }) }\n`,
    );
    await start();
    await until(unsaved, (text) => text.includes('not done'));
    move(`/comment/${ more }`);
    await rest(700);
    const refused = unsaved();
    key('Enter');
    const answered = await until(
      () => commentOf(more),
      ({ asks }) => asks.is === 'ticked',
    );
    check(
      'a resolve that waits behind a refused tick leaves the comment his to tick',
      refused.includes('not done') &&
        answered.asks.is === 'ticked' &&
        answered.state === 'open',
      refused,
      answered,
    );
  },

  async hands() {
    // the kit's own pid is a wrapper's, and this one has to stand still for a moment
    await stop();
    await start();
    // dictated words come after his tick
    const ticked = await asked('Thinner?');
    await asked('And the next one?');
    await go(`/comment/${ ticked }`, `[data-comment="${ ticked }"] textarea`);
    key('Enter');
    await until(
      () => commentOf(ticked),
      ({ asks }) => asks.is === 'ticked',
    );
    await rest(600);
    js(() => document.activeElement?.blur());
    paste('but only at night');
    await rest(900);
    const late = row(ticked);
    check(
      'words pasted just after a tick on a comment stand in its line, not ticked yet',
      late.line === 'but only at night' &&
        late.standing === 'words, not ticked' &&
        js(() => location.pathname).endsWith(`/comment/${ ticked }`) &&
        !JSON.stringify(lines('comments.jsonl')).includes('at night'),
      late,
    );

    // words of his that are left would keep «sent» off the button
    js(() => localStorage.removeItem('unsaved-comments'));

    // a send the server does not answer yet: the first of the round, then one behind an older send
    for (const [ pick, before ] of [
      [ 1, 0 ],
      [ 0, 1 ],
    ]) {
      await write('answer', {
        id:          'ask-1',
        isReady:     true,
        isRoundKept: true,
        note:        '',
        pick,
      });
      await go('/ask/1', '[data-open] [data-tick]');
      const ready = sender();
      const isRight = sends() === before;
      process.kill(pid, 'SIGSTOP');
      js(() => [ ...document.querySelectorAll('aside button') ].at(-1).click());
      await rest(1200);
      const hangs = { bar: panel().slice(-260), ...sender() };
      process.kill(pid, 'SIGCONT');
      await until(sends, (count) => count === before + 1);
      await rest(700);
      const done = { bar: panel().slice(-260), ...sender() };
      check(
        `a send on its way reads «sending» while the server hangs, and «sent» once it is, ${ before } sent before`,
        isRight &&
          !ready.isOff &&
          hangs.isOff &&
          hangs.says === 'sending' &&
          !/ ready|the designer gets it|is saved$/u.test(hangs.bar) &&
          done.says === 'sent',
        ready,
        hangs,
        done,
      );
    }

    // another pick under a held tick: the hold was about the one before
    await go('/ask/2', '[data-open] [data-tick]');
    key('2');
    await rest(300);
    const tick = spotOf('[data-open] [data-tick]');
    ab('mouse', 'move', ...tick.map(String));
    ab('mouse', 'down');
    await rest(300);
    key('1');
    await rest(1300);
    ab('mouse', 'up');
    await rest(500);
    const picked = (await view()).asks.find(({ id }) => id === 'ask-2').answer;
    check(
      'another pick while the tick is held ends the hold: nothing is sent, and that pick stands',
      sends() === 2 && picked?.pick === 0,
      sends(),
      picked,
    );

    // a hold begun while the pick before it is on its way
    await go('/ask/2', '[data-open] [data-tick]');
    process.kill(pid, 'SIGSTOP');
    key('2');
    await rest(150);
    const spot = spotOf('[data-open] [data-tick]');
    ab('mouse', 'move', ...spot.map(String));
    ab('mouse', 'down');
    await rest(250);
    process.kill(pid, 'SIGCONT');
    // he holds until it is sent; a hold that stopped by itself never is
    const many = await until(sends, (count) => count === 3);
    ab('mouse', 'up');
    check('a hold goes through while an earlier press lands', many === 3, many);

    // an answer whose pin is gone, seen from the comments
    const { asks } = await view();
    await write('answer', {
      id:          'ask-1',
      isReady:     true,
      isRoundKept: true,
      note:        '',
      pick:        1,
    });
    const { board } = asks.find(({ id }) => id === 'ask-1');
    const file = join(
      job,
      JSON.parse(readFileSync(join(job, 'asks.json'), 'utf8')).boards,
      board,
    );
    const whole = readFileSync(file, 'utf8');
    writeFileSync(file, whole.replaceAll('id="ask-1"', ''));
    await until(view, ({ stuck }) => stuck.includes('ask-1'));
    // what he said on comments goes first, so nothing is left to press
    await write('send', {});
    js(() => localStorage.removeItem('unsaved-comments'));
    await go('/comments', 'aside');
    const bar = panel();
    const { says } = sender();
    writeFileSync(file, whole);
    check(
      'under the comments the bar says what waits for its pin, and never «sent»',
      says === 'waits for its pin' && bar.includes('1 waits for its pin'),
      says,
      bar.slice(-300),
    );
  },

  async back() {
    const cli = (...args) =>
      spawnSync('node', [ 'cli/vellum.ts', ...args ], {
        cwd:      app,
        encoding: 'utf8',
        timeout:  6000,
      }).stdout;
    const ask = async () =>
      (await view()).asks.find(({ id }) => id === 'ask-1');
    await write('answer', { id: 'ask-1', isReady: true, note: '', pick: 0 });
    await write('send', {});
    cli('wait', job);
    const [ his ] = tabs();
    ab('tab', 'new', `${ page }/ask/1`);
    const other = tabs().find((tab) => tab !== his);
    const both = async () => {
      const said = [];

      for (const tab of [ other, his ]) {
        ab('tab', tab);
        ab('wait', '[data-open] [data-tick]');
        await rest(900);
        said.push({ panel: panel(), ...sender() });
      }

      return said;
    };

    for (const stand of [ 'read', 'applied' ]) {
      if (stand === 'applied') cli('mark', job, 'ask-1@1', 'applied', 'v2');
      await until(ask, (one) => one.stand === stand);
      ab('tab', his);
      await go('/ask/1', '[data-open] [data-tick]');
      const before = await both();
      key('2');
      await until(ask, (one) => one.stand === 'taken back');
      const poked = await both();
      key('1');
      await until(ask, (one) => one.stand === stand);
      const after = await both();
      await go('/ask/1', '[data-open] [data-tick]');
      const reloaded = await both();
      const same = (one) => JSON.stringify(one) === JSON.stringify(before);
      const printed = cli('wait', job);
      check(
        `another option on an answer that is ${ stand }, then the old one: it stands as before in both tabs and after a reload, nothing to send, and no \`wait\` hears of it`,
        poked.every(
          ({ isOff, panel: text }) =>
            text.includes('changed, not ticked') || !isOff,
        ) &&
          !same(poked) &&
          before.every(({ isOff }) => isOff) &&
          same(after) &&
          same(reloaded) &&
          !printed.includes('taken back') &&
          sends() === 1,
        before,
        poked,
        after,
        reloaded,
        printed,
      );
    }

    // words typed and rubbed out are nothing new, words that stay are kept
    const before = await both();
    const line = '[data-open] textarea';
    key('2');
    await until(ask, (one) => one.stand === 'taken back');
    ab('focus', line);
    ab('keyboard', 'type', 'x');
    ab('press', 'Backspace');
    js(() => document.activeElement?.blur());
    key('1');
    await until(ask, (one) => one.stand === 'applied');
    const rubbed = await both();
    ab('focus', line);
    ab('keyboard', 'type', 'but thinner');
    js(() => document.activeElement?.blur());
    await rest(500);
    key('2');
    await until(ask, (one) => one.stand === 'taken back');
    key('1');
    await rest(900);
    const kept = js((one) => document.querySelector(one)?.value, line);
    const words = panel();
    check(
      'a word typed and rubbed out leaves it settled; words that stay are kept and wait for the tick',
      JSON.stringify(rubbed) === JSON.stringify(before) &&
        kept === 'but thinner' &&
        words.includes('not ticked') &&
        sends() === 1,
      before,
      rubbed,
      kept,
      words,
    );
  },

  async tabs() {
    const own = await asked('Darker?');
    await go(`/comment/${ own }`, `[data-comment="${ own }"] textarea`);
    const [ his ] = tabs();
    ab('tab', 'new', `${ page }/ask/1`);
    ab('wait', '[data-open] [data-tick]');
    await rest(700);
    const other = tabs().find((tab) => tab !== his);
    await stop();
    key('1');
    await until(unsaved, (text) => text !== '');
    ab('tab', his);
    const both = await until(unsaved, (text) => text !== '');
    await start();
    await until(unsaved, (text) => text === '');
    const seen = [];

    for (const tab of [ his, other ]) {
      ab('tab', tab);
      await until(unsaved, (text) => text === '');
      await rest(300);
      // watched from the press on, so a red line that is gone again counts too
      js(() => {
        window.red = [];
        new MutationObserver(() => {
          const now = document.querySelector('[data-unsaved]')?.innerText;
          if (now) window.red.push(now);
        }).observe(document.body, { childList: true, subtree: true });
      });
      key(tab === his ? 'Enter' : '2');
      await rest(900);
      seen.push(js(() => window.red));
    }

    check(
      'once another tab sent what waited, his next press is no red line in either',
      both !== '' && seen.every((red) => red.length === 0),
      both,
      seen,
    );
  },
};
await parts[ part ]();
ab('close');
console.log(`pid=${ pid }`);
tally(`told, ${ part }`);
