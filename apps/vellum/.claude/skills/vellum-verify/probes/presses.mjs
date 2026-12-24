// presses.mjs gone|hung <port> <job> <pid> <session> — what he presses while nobody hears it, one `✅` or `🐞` line a check.
// gone: the server is dead, the page is closed, two tabs, a kill in the middle, a full browser. hung: a frozen server, a
// frozen tab, a world that changed meanwhile. Both stop <pid> and start servers of their own, and print the last pid.
import { randomUUID } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { drive } from './drive.mjs';

const [ part, port, job, pid, session ] = process.argv.slice(2);
if (!([ 'gone', 'hung' ].includes(part) && port && job && pid && session)) {
  console.error('presses: gone|hung <port> <job> <pid> <session>');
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
const isUp = () =>
  view().then(
    () => true,
    () => false,
  );
const kill = async (signal = 'SIGTERM') => {
  process.kill(server, signal);

  while (await isUp()) await rest(50);
};
const start = async () => {
  server = serve();

  while (!(await isUp())) await rest(50);
};
const linesOf = (file) => {
  const path = join(job, 'replies', file);

  return existsSync(path)
    ? readFileSync(path, 'utf8')
        .trim()
        .split('\n')
        .map((line) => JSON.parse(line))
    : [];
};
const round = () => linesOf('round-1.jsonl');
const comments = () => linesOf('comments.jsonl');
const picks = (ask) =>
  round().flatMap((line) =>
    line.kind === 'answer' && line.ask === ask ? [ line.pick ] : [],
  );
const unsaved = () =>
  js(() =>
    Number(document.querySelector('[data-unsaved]')?.dataset.unsaved ?? 0),
  );
const allSaved = () =>
  js(
    () =>
      Object.keys(localStorage).filter((name) =>
        name.startsWith('unsent-press/'),
      ).length,
  );
const open = async (path) => {
  ab('open', `${ page }${ path }`);
  ab('wait', 'aside');
  await rest(700);
};
const at = async (path) => {
  move(path);
  await rest(250);
};
const ADDRESS = {
  alike:   0,
  around:  '',
  beside:  { tag: '', words: '' },
  isAlone: false,
  kind:    'button',
  label:   '',
  name:    'the button',
  path:    { id: '', name: '', tags: '', words: '' },
  place:   0,
  rival:   0,
  shared:  0,
  steps:   '',
  text:    'save',
  twins:   0,
};
const say = (by, ...writes) =>
  write('comments', {
    by,
    writes: writes.map((one) => ({ id: randomUUID(), ...one })),
  });
const comment = (text) => ({
  address: ADDRESS,
  board:   'Main.dc.html',
  kind:    'open',
  text,
});

/** the browser's own names of its tabs, oldest first */
const tabs = () => ab('tab').match(/\bt\d+\b/g);
const newTab = async (path) => {
  ab('tab', 'new', `${ page }${ path }`);
  await rest(1200);

  return tabs();
};

// a crash of the probe leaves the server's pid behind, so the kit still stops it
process.once('exit', () => console.log(`the server runs again, pid=${ server }`));
// a run that crashed leaves its tabs
ab('close');
ab('set', 'viewport', '1440', '900');

const gone = async () => {
  await say('dima', comment('one'), comment('two'), comment('three'));
  // one with no answer yet has nothing to resolve
  await write('comments/read', { by: 'clio' });
  await say(
    'clio',
    ...[ 1, 2 ].map((number) => ({
      comment: number,
      id:      randomUUID(),
      kind:    'reply',
      text:    'which?',
    })),
  );

  // the plan's own replay
  await open('/ask/1');
  await kill();
  key('2');
  await at('/ask/2');
  key('Enter');
  await at('/comment/1');
  // one that opened by itself takes no «resolve» in its first moment
  await rest(500);
  await pressButton('resolve');
  await at('/comment/3');
  await pressButton('take back');
  const count = await until(unsaved, (many) => many === 4);
  const said = panel();
  await at('/ask/1');
  const drawn = js(() =>
    [ ...document.querySelectorAll('aside button[aria-pressed]') ].map((one) =>
      one.getAttribute('aria-pressed'),
    ),
  );
  ab('open', 'about:blank');
  await start();
  const before = [ round().length, comments().length ];
  await open('');
  await until(allSaved, (many) => many === 0);
  const [ one, two ] = round();
  const [ resolved, removed ] = comments().slice(6);
  check(
    'four presses to a dead server: the page counts them; closed and opened again, all four land once, in his order, with no press',
    count === 4 &&
      said.includes('also when you close this page') &&
      drawn[ 1 ] === 'true' &&
      before.join() === '0,6' &&
      round().length === 2 &&
      one.ask === 'ask-1' &&
      one.pick === 'put the strip on the page' &&
      !one.ready &&
      two.ask === 'ask-2' &&
      two.ready &&
      comments().length === 8 &&
      resolved.kind === 'resolve' &&
      removed.kind === 'remove' &&
      removed.comment === 3 &&
      unsaved() === 0,
    count,
    drawn,
    before,
    round(),
    comments().slice(3),
  );

  // two tabs: the older press stands behind no newer one
  await open('/ask/2');
  const [ first, second ] = await newTab('/ask/2');
  const from = round().length;
  await kill();
  const seen = [];
  const pressIn = async (tab, name) => {
    ab('tab', tab);
    key(name);
    await rest(150);
  };
  await pressIn(first, '2');
  await pressIn(second, '3');
  await pressIn(first, '0');

  for (const tab of [ first, second ]) {
    ab('tab', tab);
    seen.push(await until(unsaved, (many) => many === 3));
  }
  ab('tab', 'close', first);
  await start();
  await until(allSaved, (many) => many === 0);
  const three = round().slice(from);
  check(
    'two tabs press the same ask: each tab counts all three, and with the first tab closed the other sends them, once, in the order he pressed',
    seen.join() === '3,3' &&
      three.length === 3 &&
      three[ 0 ].pick === 'stretch the header full width' &&
      three[ 1 ].pick === 'stretch it, but keep the tabs centred' &&
      three[ 2 ].youDecide === true,
    seen,
    [ first, second, ab('tab') ],
    three,
  );

  // killed over and over while thirty presses go out
  await open('/ask/1');
  await kill();
  const already = picks('ask-1').length;

  for (let press = 0; press < 30; press += 1) key(press % 2 === 0 ? '1' : '2');
  let rounds = 0;

  while (allSaved() > 0 && rounds < 12) {
    rounds += 1;
    server = serve();
    const from = picks('ask-1').length;

    while (picks('ask-1').length < Math.min(from + 4, already + 30))
      await rest(5);
    if (rounds < 6) await kill('SIGKILL');
    else await until(allSaved, (many) => many === 0);
  }
  const landed = picks('ask-1').slice(already);
  const ids = new Set(round().map(({ id }) => id));
  check(
    `thirty presses, the server killed ${ rounds - 1 } times in the middle: thirty lines, in order, none twice`,
    rounds > 3 &&
      landed.length === 30 &&
      landed.every(
        (pick, index) =>
          (index % 2 === 0) === (pick === 'keep the dark footer'),
      ) &&
      ids.size === round().length,
    rounds,
    landed,
  );

  // heard, and the reply lost: the same press goes again
  js(() => {
    const real = window.fetch;
    const lost = new Set();
    window.fetch = async (path, init) => {
      const reply = await real(path, init);
      if (init?.method === 'POST' && !lost.has(init.body)) {
        lost.add(init.body);
        throw new TypeError('the reply is lost');
      }

      return reply;
    };
  });
  const lines = round().length;
  const written = comments().length;
  key('Enter');
  await rest(100);
  // a tick leads on to the next ask
  await at('/ask/1');
  await pressButton('send …');
  // the list of what is not saved comes and goes above it, so not by its place
  await until(() => button('reopen'), Boolean);
  js(() =>
    [ ...document.querySelectorAll('[data-open] button') ]
      .find(({ innerText }) => innerText.trim() === 'reopen')
      .click(),
  );
  await at('/comment/2');
  ab('focus', '[data-line]');
  type('heard once');
  await pressButton('resolve');
  await rest(300);

  for (let tries = 0; allSaved() > 0 && tries < 40; tries += 1) await rest(300);
  const kinds = round()
    .slice(lines)
    .map(({ kind }) => kind);
  const words = comments()
    .slice(written)
    .map(({ kind }) => kind);
  check(
    'a tick, a send, a reopen and a resolve whose reply was lost: each goes twice and is taken once, and the send takes nothing said after it',
    kinds.join() === 'answer,sent,reopen' &&
      words.filter((kind) => kind === 'resolve').length === 1 &&
      words.at(-1) === 'resolve',
    kinds,
    words,
  );

  // a browser with no room, and the jobs page
  await open('/ask/2');
  await kill();
  js(() => {
    Storage.prototype.setItem = () => {
      throw new Error('full');
    };
  });
  key('1');
  await until(unsaved, (many) => many === 1);
  const full = panel();
  js(() => {
    history.pushState(null, '', '/');
    dispatchEvent(new PopStateEvent('popstate'));
  });
  await until(
    () => js(() => document.querySelector('main').innerText),
    (text) => text.includes('not saved'),
  );
  const home = js(() => document.querySelector('main').innerText);
  const had = picks('ask-2').length;
  await start();
  const now = await until(
    () => picks('ask-2').length,
    (many) => many > had,
  );
  check(
    'a browser with no room: the page says to stay open, the jobs page says it too, and the press lands from there',
    full.includes('leave this page open') &&
      home.includes('1 of yours not saved in ') &&
      now === had + 1,
    full.slice(-400),
    home,
    [ had, now ],
  );
};

const hung = async () => {
  // the kit's own pid is a timeout's, and only the server itself can be frozen
  await kill();
  await start();
  // it hangs: it takes the call and never answers
  await open('/ask/2');
  process.kill(server, 'SIGSTOP');
  key('1');
  await rest(300);
  const early = unsaved();
  let late = 0;

  for (let tries = 0; late === 0 && tries < 60; tries += 1) {
    await rest(300);
    late = unsaved();
  }
  process.kill(server, 'SIGCONT');

  for (let tries = 0; allSaved() > 0 && tries < 60; tries += 1) await rest(300);
  check(
    'a server that hangs reads as one that is gone, and the press lands once when it goes on',
    early === 0 && late === 1 && picks('ask-2').length === 1,
    early,
    late,
    round(),
  );

  // a tab frozen in its turn
  const [ first, second ] = await newTab('/ask/2');
  ab('tab', first);
  process.kill(server, 'SIGSTOP');
  key('2');
  await rest(200);
  ab('tab', second);
  ab('tab', 'keep', 'frozen', first);
  key('0');
  await rest(300);
  process.kill(server, 'SIGCONT');
  const began = Date.now();

  while (allSaved() > 0 && Date.now() - began < 40_000) await rest(500);
  const took = Date.now() - began;
  ab('tab', 'close', first);
  check(
    'a tab frozen while it sends does not hold the other: both presses land once, in order',
    round().length === 3 &&
      round()[ 1 ].pick === 'stretch the header full width' &&
      round()[ 2 ].youDecide === true,
    took,
    round(),
  );

  // the world changed while nobody heard him
  await say('dima', comment('one'), comment('two'));
  await write('comments/read', { by: 'clio' });
  await say('clio', { comment: 1, kind: 'reply', text: 'which?' });
  await open('/ask/1');
  await kill();
  ab('focus', 'aside textarea');
  type('only on wide screens');
  key('Escape');
  key('2');
  await rest(150);
  await pressButton('tick');
  await at('/ask/2');
  // sooner than he can have read it, a key answers nothing
  await rest(500);
  key('Enter');
  await at('/comment/1');
  ab('focus', '[data-line]');
  type('done, thanks');
  await pressButton('resolve');
  await at('/comment/2');
  ab('focus', '[data-line]');
  type('a word of mine');
  key('Escape');
  await rest(200);
  ab('open', 'about:blank');
  const path = join(job, 'asks.json');
  const asks = JSON.parse(readFileSync(path, 'utf8'));
  asks.asks[ 0 ].options.reverse();
  writeFileSync(path, JSON.stringify(asks));
  await start();
  await write('comments/read', { by: 'clio' });
  await say('clio', { comment: 1, kind: 'reply', text: 'one question first' });
  await say('clio', { comment: 2, kind: 'resolve', text: 'fixed' });
  const lines = round().length;
  await open('/ask/1');
  await rest(1500);
  const stopped = unsaved();
  const said = panel().replace(/\s+/g, ' ');
  const after = await view();
  js(() => {
    history.pushState(null, '', '/');
    dispatchEvent(new PopStateEvent('popstate'));
  });
  await rest(400);
  const home = js(() => document.querySelector('main').innerText);
  await at('/ask/1');
  const wordsOf = ({ words }) => words.map(({ text }) => text).join('|');
  check(
    'his options turned round and clio asked meanwhile: the pick, its tick and the tick behind it stand on the page and nothing is ticked; the resolve says why, the jobs page counts them; his words on another comment go all the same',
    stopped === 4 &&
      home.includes('4 not saved yet') &&
      round().length === lines &&
      said.includes('only on wide screens') &&
      said.includes("ask-1's options changed: pick again") &&
      said.includes('clio said more since') &&
      said.includes('done, thanks') &&
      wordsOf(after.comments[ 0 ]) === 'one|which?|one question first' &&
      wordsOf(after.comments[ 1 ]) === 'two|fixed|a word of mine',
    stopped,
    said.slice(-700),
    after.comments.map(wordsOf),
  );

  // with the first group gone, what he does now goes at once; the resolve goes when he says so again
  await pressButton('throw away');
  await rest(300);
  key('1');
  await until(
    () => picks('ask-1').length,
    (many) => many === 1,
  );
  await pressButton('press it again');
  await until(allSaved, (many) => many === 0);
  const [ talked ] = (await view()).comments;
  check(
    'thrown away, they leave; the pick he makes now lands; the resolve, pressed again, goes with its words',
    unsaved() === 0 &&
      picks('ask-1').at(-1) === 'put the strip on the page' &&
      talked.state === 'resolved' &&
      wordsOf(talked).endsWith('|done, thanks'),
    unsaved(),
    picks('ask-1'),
    talked.words,
  );

  // one that waits is thrown away by itself; the words alone of a refused one take no other ask's tick with them
  await kill();
  await at('/ask/3');
  key('1');
  await until(unsaved, (many) => many === 1);
  await pressButton('throw away');
  const none = await until(unsaved, (many) => many === 0);
  await at('/ask/1');
  ab('focus', 'aside textarea');
  type('only my words');
  await pressButton('tick');
  await rest(150);
  await at('/ask/2');
  key('Enter');
  await until(unsaved, (many) => many === 2);
  asks.asks[ 0 ].options.reverse();
  writeFileSync(path, JSON.stringify(asks));
  const had = round().length;
  await start();
  await until(panel, (text) => text.includes('options changed'));
  await pressButton('save the words alone');
  await until(allSaved, (many) => many === 0);
  const last = round().slice(had);
  check(
    'a press that waits can be thrown away; «save the words alone» saves the words and still ticks the other ask',
    none === 0 &&
      picks('ask-3').length === 0 &&
      last.length === 2 &&
      last[ 0 ].note === 'only my words' &&
      !last[ 0 ].ready &&
      last[ 1 ].ask === 'ask-2' &&
      last[ 1 ].ready,
    none,
    last,
  );
};

await (part === 'gone' ? gone() : hung());
ab('close');
tally(`presses, ${ part }`);
