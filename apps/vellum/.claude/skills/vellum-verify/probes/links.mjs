// links.mjs all <port> <design> <pid> <session> — the links an agent gets for dima, and a page that is older than the one the
// server hands out, one `✅` or `🐞` line a check. The newer build is faked in the browser, so other runs keep their page.
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { app, drive, fromKit } from './drive.mjs';

const { design, port, session } = fromKit('all');
const {
  ab,
  check,
  js,
  key,
  page,
  panel,
  paste,
  rest,
  tally,
  type,
  until,
  view,
  tabs,
  vellum,
} = drive(port, design, session);
const comment = (by, words) =>
  vellum([ 'comments', design, 'open', '--as', by, 'Main', 'ask-1', words ]).out;

const opened = comment('clio', 'which font?');
const decisions = vellum([ 'round', design ]);
comment('designer', 'is it too wide?');
const one = vellum([ 'round', design ]);
const none = vellum([ 'round', design ]);
comment('designer', 'and this?');
const said = vellum(
  [ 'comments', design, 'answer', '--as', 'designer' ],
  '#2 reply or too high?\n',
).out;
const two = vellum([ 'round', design ]);
check(
  "an agent's comment and answer print their link; `round` tells of the decisions once, then of the designer's comments no link told of, one link for all, and is refused with nothing new",
  // a hint about `--ask` may stand under it
  opened.split('\n')[ 0 ].endsWith(`${ page }/comment/1`) &&
    decisions.out.trim().endsWith(`2 decisions → ${ page }/decision/1`) &&
    one.out.trim().endsWith(`1 comment → ${ page }/comment/2`) &&
    none.code === 1 &&
    said.trimEnd().endsWith(`${ page }/comment/2`) &&
    two.out.trim().endsWith(`2 comments → ${ page }/comments`),
  opened,
  decisions,
  one,
  none,
  said,
  two,
);

const path = join(design, 'decisions.json');
const { decisions: given } = JSON.parse(readFileSync(path, 'utf8'));
writeFileSync(
  path,
  JSON.stringify({
    ...JSON.parse(readFileSync(path, 'utf8')),
    decisions: [],
    round:     2,
  }),
);
comment('designer', 'a new round, no decisions');
const alone = vellum([ 'round', design ]);
check(
  'a round with a comment and no decisions goes out',
  alone.code === 0 &&
    alone.out.includes(`round 2: 1 comment → ${ page }/comment/4`),
  alone,
);

// a newer page on the server
const health = await (
  await fetch(`http://localhost:${ port }/api/health`)
).json();
const built = readFileSync(join(app, 'dist/.code'), 'utf8');
const isTold = () =>
  js(() => document.body.innerText.includes('a new version is here'));
const pretend = () =>
  js(() => {
    window.isOldPage = true;
    const real = window.fetch;
    window.fetch = async (url, init) =>
      String(url).endsWith('/api/health')
        ? new Response(
            JSON.stringify({
              ...(await (await real(url, init)).json()),
              page: 'next',
            }),
          )
        : real(url, init);
  });
const isOld = () => js(() => window.isOldPage === true);
ab('close');
ab('set', 'viewport', '1440', '900');
ab('open', `${ page }/comment/2`);
ab('wait', '[data-line]');
await rest(500);
const early = isTold();
pretend();
ab('focus', '[data-line]');
type('half a word');

for (let tries = 0; tries < 60 && !isTold(); tries += 1) await rest(250);
await rest(4500);
const kept = [
  isTold(),
  isOld(),
  js(() => document.querySelector('[data-line]').value),
];
const isReached = [];

for (const [ width, height ] of [
  [ 390, 844 ],
  [ 1440, 900 ],
]) {
  ab('set', 'viewport', String(width), String(height));
  await rest(300);
  isReached.push(
    js(() => {
      const button = [ ...document.querySelectorAll('output button') ].find(
        (one) => one.innerText === 'load it',
      );
      const { height: h, width: w, x, y } = button.getBoundingClientRect();

      return [ 4, w / 2, w - 4 ].every((at) =>
        button.contains(document.elementFromPoint(x + at, y + h / 2)),
      );
    }),
  );
}
ab('focus', '[data-line]');
key('Escape');
await until(view, ({ comments }) => comments[ 1 ].words.length === 3);

for (let tries = 0; tries < 40 && isOld(); tries += 1) await rest(250);
const loaded = !isOld();
ab('wait', 'aside');
await rest(500);
pretend();
await rest(15_000);
check(
  'a newer page on the server: with words in a line the page says so, its button under nothing at two widths, and keeps them; with the line left it loads by itself, and never twice for one build',
  health.page === built &&
    !early &&
    kept.join() === 'true,true,half a word' &&
    isReached.every(Boolean) &&
    loaded &&
    isOld() &&
    isTold(),
  [ health.page, built ],
  early,
  kept,
  isReached,
  loaded,
  [ isOld(), isTold() ],
);

// words in two tabs, those of the first from the other store of an older build, and the first one out of his sight
const box = () =>
  js(() => document.querySelector('aside [data-open] textarea')?.value ?? null);
const hide = (isHidden) =>
  js((is) => {
    Object.defineProperty(document, 'hidden', {
      configurable: true,
      value:        is,
    });
  }, isHidden);
writeFileSync(
  path,
  JSON.stringify({
    ...JSON.parse(readFileSync(path, 'utf8')),
    decisions: given,
  }),
);
ab('open', `${ page }/decision/1`);
await until(box, (value) => value !== null);
js(() => {
  sessionStorage.clear();
  const question = document.querySelector(
    '[data-decision="ask-1"] [data-question]',
  ).textContent;
  const asked = indexedDB.open('unsaved-words', 1);
  asked.addEventListener('success', () => {
    asked.result
      .transaction('words', 'readwrite')
      .objectStore('words')
      .put(
        {
          decision: 'ask-1',
          at:       1,
          design:   'speak',
          key:      'old',
          question,
          text:     'from before',
        },
        [ 'unsaved-notes', `speak/ask-1/${ question }` ],
      );
  });
});
await rest(500);
ab('reload');
const before = await until(box, (value) => value === 'from before');
pretend();
ab('tab', 'new', `${ page }/decision/2`);
await until(box, (value) => value !== null);
ab('focus', 'aside [data-open] textarea');
type('typed now');
await rest(300);
const [ first, second ] = tabs();
ab('tab', first);
js(() => document.activeElement?.blur());
hide(false);
await until(isTold, Boolean);
await rest(5000);
const isLeft = isOld() && isTold();
ab('focus', 'aside [data-open] textarea');
hide(true);
await rest(5000);
const isLeftInLine = isOld();
js(() => document.activeElement?.blur());

for (let tries = 0; tries < 40 && isOld(); tries += 1) await rest(250);
const isLoaded = !isOld();
const after = await until(box, (value) => value === 'from before');
ab('tab', second);
check(
  'words in a line of two tabs: the one he looks at waits, so does a hidden one with the cursor in its line, a hidden one without loads the new page, and all the words stand',
  before === 'from before' &&
    isLeft &&
    isLeftInLine &&
    isLoaded &&
    after === before &&
    box() === 'typed now',
  { after, before, isLeft, isLeftInLine, isLoaded, second: box() },
);

// words he threw away are in the undo alone
js(() => {
  const notes = JSON.parse(localStorage.getItem('unsaved-notes'));
  notes[ 'speak/ask-9/gone?' ] = {
    decision: 'ask-9',
    at:       1,
    design:   'speak',
    key:      'gone',
    question: 'gone?',
    text:     'thrown away',
  };
  localStorage.setItem('unsaved-notes', JSON.stringify(notes));
});
ab('reload');
await until(box, (value) => value !== null);
pretend();
hide(true);
await rest(6000);
js(() => {
  document.activeElement?.blur();
  [ ...document.querySelectorAll('aside button') ]
    .find(({ innerText }) => innerText === 'throw away')
    .click();
});
await rest(8000);
const isWaiting = isOld() && isTold();

for (let tries = 0; tries < 40 && isOld(); tries += 1) await rest(250);
check(
  'a hidden tab waits while he can still have back what he threw away, and loads the new page after',
  isWaiting && !isOld(),
  isWaiting,
  isOld(),
);
await until(box, (value) => value !== null);

// what the server says is new to this page
const says = () => js(() => document.body.innerText);
const garble = () =>
  js(() => {
    const real = window.fetch;
    window.fetch = async (url, init) =>
      String(url).includes('/api/designs/')
        ? new Response('{"decisions": 5}')
        : real(url, init);
  });
const OLD = 'this page is older than vellum, load the new one';
garble();
comment('clio', 'a change to read');
const raw = await until(says, (text) => text.includes('last good version'));
pretend();
// it asks which build is there every 10 s
await rest(10_000);
const old = await until(says, (text) => text.includes(OLD));
check(
  'a page that can’t read what its server says shows why, and one older than its server says that it is old',
  raw.includes('last good version') && !raw.includes(OLD) && old.includes(OLD),
  raw.slice(0, 400),
  old.slice(0, 400),
);

// the disk has not said yet that it has the picture
// its words wait for his tick; a plain comment's go once he leaves the line
const [ , asking ] = vellum([
  'comments',
  design,
  'open',
  '--as',
  'clio',
  '--ask',
  'Main',
  'ask-1',
  'shall it be blue?',
]).out.match(/#(\d+)/u);
ab('open', `${ page }/comment/${ asking }`);
ab('wait', '[data-line]');
await rest(500);
js(() => {
  sessionStorage.clear();
  IDBFactory.prototype.open = () => new EventTarget();
});
pretend();
ab('focus', '[data-line]');
type('look at this');
paste('', 'shot.png');
await rest(300);
js(() => document.activeElement?.blur());
hide(true);
await until(isTold, Boolean);
await rest(10_000);
const hasPicture = isOld() && isTold();
check(
  'and so it does while a picture he added is in that page alone',
  hasPicture,
  isOld(),
  isTold(),
  js(() => localStorage.getItem('unsaved-comments')),
  panel().slice(-500),
);
ab('close');
tally('links');
