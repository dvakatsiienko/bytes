// words.mjs all <port> <job> <pid> <session> — web links in every place that draws words, and the card of a why, one `✅` or `🐞` line a check.
// It stops <pid> and starts a server of its own, with a place for a drawing, and ends it.
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import { app, drive } from './drive.mjs';

const [ , port, job, pid, session ] = process.argv.slice(2);
if (!(port && job && pid && session)) {
  console.error('words: all <port> <job> <pid> <session>');
  process.exit(2);
}
const root = mkdtempSync(join(tmpdir(), 'vellum-words-'));
mkdirSync(join(root, 'repo'));
process.env.VELLUM_REPOS = join(root, 'repo');
process.env.VELLUM_DATA = join(root, 'data');
const { ab, check, js, page, press, rest, serve, tally, type, until, view } =
  drive(port, job, session);
const url = `http://localhost:${ port }`;
const vellum = (...args) =>
  execFileSync(process.execPath, [ 'cli/vellum.ts', ...args ], {
    cwd:      app,
    encoding: 'utf8',
    env:      { ...process.env, VELLUM_JOBS: dirname(job), VELLUM_URL: url },
    stdio:    'pipe',
  });

const long = `${ url }/none/${ 'deep/'.repeat(12) }page_(old)?of=1`;
const file = join(job, 'asks.json');
const asks = JSON.parse(readFileSync(file, 'utf8'));
asks.asks[ 0 ].question = `keep it dark? [try](${ url }/none/try) or [this](javascript:alert(1)) first`;
asks.asks[ 0 ].why = `the page reads as one frame, as in ${ long }. try it at localhost:${ port }/none/cv/deeper/try.html, or see ask.tsx:136`;
writeFileSync(file, JSON.stringify(asks));
process.kill(Number(pid));
await rest(500);
const server = serve();
process.on('exit', () => {
  try {
    process.kill(server);
    ab('close');
  } catch {
    // gone already
  }
});
await until(
  () =>
    fetch(`${ url }/api/health`).then(
      () => true,
      () => false,
    ),
  Boolean,
);

const opened = (said) => Number(/#(\d+) is on/u.exec(said)?.[ 1 ]);
const folded = `The first line.\nThe second one.\nThe third one.\nThe fourth, and [far](${ url }/none/far).`;
const comment = opened(
  vellum(
    'comments',
    job,
    'open',
    '--as',
    'designer',
    'Main',
    'Jessica',
    folded,
  ),
);
const near = opened(
  vellum(
    'comments',
    job,
    'open',
    '--as',
    'designer',
    'Main',
    'Jessica',
    `See [near](${ url }/none/near) now`,
  ),
);
vellum('canvas', 'map', 'draw', 'repo', 'layout/samples/two-sections.parts');
const drawn = opened(
  vellum(
    'canvas',
    'map',
    'comments',
    'open',
    '--as',
    'clio',
    '40,40',
    `On a drawing: [there](${ url }/none/there)`,
  ),
);

const links = (within) =>
  js(
    (row) =>
      [ ...document.querySelectorAll(`${ row } a[data-link]`) ].map((one) => {
        const { height, width, x, y } = one.getBoundingClientRect();

        return {
          at:     [ x + width / 2, y + height / 2 ],
          box:    [ x, y, x + width, y + height ],
          href:   one.href,
          rel:    one.rel,
          target: one.target,
          text:   one.textContent,
        };
      }),
    within,
  );
const tabs = () => JSON.parse(ab('tab', 'list', '--json')).data.tabs;
/** where the tab leads that a press opened, and what it knows of vellum; it is closed after */
const newTab = async () => {
  const all = await until(tabs, (some) => some.length > 1);
  const one = all.find((tab) => tab.url.includes('/none/'));
  if (all.length === 1 || !one) return undefined;
  ab('tab', one.tabId);
  const seen = js(() => ({
    opener:   window.opener,
    referrer: document.referrer,
  }));
  ab('tab', 'close', one.tabId);
  ab('tab', all.find((tab) => tab !== one).tabId);

  return { ...seen, way: new URL(one.url).pathname };
};
const isAlone = (tab, way) =>
  tab?.way === way && tab.opener === null && tab.referrer === '';
const path = () => js(() => location.pathname);
const shown = (name) =>
  until(
    () => links(name),
    (found) => found.length > 0,
  );
const hint = () =>
  js(() => document.querySelector('[data-slot=tooltip-content]')?.textContent);
/** real presses of Tab, until a link has the focus */
const tabToLink = (words) =>
  execFileSync(
    process.execPath,
    [
      join(import.meta.dirname, 'tab.mjs'),
      ab('get', 'cdp-url'),
      port,
      `[data-link][href*="${ words }"]`,
    ],
    { encoding: 'utf8' },
  ).trim();

ab('set', 'viewport', '1440', '900');
ab('open', `${ page }/ask/1`);
const [ first, second, third, ...more ] = await shown('[data-ask=ask-1]');
const said = js(() => document.querySelector('[data-ask=ask-1]').innerText);
check(
  'a named link shows its word, a bare address its site and its end, one with no http too, and the name of a file is text',
  first?.text === 'try' &&
    first.href === `${ url }/none/try` &&
    second?.text === `localhost:${ port }/…/page_(old)?of=1` &&
    second.href === long &&
    third?.text === `localhost:${ port }/…/deeper/try.html` &&
    third.href === `${ url }/none/cv/deeper/try.html` &&
    more.length === 0 &&
    said.includes('see ask.tsx:136') &&
    !said.includes('](http'),
  first,
  second,
  said,
);
check(
  'an address that is not http stays the text it was',
  said.includes('[this](javascript:alert(1))'),
  said,
);
press(first.at);
const byPress = await newTab();
await rest(500);
const [ ask ] = (await view()).asks;
check(
  'a press opens a new tab that knows nothing of vellum, and answers nothing',
  isAlone(byPress, '/none/try') &&
    ask.state === 'open' &&
    !ask.answer &&
    (await path()).endsWith('/ask/1'),
  byPress,
  ask,
);

ab('open', `${ page }/comment/${ comment }`);
const row = `[data-comment="${ comment }"]`;
const [ far ] = await shown(row);
js((one) => document.querySelector(`${ one } textarea`).focus(), row);
type('half a th');
press(far.at);
const midWord = await newTab();
await rest(500);
const kept = js(
  (one) => ({
    isIn: document.activeElement instanceof HTMLTextAreaElement,
    line: document.querySelector(`${ one } textarea`).value,
  }),
  row,
);
const { words } = (await view()).comments.find(
  ({ number }) => number === comment,
);
check(
  'words half typed stay in the line of a comment through a press on its link, and nothing is saved',
  isAlone(midWord, '/none/far') &&
    kept.isIn &&
    kept.line === 'half a th' &&
    words.length === 1,
  midWord,
  kept,
  words,
);

ab('open', `${ page }/ask/1`);
await shown('[data-ask=ask-1]');
js(() => document.querySelector('[data-ask=ask-1] [data-link]').focus());
const steps = tabToLink('deep');
const byKeys = await until(hint, Boolean);
const before = await view();
ab('press', 'Enter');
const byEnter = await newTab();
await rest(500);
check(
  'by keys: Tab reaches it, the whole address shows, and Enter opens it and ticks nothing',
  steps !== 'missed' &&
    byKeys === long &&
    isAlone(byEnter, new URL(long).pathname) &&
    (await view()).asks[ 0 ].state === before.asks[ 0 ].state,
  steps,
  byKeys,
  byEnter,
);
const [ x, y ] = (await shown('[data-ask=ask-1]'))[ 1 ].at;
js(() => document.activeElement.blur());
await rest(300);
ab('mouse', 'move', '5', '5');
ab('mouse', 'move', String(x), String(y));
const byHover = await until(hint, Boolean);
check(
  'the whole address shows under a resting mouse',
  byHover === long,
  byHover,
);

ab('open', `${ page }/comments`);
const [ closed ] = await shown(`[data-comment="${ near }"]`);
press(closed.at);
const fromRow = await newTab();
await rest(300);
check(
  'a press on a link of a closed comment opens the link and not the comment',
  isAlone(fromRow, '/none/near') && (await path()).endsWith('/comments'),
  fromRow,
  await path(),
);
const fold = () =>
  js((one) => {
    const words = document.querySelector(
      `[data-comment="${ one }"] [data-topic]`,
    );
    const box = words.getBoundingClientRect();
    const link = words.querySelector('[data-link]').getBoundingClientRect();

    return {
      isSeen: link.top >= box.top - 1 && link.bottom <= box.bottom + 1,
      top:    words.scrollTop,
    };
  }, comment);
const cut = fold();
const reached = tabToLink('far');
const focused = fold();
js(() => document.activeElement.blur());
const left = fold();
check(
  'a link behind the three lines comes into sight with the focus, and goes back with it',
  !cut.isSeen &&
    reached !== 'missed' &&
    focused.isSeen &&
    !left.isSeen &&
    left.top === 0,
  cut,
  reached,
  focused,
  left,
);
check(
  'an agent reads the words as they were written',
  vellum('comments', job, '--as', 'designer', String(near)).includes(
    `See [near](${ url }/none/near) now`,
  ),
);

// real presses with their count, which `agent-browser mouse` leaves out
const { port: debugPort } = new URL(ab('get', 'cdp-url'));
/** the words he has selected after `count` presses on one spot, or a drag from it to another */
const selected = async (from, count, to = from) => {
  const pages = await (
    await fetch(`http://127.0.0.1:${ debugPort }/json`)
  ).json();
  const { webSocketDebuggerUrl } = pages.find(
    (one) => one.type === 'page' && one.url.startsWith(url),
  );
  js(() => getSelection().empty());
  const socket = new WebSocket(webSocketDebuggerUrl);
  await new Promise((resolve) => {
    socket.addEventListener('open', resolve);
  });
  const mouse = (type, [ left, top ], clickCount) =>
    new Promise((resolve) => {
      socket.addEventListener('message', resolve, { once: true });
      socket.send(
        JSON.stringify({
          id:     1,
          method: 'Input.dispatchMouseEvent',
          params: {
            button:  'left',
            buttons: type === 'mouseReleased' ? 0 : 1,
            clickCount,
            type,
            x:       left,
            y:       top,
          },
        }),
      );
    });

  for (let nth = 1; nth <= count; nth += 1) {
    await mouse('mousePressed', from, nth);
    if (to !== from) await mouse('mouseMoved', to, nth);
    await mouse('mouseReleased', to, nth);
  }
  socket.close();

  return js(() => getSelection().toString());
};
/** the ends of a link and of the words round it */
const ends = (within) =>
  js((one) => {
    const link = document.querySelector(`${ one } [data-link]`);
    const [ box ] = link.getClientRects();
    const row = link.parentElement.getBoundingClientRect();

    return {
      after: [ Math.min(box.right + 60, row.right - 4), box.y + box.height / 2 ],
      first: [ box.x + 1, box.y + box.height / 2 ],
      last:  [ box.x + box.width / 2, box.y + box.height / 2 ],
      start: [ row.x + 1, box.y + box.height / 2 ],
    };
  }, within);

for (const [ name, at, within ] of [
  [ 'an open question', '/ask/1', '[data-ask=ask-1] [data-question]' ],
  [ 'a closed question', '/ask/2', '[data-ask=ask-1] [data-question]' ],
  [ 'a closed comment', '/comments', `[data-comment="${ near }"] [data-topic]` ],
]) {
  ab('open', `${ page }${ at }`);
  await shown(within);
  await rest(900);
  const spots = ends(within);
  const drags = {
    on:     await selected(spots.first, 1, spots.after),
    // oxlint-disable-next-line sort-keys
    back:   await selected(spots.last, 1, spots.start),
    inside: await selected(spots.first, 1, spots.last),
  };
  check(
    `a drag that starts on a link selects from there and opens nothing: ${ name }`,
    /^(?:try|near) \S/u.test(drags.on) &&
      /\S (?:t|n)/u.test(drags.back) &&
      drags.inside.length > 0 &&
      tabs().length === 1 &&
      (await path()).endsWith(at),
    spots,
    drags,
    tabs().length,
    await path(),
  );
}

ab('open', `${ page }/comment/${ near }`);
await shown(`[data-comment="${ near }"]`);
await rest(900);
const within = `[data-comment="${ near }"]`;
js((one) => document.querySelector(`${ one } textarea`).focus(), within);
type('his own words');
const link = ends(within);
const over = js((one) => {
  const { height, width, x, y } = document
    .querySelector(`${ one } textarea`)
    .getBoundingClientRect();

  return [ x + width / 2, y + height / 2 ];
}, within);
js(() => {
  window.thrown = [];
  window.addEventListener('error', ({ message }) =>
    window.thrown.push(message),
  );
});
await selected(link.first, 1, over);
const thrown = js(() => window.thrown);
const twice = await selected(link.last, 2);
const byTwo = await newTab();
await rest(300);
check(
  'a double press on a link takes its word and opens one tab; a drag over the line he types in breaks nothing',
  twice.trim() === 'near' &&
    isAlone(byTwo, '/none/near') &&
    tabs().length === 1 &&
    thrown.length === 0 &&
    js((one) => document.querySelector(`${ one } textarea`).value, within) ===
      'his own words' &&
    (await view()).comments.find(({ number }) => number === near).words
      .length === 1,
  twice,
  byTwo,
  thrown,
);
js((one) => {
  const line = document.querySelector(`${ one } textarea`);
  line.focus();
  line.select();
}, within);
ab('press', 'Backspace');
ab('open', `${ page }/comments`);
await shown(within);
await rest(900);

// the hint over a closed comment
await rest(300);
const [ resting ] = links(`[data-comment="${ near }"]`);
js(() => getSelection().empty());
ab('mouse', 'move', '5', '5');
ab('mouse', 'move', ...resting.at.map(String));
await until(hint, Boolean);
await rest(300);
press(
  js(() => {
    const { height, width, x, y } = document
      .querySelector('[data-slot=tooltip-content]')
      .getBoundingClientRect();

    return [ x + width / 2, y + height / 2 ];
  }),
);
await rest(500);
check(
  'a press on the hint opens nothing',
  tabs().length === 1 && (await path()).endsWith('/comments'),
  await path(),
);

/** he goes to another window and stays: headless keeps its page in front, so the blur is said by hand and his 30 s are cut */
const goAway = async () => {
  js(() => {
    const real = window.setTimeout;
    window.setTimeout = (run, ms, ...given) =>
      real(run, ms === 30_000 ? 300 : ms, ...given);
    document.activeElement.dispatchEvent(
      new FocusEvent('focusout', { bubbles: true }),
    );
  });
  await rest(1200);
};
const wordsOf = async (number) =>
  (await view()).comments.find((one) => one.number === number).words.length;
ab('open', `${ page }/comment/${ near }`);
await shown(`[data-comment="${ near }"]`);
await rest(700);
js(
  (one) => document.querySelector(`[data-comment="${ one }"] textarea`).focus(),
  near,
);
type('half a th');
press(links(`[data-comment="${ near }"]`)[ 0 ].at);
const offTo = await newTab();
await goAway();
const offWords = await wordsOf(near);
ab('open', `${ page }/comment/${ comment }`);
await shown(row);
await rest(700);
js((one) => document.querySelector(`${ one } textarea`).focus(), row);
await goAway();
check(
  'off to the page of a link, his half-typed words wait; off to another window they are saved as before',
  isAlone(offTo, '/none/near') &&
    offWords === 1 &&
    (await wordsOf(comment)) === 2,
  offTo,
  offWords,
  await wordsOf(comment),
);
const cardIn = (within) =>
  js((one) => {
    const card = document.querySelector(`${ one } fieldset`);
    const words = card.querySelector('p');
    const range = document.createRange();
    range.setStart(words.firstChild, 0);
    range.setEnd(words.firstChild, 3);
    const start = range.getBoundingClientRect();
    const box = card.getBoundingClientRect();

    return {
      above: [ box.x + 14, box.y - 6 ],
      below: [ box.right - 20, box.bottom + 6 ],
      first: [ start.x + 4, start.y + start.height / 2 ],
      name:  card.ariaLabel,
      rim:   [ box.x + 14, box.y + 3 ],
      text:  words.innerText,
    };
  }, within);
ab('open', `${ page }/ask/1`);
await shown('[data-ask=ask-1]');
await rest(500);
const why = cardIn('[data-ask=ask-1]');
const picks = {
  double: await selected(why.first, 2),
  down:   await selected(why.rim, 1, why.below),
  rim:    await selected(why.rim, 3),
  triple: await selected(why.first, 3),
  up:     await selected(why.below, 1, why.above),
};
check(
  '«why» is the name of a card and never in what he selects: a double and a triple press take the words alone, a drag over its edge too',
  why.name === 'why' &&
    picks.double.trim() === 'the' &&
    picks.triple.trim() === why.text &&
    picks.down.includes('page reads as one frame') &&
    picks.up.includes('page reads as one frame') &&
    Object.values(picks).every((words) => !/why/iu.test(words)),
  why,
  picks,
);
ab('open', `${ url }/canvas/map/comment/${ drawn }`);
const [ there ] = await shown(`[data-comment="${ drawn }"]`);
press(there.at);
const fromDrawing = await newTab();
check(
  'the same on a drawing',
  there.text === 'there' && isAlone(fromDrawing, '/none/there'),
  there,
  fromDrawing,
);

ab('open', `${ page }/ask/1`);
await shown('[data-ask=ask-1]');
js(() => document.querySelector('[data-ask=ask-1] textarea').focus());
type(`like localhost:${ port }/none/of/mine/here.html`);
await rest(300);
const typed = (await shown('[data-ask=ask-1]')).length;
js(() =>
  document.activeElement.dispatchEvent(
    new KeyboardEvent('keydown', { bubbles: true, key: 'Enter' }),
  ),
);
await rest(700);
ab('open', `${ page }/ask/1`);
await shown('[data-ask=ask-1]');
await rest(800);
const mine = links('[data-ask=ask-1] [aria-label=notes]');
const box = mine[ 0 ]?.box ?? [ 0, 0, 0, 0 ];
js(() => {
  document.addEventListener('copy', (event) => {
    window.copied = event.defaultPrevented
      ? event.clipboardData.getData('text/plain')
      : 'as it stands';
  });
});
/** what a real copy takes after a real drag */
const copyOf = async (from, to) => {
  const read = await selected(from, 1, to);
  js(() => document.execCommand('copy'));

  return { read, took: js(() => window.copied) };
};
const [ fromX, top, toX, bottom ] = box;
const middle = (top + bottom) / 2;
const byItself = await copyOf([ fromX - 2, middle ], [ toX + 12, middle ]);
const among = await copyOf([ fromX - 20, middle ], [ toX + 12, middle ]);
check(
  'plain text in the box, a link once the note is given; read aloud it is short, copied alone it is whole',
  typed === 3 &&
    mine.length === 1 &&
    mine[ 0 ].text === `localhost:${ port }/…/mine/here.html` &&
    byItself.read.trim() === mine[ 0 ].text &&
    byItself.took === `${ url }/none/of/mine/here.html` &&
    among.took === 'as it stands',
  typed,
  mine,
  byItself,
  among,
);

tally('words');
