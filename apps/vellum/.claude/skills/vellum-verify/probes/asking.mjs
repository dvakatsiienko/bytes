// asking.mjs job|canvas <port> <job> <pid> <session> — a comment that asks him: tick, replay, a next round, one `✅` or `🐞` line
// a check, on a job's boards or on a drawing. It stops <pid> and starts servers of its own, and ends them.
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';

import { app, drive } from './drive.mjs';

const [ part, port, job, pid, session ] = process.argv.slice(2);
if (!([ 'canvas', 'job' ].includes(part) && port && job && pid && session)) {
  console.error('asking: job|canvas <port> <job> <pid> <session>');
  process.exit(2);
}
const root = mkdtempSync(join(tmpdir(), 'vellum-asking-'));
mkdirSync(join(root, 'repo'));
process.env.VELLUM_REPOS = join(root, 'repo');
process.env.VELLUM_DATA = join(root, 'data');
const {
  ab,
  button,
  check,
  js,
  key,
  press,
  pressButton,
  rest,
  serve,
  tally,
  type,
  until,
} = drive(port, job, session);
process.kill(Number(pid));
await rest(500);
let server = serve();
// a check that throws leaves no server behind, and no browser with his words in it
process.on('exit', () => {
  try {
    process.kill(server);
    ab('close');
  } catch {
    // gone already
  }
});
const url = `http://localhost:${ port }`;
const isUp = () =>
  fetch(`${ url }/api/health`).then(
    () => true,
    () => false,
  );
await until(isUp, Boolean);

const isCanvas = part === 'canvas';
/** where he draws, the letter alone is a tool's */
const ANEW = isCanvas ? '⇧a' : 'a';
const home = isCanvas ? 'canvas/map' : basename(job);
const api = `${ url }/api/${ isCanvas ? 'canvases/map' : `jobs/${ home }` }`;
const agent = isCanvas ? 'clio' : 'designer';
const vellum = (args, input = '') =>
  execFileSync(process.execPath, [ 'cli/vellum.ts', ...args ], {
    cwd:      app,
    encoding: 'utf8',
    env:      { ...process.env, VELLUM_JOBS: dirname(job), VELLUM_URL: url },
    input,
    stdio:    'pipe',
  });
const desk = isCanvas ? [ 'canvas', 'map', 'comments' ] : [ 'comments', job ];
if (isCanvas)
  vellum([
    'canvas',
    'map',
    'draw',
    'repo',
    'layout/samples/two-sections.parts',
  ]);
let spot = 0;
/** opened by the agent; gives its number */
const ask = (words, ...flags) => askAs(agent, words, ...flags);
const askAs = (author, words, ...flags) => {
  spot += 40;
  const where = isCanvas ? [ `${ spot },40` ] : [ 'Main', 'Jessica' ];
  const said = vellum([
    ...desk,
    'open',
    '--as',
    author,
    ...flags,
    ...where,
    words,
  ]);

  return Number(/#(\d+) is on/u.exec(said)?.[ 1 ]);
};
const answer = (...lines) =>
  vellum([ ...desk, 'answer', '--as', agent ], lines.join('\n'));
const list = (...numbers) =>
  vellum([ ...desk, '--as', agent, ...numbers.map(String) ]);
const of = async (number) =>
  (await (await fetch(api)).json()).comments.find(
    (one) => one.number === number,
  );
const stands = (number, is) =>
  until(
    () => of(number),
    (one) => one?.asks?.is === is,
  );
const open = async (number) => {
  ab('open', `${ url }/${ home }/comment/${ number }`);
  await until(
    () => row(number),
    (found) => found?.isOpen,
  );
  // what opened a moment ago takes no answer yet
  await rest(500);
};
/** one comment of the list, as he sees it */
const row = (number) =>
  js((one) => {
    const found = document.querySelector(`[data-comment="${ one }"]`);
    const tick = found?.querySelector('[data-tick]');

    return (
      found && {
        hasReplay: found.querySelector('[data-replay]') !== null,
        isOpen:    found.querySelector('textarea') !== null,
        isReplay:  found.querySelector('[data-replay]')?.ariaPressed === 'true',
        isTicked:  tick?.ariaPressed === 'true',
        line:      found.querySelector('textarea')?.value,
        standing:  found.querySelector('[data-standing]')?.textContent,
        text:      found.innerText,
        tick:      tick?.textContent,
      }
    );
  }, number);
const command = (name) =>
  js((pressed) => {
    (document.activeElement ?? document.body).dispatchEvent(
      new KeyboardEvent('keydown', {
        bubbles: true,
        key:     pressed,
        metaKey: true,
      }),
    );
  }, name);
const inLine = () =>
  js(() => document.querySelector('[data-line*="/reply/"]').focus());
const SEND = isCanvas ? 'wake an agent' : 'send …';
const handedOver = async () =>
  (await (await fetch(api)).json()).unsent === 0 ||
  (await (await fetch(api)).json()).unsentComments === 0;

// 6e-2: a plain comment
const plain = ask('The margin is 24 px now.');
await open(plain);
const plainRow = row(plain);
key('Enter');
check(
  'a plain comment has no tick, and Enter goes to its line',
  plainRow.tick === undefined &&
    !plainRow.hasReplay &&
    js(() => document.activeElement?.dataset.line?.includes('/reply/')),
  plainRow,
);

// 6e-1: tick, reload, send, a next round
const first = ask('Shall the name be bigger?', '--pick', 'yes, 20 px');
await open(first);
inLine();
type('only on the phone');
key('Enter');
const now = row(first) ?? {};
check(
  'a tick by Enter shows at once',
  now.standing?.startsWith('ticked') || now.isTicked,
  now,
);
await stands(first, 'ticked');
await open(first);
const back = row(first);
check(
  'his tick and his words are there after a reload',
  back.tick?.startsWith(isCanvas ? 'ticked' : 'ready') &&
    back.line === '' &&
    (await of(first)).words.filter(({ by }) => by === 'dima').length === 1,
  back,
);
await pressButton(SEND);
await until(handedOver, Boolean);
const read = list(first);
check(
  'the agent reads «ticked», what it says yes to, and his words, once',
  read.includes('ticked, yes to «yes, 20 px»: do it, then resolve it') &&
    read.split('only on the phone').length === 2 &&
    read.includes('dima ticked it'),
  read,
);
answer(`#${ first } reply And the colour?`, `#${ first } pick blue`);
await stands(first, 'open');
await open(first);
key(ANEW);
await stands(first, 'replay');
await open(first);
key(ANEW);
const bare = await stands(first, 'open');
check(
  '`a` twice before an agent read it leaves no trace',
  bare.words.length === 3,
  bare,
);
await rest(500);
key(ANEW);
const again = await stands(first, 'replay');
check(
  'a next round stands under the same number, and `a` asks for one more',
  again.asks.pick === 'blue' &&
    again.words.length === 4 &&
    list(first).includes('replay: reply with the next round'),
  again,
);
await pressButton(SEND);
await until(handedOver, Boolean);

// what is not a tick
const second = ask('Is the shadow too strong?', '--ask');
await open(second);
const tickAt = (number = second) =>
  js((one) => {
    const { height, width, x, y } = document
      .querySelector(`[data-comment="${ one }"] [data-tick]`)
      .getBoundingClientRect();

    return [ x + width / 2, y + height / 2 ];
  }, number);
const hold = async (ms) => {
  const [ x, y ] = tickAt();
  ab('mouse', 'move', String(x), String(y));
  ab('mouse', 'down');
  await rest(ms);
  ab('mouse', 'up');
};
await hold(600);
await rest(300);
check(
  'a hold let go late does nothing',
  (await of(second)).words.length === 1,
  await of(second),
);
const bareTick = row(second).tick;
inLine();
type('hm, a little');
const wordedTick = row(second).tick;
check(
  'with nothing proposed the tick reads «yes», and «tick» once he wrote words',
  bareTick === 'yes⏎' && wordedTick === 'tick⏎',
  bareTick,
  wordedTick,
);
js(() => document.activeElement.blur());
await rest(700);
const wasLeft = row(second).standing;
// the bar under both lists of a job, and under the one of a drawing
const barNow = () =>
  js(() => document.querySelector('output:not([data-notices])').innerText);
const goTo = async (path) => {
  js((to) => {
    history.pushState(null, '', to);
    dispatchEvent(new PopStateEvent('popstate'));
  }, path);
  await rest(300);
};
const barsNow = async () => {
  const bars = [ barNow() ];
  if (isCanvas) return bars;
  const path = js(() => location.pathname);
  await goTo(`/${ home }`);
  bars.push(barNow());
  await goTo(path);

  return bars;
};
const barsLeft = await barsNow();
check(
  'the bar names the comment whose words he left with no tick, under the asks too',
  barsLeft.length === (isCanvas ? 1 : 2) &&
    barsLeft.every((bar) =>
      bar.includes(`not ticked: your words on #${ second }`),
    ) &&
    button('sent') === null,
  barsLeft,
);
ab('reload');
await rest(1500);
const left = await of(second);
const inIt = js(
  (one) => document.querySelector(`[data-comment="${ one }"] textarea`)?.value,
  second,
);
check(
  'words left in the line stay there, through a reload, and nobody has them until the tick',
  left.asks.is === 'open' &&
    left.words.length === 1 &&
    wasLeft === 'words, not ticked' &&
    inIt === 'hm, a little' &&
    button(SEND) === null,
  left,
  wasLeft,
  inIt,
);
await hold(1300);
const held = await stands(second, 'ticked');
await until(handedOver, Boolean);
const barAfter = barNow();
check(
  'a hold ticks and sends at once, and the bar says nothing of words left',
  held.asks.is === 'ticked' &&
    (await handedOver()) &&
    !barAfter.includes('not ticked'),
  held,
  barAfter,
);
const his = row(second).text;
check(
  'his words where the agent proposed nothing read «answered», on the page and to the agent',
  /answered/u.test(his) &&
    !his.includes('ticked it') &&
    list(second).includes('dima answered: hm, a little') &&
    list(second).includes('answered: do what his words say'),
  his,
  list(second),
);
await open(second);
press(tickAt());
const undone = await stands(second, 'open');
check(
  'taken back after it was sent, the agent hears of it',
  undone.isUnsent && list(second).includes('dima took his answer back'),
  undone,
);
await open(second);
command('Enter');
await stands(second, 'ticked');
await until(handedOver, Boolean);
check('⌘Enter ticks and sends', await handedOver(), await of(second));
check(
  'ticked again with an empty line, the agent is still told to do what his words say',
  list(second).includes('answered: do what his words say') &&
    !list(second).includes('do it, then'),
  list(second),
);

// more words on one that is ticked, and he goes elsewhere
await open(second);
inLine();
type('and the header');
await rest(200);
js((one) => {
  document.activeElement.blur();
  document.querySelector(`[data-comment="${ one }"] [data-topic]`).click();
}, first);
await until(
  () => row(first),
  (found) => found?.isOpen,
);
await rest(500);
const more1 = row(second).standing;
const offered = js(
  () => document.querySelector('[aria-label="typed and not saved"]') !== null,
);
check(
  'words left on one he ticked stay in its line: nothing offers to save them, and the tick stands',
  more1 === 'words, not ticked' &&
    !offered &&
    (await of(second)).asks.is === 'ticked',
  more1,
  offered,
  await of(second),
);
await open(second);
inLine();
js(() => document.activeElement.select());
ab('press', 'Backspace');
await rest(300);

// it is with the agent already: nothing to send, and nothing red
await open(second);
command('Enter');
await rest(700);
check(
  '⌘Enter on one that is sent already says no error',
  js(() => document.querySelector('[data-unsaved]')) === null,
  js(() => document.querySelector('[data-unsaved]')?.innerText ?? ''),
);

const errorSaid = () =>
  js(() => document.querySelector('[data-unsaved]')?.innerText ?? '');
const others = askAs('clio', 'Is the log too long?', '--ask');
await open(others);
command('Enter');
await stands(others, 'ticked');
await until(handedOver, Boolean);
await open(others);
command('Enter');
await rest(700);
check(
  'the same on one that another agent asked and has not read',
  errorSaid() === '' && (await of(others)).words.length === 2,
  errorSaid(),
  await of(others),
);

// the line, empty again after a replay
const round = ask('Is the grid too wide?', '--pick', 'yes, 8 columns');
await open(round);
key(ANEW);
await stands(round, 'replay');
await open(round);
inLine();
command('Enter');
await until(handedOver, Boolean);
await rest(300);
const wanted = await of(round);
check(
  '⌘Enter in the empty line sends the replay as a replay',
  wanted.asks.is === 'replay' && wanted.words.length === 2 && !wanted.isUnsent,
  wanted,
);

// Enter while a new question lands under his hands
const shifting = ask('Is it too dark?', '--ask');
await open(shifting);
inLine();
type('a bit');
js((one) => {
  const found = document.querySelector(`[data-comment="${ one }"]`);
  const watch = new MutationObserver(() => {
    if (!found.innerText.includes('Or too light?')) return;
    watch.disconnect();
    setTimeout(() => {
      const line = found.querySelector('textarea');
      line.dispatchEvent(
        new KeyboardEvent('keydown', { bubbles: true, key: 'Enter' }),
      );
      window.pressedOn = found.innerText;
    }, 100);
  });
  watch.observe(found, { characterData: true, childList: true, subtree: true });
}, shifting);
answer(`#${ shifting } reply Or too light?`);
const pressedOn = await until(() => js(() => window.pressedOn), Boolean);
await rest(500);
const asideOf = (one) =>
  js(
    (number) =>
      document.querySelector(`[data-comment="${ number }"] [data-aside]`)
        ?.innerText,
    one,
  );
const unread = {
  aside: asideOf(shifting),
  line:  row(shifting).line,
  words: (await of(shifting)).words,
};
check(
  'an agent asks anew under his hands: his half-typed words are set aside in sight, and Enter that moment answers nothing',
  pressedOn?.includes('Or too light?') &&
    unread.aside?.includes('a bit') &&
    unread.line === '' &&
    unread.words.length === 2,
  unread,
);
key('Enter');
const readNow = await stands(shifting, 'ticked');
await open(shifting);
const stillAside = asideOf(shifting);
check(
  'Enter on the empty line answers the new question with none of them, and a reload keeps them',
  readNow.words.at(-1).text === '' &&
    readNow.words.at(-1).mark === 'tick' &&
    stillAside?.includes('a bit') &&
    row(shifting).standing.includes('set aside'),
  readNow.words,
  stillAside,
  row(shifting),
);
await pressButton('put it in the line');
await rest(300);
const isBack = { aside: asideOf(shifting) ?? '', line: row(shifting).line };
key('Enter');
const withThem = await until(
  () => of(shifting),
  ({ words }) => words.at(-1).text === 'a bit',
);
check(
  'one press puts them in the line, and a tick then sends them',
  isBack.line === 'a bit' &&
    isBack.aside === '' &&
    withThem.words.at(-1).mark === 'tick',
  isBack,
  withThem.words,
);

// a key out of a live board is no answer of his
const third = ask('Keep the footer?', '--pick', 'keep it');
await open(third);
js(() => {
  const frame = document.createElement('iframe');
  frame.id = 'probe';
  document.body.append(frame);
  frame.focus();
  frame.contentWindow.focus();
  window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
  window.dispatchEvent(new KeyboardEvent('keydown', { key: 'a' }));
});
await rest(400);
const inFrame = js(() => document.activeElement.id);
check(
  'a key while a board has the focus answers nothing',
  inFrame === 'probe' && (await of(third)).words.length === 1,
  inFrame,
  await of(third),
);

await open(third);
const twice = tickAt(third);
// the second press may land on the next one's «resolve», the moment that stands there
js((next) => {
  new MutationObserver((_, watch) => {
    const found = document.querySelector(
      `[data-comment="${ next }"] [data-resolve]`,
    );
    if (!found) return;
    watch.disconnect();
    window.pressedResolve = true;
    found.click();
  }).observe(document.body, { childList: true, subtree: true });
}, plain);
press(twice);
press(twice);
await stands(third, 'ticked');
await rest(600);
check(
  'a double click ticks one, and takes nothing back',
  (await of(third)).asks.is === 'ticked' &&
    js(() => window.pressedResolve) === true &&
    (await of(plain)).words.length === 1,
  await of(third),
  await of(plain),
);
await open(third);
inLine();
type('and the header');
ab('open', `${ url }/${ home }/comment/${ third }`);
await until(
  () => row(third),
  (found) => found?.isOpen,
);
await rest(500);
key('Enter');
const more = await until(
  () => of(third),
  ({ words }) => words.at(-1).text === 'and the header',
);
check(
  'Enter after a reload ticks with the words the line kept',
  more.asks.is === 'ticked' && more.words.at(-1).text === 'and the header',
  more,
);

// 6e-4: by keys alone, two that ask with a remark between them
list(first, second, third, plain);
answer(...[ first, second, third, plain ].map((one) => `#${ one } resolve done`));
const [ a, remark, b ] = [
  ask('Shall I cut the log?', '--ask'),
  ask('I moved the clock.'),
  ask('Shall I keep the old name?', '--pick', 'keep it'),
];
await open(b);
key('Enter');
await stands(b, 'ticked');
await rest(500);
const next = js(() => location.pathname);
const closed = row(b).text;
key('j');
await rest(500);
if (!js(() => location.pathname).endsWith(`/${ a }`)) key('j');
await rest(500);
key('Enter');
const both = [ await stands(b, 'ticked'), await stands(a, 'ticked') ];
check(
  'two answered by keys alone, and he typed no word',
  both.every(
    ({ asks, words }) => asks.is === 'ticked' && words[ 1 ].text === '',
  ) &&
    (await of(remark)).words.length === 1 &&
    next.endsWith(`/${ remark }`) &&
    closed.includes('you: ticked it'),
  next,
  closed,
  both,
);

// 6e-3: a dead server between the tick and the send, and a second tab
const fourth = ask('Shall I ship it?', '--pick', 'ship it');
await open(fourth);
process.kill(server);
await until(isUp, (is) => !is);
key('Enter');
await rest(300);
const kept = row(fourth);
await pressButton(SEND);
ab('tab', 'new', `${ url }/none`);
server = serve();
await until(isUp, Boolean);
ab('open', `${ url }/${ home }/comment/${ fourth }`);
await stands(fourth, 'ticked');
await until(handedOver, Boolean);
await rest(1500);
const landed = await of(fourth);
check(
  'a tick and a send to a dead server both land, once, also with a second tab',
  kept.standing === 'ticked, not saved yet' &&
    landed.asks.is === 'ticked' &&
    landed.words.length === 2 &&
    (await handedOver()),
  kept,
  landed,
);

// a tick on the round before
// the other tab would send it: a fresh browser has one
ab('close');
list(fourth);
answer(`#${ fourth } reply Shall I tell everybody?`, `#${ fourth } pick tell them`);
await stands(fourth, 'open');
await open(fourth);
ab('network', 'route', '**/comments', '--abort');
inLine();
type('but quietly');
command('Enter');
await rest(300);
answer(`#${ fourth } reply Or wait a day?`, `#${ fourth } pick wait`);
ab('network', 'unroute');
await rest(3000);
const late = await of(fourth);
const told = js(
  () => document.querySelector('[data-unsaved]')?.innerText ?? '',
);
check(
  'a tick pressed on the round before is refused in words, and not pressed again on the new one',
  late.asks.is === 'open' &&
    told.includes('said more since') &&
    told.includes('send what was ready') &&
    !/press (it|them) again/u.test(told) &&
    !late.isUnsent,
  late,
  told,
);
await pressButton('save the words alone');
const alone = await until(
  () => of(fourth),
  ({ words }) => words.at(-1).text === 'but quietly',
);
check(
  'its words can be saved alone, and say yes to nothing',
  alone.asks.is === 'open' &&
    alone.words.at(-1).text === 'but quietly' &&
    alone.words.at(-1).mark === undefined &&
    js(() => document.querySelector('[data-unsaved]')) === null,
  alone,
);

// two agents on one that he opened again
const say = async (...writes) =>
  (
    await fetch(`${ api }/comments`, {
      body:    JSON.stringify({ by: 'dima', writes }),
      headers: { 'content-type': 'application/json' },
      method:  'POST',
    })
  ).json();
const shared = ask('Shall I round it?', '--pick', 'yes');
list(shared);
answer(`#${ shared } resolve done`);
await say(
  {
    comment: shared,
    id:      crypto.randomUUID(),
    kind:    'reply',
    text:    'still sharp',
  },
  {
    comment: shared,
    id:      crypto.randomUUID(),
    kind:    'reply',
    mark:    'tick',
    saw:     2,
    text:    'yes: yes',
  },
);
vellum([ ...desk, 'claim', '--as', 'tilde' ]);
const third3 = vellum([ ...desk, '--as', 'rex', String(shared) ]);
check(
  'a list says who is on a ticked one, and offers no answer that would be refused',
  third3.includes('ticked, yes to «yes»: tilde is on it until') &&
    !third3.includes('answer --as'),
  third3,
);
vellum([ ...desk, 'answer', '--as', 'tilde' ], `#${ shared } resolve done`);

// with no server: a settled one, a tick taken back, a resolve with an Enter behind it
const [ settled, told2, ended ] = [
  ask('Shall I cut the top?', '--ask'),
  ask('Shall I cut the end?', '--pick', 'cut it'),
  ask('Shall I cut the middle?', '--ask'),
];
list(settled, told2, ended);
answer(`#${ settled } resolve done`);
await say({
  comment: told2,
  id:      crypto.randomUUID(),
  kind:    'reply',
  mark:    'tick',
  saw:     1,
  text:    'yes: cut it',
});
await say({
  comment: remark,
  id:      crypto.randomUUID(),
  kind:    'resolve',
  saw:     1,
  text:    '',
});
await fetch(`${ api }/send`, {
  body:    JSON.stringify({ key: crypto.randomUUID() }),
  headers: { 'content-type': 'application/json' },
  method:  'POST',
});
list(told2);
await open(settled);
process.kill(server);
await until(isUp, (is) => !is);
inLine();
type('it is still long');
key('Enter');
await rest(400);
const sendable = button(SEND) !== null;
const walkTo = async (number) => {
  js((path) => {
    history.pushState(null, '', path);
    dispatchEvent(new PopStateEvent('popstate'));
  }, `/${ home }/comment/${ number }`);
  await rest(700);
};
await walkTo(told2);
press(tickAt(told2));
await rest(400);
const taken = row(told2);
await walkTo(ended);
key(isCanvas ? '⇧r' : 'r');
await rest(500);
await walkTo(ended);
key('Enter');
await rest(400);
server = serve();
await until(isUp, Boolean);
const end = await until(
  () => of(ended),
  ({ state }) => state === 'resolved',
);
await stands(told2, 'open');
await rest(1500);
check(
  'with no server: words on a settled one can be sent, a tick taken back shows no words he never typed, and Enter behind a resolve ticks nothing',
  sendable &&
    !taken.text.includes('I take that back') &&
    taken.standing?.includes('not saved yet') &&
    end.state === 'resolved' &&
    end.words.length === 2 &&
    errorSaid() === '',
  sendable,
  taken,
  end,
  errorSaid(),
);

// a job with no open question opens by itself on its first comment
if (!isCanvas) {
  const file = join(job, 'asks.json');
  writeFileSync(
    file,
    JSON.stringify({ ...JSON.parse(readFileSync(file, 'utf8')), asks: [] }),
  );
  const waits = ask('Shall I start?', '--ask');
  ab('open', `${ url }/`);
  const jobLink = await until(
    () =>
      js((path) => {
        const found = document.querySelector(`a[href="/${ path }"]`);
        if (!found) return null;
        const watch = new MutationObserver(() => {
          if (!document.querySelector('[data-comment] [data-tick]')) return;
          watch.disconnect();
          setTimeout(() => {
            window.dispatchEvent(
              new KeyboardEvent('keydown', { key: 'Enter' }),
            );
            window.pressedOn = location.pathname;
          }, 50);
        });
        watch.observe(document.body, { childList: true, subtree: true });
        found.click();

        return true;
      }, home),
    Boolean,
  );
  const at = await until(() => js(() => window.pressedOn), Boolean);
  await rest(500);
  const opened = Number(at?.split('/').at(-1));
  check(
    'Enter as a job opens by itself on a comment that asks answers nothing',
    jobLink && opened > 0 && (await of(opened)).asks?.is === 'open',
    at,
    waits,
    await of(opened),
  );
}

tally(`asking, ${ part }`);
