// comments.mjs talk|boards <port> <job> <pid> <session> — comments both ways, by real presses and the real command, one
// `✅` or `🐞` line a check. talk: twenty comments, the batch, the handover, words taken back. boards: forty on one board,
// an element that goes and comes back, a server that is down: it stops <pid> and starts one, whose pid it prints.
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';

const [ part, port, job, pid, session ] = process.argv.slice(2);
if (!([ 'talk', 'boards' ].includes(part) && port && job && pid && session)) {
  console.error('comments: talk|boards <port> <job> <pid> <session>');
  process.exit(2);
}
const app = join(import.meta.dirname, '../../../..');
const url = `http://localhost:${ port }`;
const page = `${ url }/${ basename(job) }`;

const browser = 'agent-browser';
const ab = (...args) =>
  execFileSync(browser, [ '--session', session, ...args ], {
    encoding: 'utf8',
  }).trim();
const js = (read, ...given) => {
  const input = `(() => JSON.stringify((${ read })(...${ JSON.stringify(given) }) ?? null))()`;
  const said = execFileSync(
    browser,
    [ '--session', session, 'eval', '--stdin' ],
    { encoding: 'utf8', input },
  );
  const value = JSON.parse(said);

  return typeof value === 'string' ? JSON.parse(value) : value;
};
const rest = (ms) =>
  new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
/** the value once it is as wanted, or the last one after 5 s */
const until = async (read, isWanted) => {
  for (let tries = 0; tries < 25; tries += 1) {
    const value = await read();
    if (isWanted(value)) return value;
    await rest(200);
  }

  return read();
};
const view = async () =>
  (await fetch(`${ url }/api/jobs/${ basename(job) }`)).json();
const post = async (call, body) =>
  (
    await fetch(`${ url }/api/jobs/${ basename(job) }/${ call }`, {
      body:    JSON.stringify(body),
      headers: { 'content-type': 'application/json' },
      method:  'POST',
    })
  ).json();
const vellum = (input, ...args) => {
  const { status, stderr, stdout } = spawnSync(
    'node',
    [ 'cli/vellum.ts', ...args ],
    { cwd: app, encoding: 'utf8', input },
  );

  return { code: status, said: stdout + stderr };
};
const answers = (by, ...lines) =>
  vellum(`${ lines.join('\n') }\n`, 'comments', job, 'answer', '--as', by);
const lines = () =>
  readFileSync(join(job, 'replies/comments.jsonl'), 'utf8').trim().split('\n');
/** `vellum wait` runs beside the checks, and this is what it printed */
const waiting = () => {
  const child = spawn('node', [ 'cli/vellum.ts', 'wait', job ], { cwd: app });
  let said = '';
  child.stdout.on('data', (part) => {
    said += part;
  });

  // SIGKILL: a frozen one never reads a softer signal
  const stop = () => child.kill('SIGKILL');
  process.once('exit', stop);

  return {
    freeze: () => child.kill('SIGSTOP'),
    said:   () => said,
    stop,
  };
};

const press = ([ x, y ]) => {
  ab('mouse', 'move', String(x), String(y));
  ab('mouse', 'down');
  ab('mouse', 'up');
};
const button = (words) =>
  js((text) => {
    const found = [ ...document.querySelectorAll('button') ].find(
      (one) => one.innerText.trim() === text && !one.disabled,
    );
    if (!found) return null;
    const { height, width, x, y } = found.getBoundingClientRect();

    return [ x + width / 2, y + height / 2 ];
  }, words);
const pressButton = async (words) => {
  const at = await until(
    () => button(words),
    (found) => found !== null,
  );
  if (at) press(at);

  return at !== null;
};
const key = (name) =>
  js((pressed) => {
    (document.activeElement ?? document.body).dispatchEvent(
      new KeyboardEvent('keydown', { bubbles: true, key: pressed }),
    );
  }, name);
const type = (words) => ab('keyboard', 'type', words);
const go = async (path, ready) => {
  ab('open', `${ page }${ path }`);
  ab('wait', ready);
  await rest(1200);
};
const openComment = (number) => go(`/comment/${ number }`, '[data-line]');
const groups = () =>
  js(() =>
    [ ...document.querySelectorAll('aside h2') ].map((title) =>
      title.innerText.replace(/\s+/g, ' '),
    ),
  );
const panel = () => js(() => document.querySelector('aside').innerText);
const bubbles = () =>
  js(() =>
    Object.fromEntries(
      [ ...document.querySelectorAll('[data-bubble]') ].map((one) => {
        const { height, width, x, y } = one.getBoundingClientRect();
        const at = [ x + width / 2, y + height / 2 ];

        return [
          one.dataset.bubble,
          { at, isFree: document.elementFromPoint(...at) === one },
        ];
      }),
    ),
  );
const isOpenLine = (path) =>
  js(
    (wanted) =>
      location.pathname === wanted && !!document.querySelector('[data-line]'),
    path,
  );

const find = async (number) =>
  (await view()).comments.find((one) => one.number === number);

let fails = 0;
let checks = 0;
const check = (name, isRight, ...seen) => {
  checks += 1;
  if (!isRight) fails += 1;
  console.log(
    isRight
      ? `✅ ${ name }`
      : `🐞 ${ name } — ${ JSON.stringify(seen).slice(0, 600) }`,
  );
};

ab('set', 'viewport', '1440', '900');

const talk = async () => {
  // line 7: 20 comments by hand, on 20 elements of four boards
  const BOARDS = [ 'Main', 'admin-900', 'stats-cut', 'admin-settings' ];
  const placed = [];

  for (const board of BOARDS) {
    await go(`/board/${ board }`, 'iframe');
    key('c');
    const spots = js((name) => {
      const frame = document.querySelector(`[data-board="${ name }"] iframe`);
      const at = frame.getBoundingClientRect();
      const scale = at.width / frame.offsetWidth;
      const inside = frame.contentDocument;

      return [
        ...inside.querySelectorAll('button,h1,h2,h3,p,span,a,div'),
      ].flatMap((element) => {
        const { height, width, x, y } = element.getBoundingClientRect();
        const middle = [ x + width / 2, y + height / 2 ];
        const spot = [ at.x + middle[ 0 ] * scale, at.y + middle[ 1 ] * scale ];
        const isInView =
          spot[ 0 ] > 5 &&
          spot[ 1 ] > 60 &&
          spot[ 0 ] < innerWidth - 420 &&
          spot[ 1 ] < innerHeight - 160;

        return width > 12 &&
          height > 10 &&
          element.textContent.trim() &&
          isInView &&
          inside.elementFromPoint(...middle) === element
          ? [ spot ]
          : [];
      });
    }, board);

    for (let one = 0; one < 5; one += 1) {
      const spot = spots[ Math.floor((one * spots.length) / 5) ];
      const words = `${ board } ${ one }`;
      ab('mouse', 'move', ...spot.map(String));
      await rest(120);
      const ring = js(() => {
        const { width, x, y } = document
          .querySelector('[data-ring="pointed"]')
          .getBoundingClientRect();

        return [ x + width, y ];
      });
      ab('mouse', 'down');
      ab('mouse', 'up');
      await rest(80);
      type(words);
      // Enter saves one, the click on the next element saves the other
      if (one % 2 === 0) ab('press', 'Enter');
      placed.push({ board, ring, words });
    }
    js(() => document.activeElement.blur());
    await rest(400);
  }
  const { comments } = await until(view, (now) => now.comments.length === 20);
  const numberOf = (words) =>
    comments.find((one) => one.words[ 0 ].text === words)?.number;
  const lost = [];

  for (const board of BOARDS) {
    await go(`/board/${ board }`, '[data-bubble]');
    const drawn = bubbles();

    for (const one of placed.filter((each) => each.board === board)) {
      const at = drawn[ numberOf(one.words) ]?.at;
      const away = at && Math.hypot(at[ 0 ] - one.ring[ 0 ], at[ 1 ] - one.ring[ 1 ]);
      if (!(away < 45)) lost.push([ one.words, away, one.ring, at ]);
    }
  }
  const listed = vellum('', 'comments', job, '--as', 'clio');
  check(
    '7 twenty comments by hand on four boards: after a reload each bubble sits on the element that was framed',
    comments.length === 20 && lost.length === 0,
    comments.length,
    lost,
  );
  check(
    '7 the command lists the same twenty, each with its element by name',
    listed.said.match(/^#\d+ on .+: .+$/gm)?.length === 20,
    listed.said.split('\n').filter((line) => /^#(?!\d+ on .+: .+$)/.test(line)),
  );

  // line 8 and 10c: a batch of twenty while he looks at the list
  await go('/comments', '[data-comment]');
  const claimed = vellum('', 'comments', job, 'claim', '--as', 'clio');
  const second = vellum('', 'comments', job, 'claim', '--as', 'designer');
  const isShown = await until(panel, (said) => said.includes('clio is on it'));
  const batch = comments.map(({ number }, index) =>
    index < 2
      ? `#${ number } reply which one, ${ number }?`
      : `#${ number } resolve done ${ number }`,
  );
  const first = answers('clio', ...batch);
  const after = lines().length;
  const again = answers('clio', ...batch);
  check(
    '8 a batch: twenty claimed, none left for a second agent, 18 resolved and 2 asked in one call; the same call again adds no line',
    claimed.said.startsWith('20 comments are yours') &&
      isShown.includes('clio is on it') &&
      second.said.includes('no comment waits') &&
      first.code === 0 &&
      again.code === 0 &&
      lines().length === after,
    claimed.said.slice(0, 80),
    second,
    first,
    again,
    [ after, lines().length ],
  );
  const [ asked ] = comments.map(({ number }) => number);
  const done = comments.slice(2).map(({ number }) => number);
  const seen = await until(groups, (now) => now[ 1 ] === 'resolved, new 18');
  const read = panel();
  check(
    '10c no reload: «needs you 2» stands first, then «resolved, new 18» with the replies, and nothing counts as not sent',
    seen[ 0 ] === 'needs you 2' &&
      seen[ 1 ] === 'resolved, new 18' &&
      read.includes(`which one, ${ asked }?`) &&
      read.includes(`done ${ done.at(-1) }`) &&
      !read.includes('not sent'),
    seen,
    read.slice(-200),
  );
  await openComment(done[ 0 ]);
  const whileOpen = groups()[ 1 ];
  const hasRing = js(
    (number) => !!document.querySelector(`[data-ring="${ number }"]`),
    done[ 0 ],
  );
  key('j');
  const left = await until(groups, (now) => now[ 1 ] === 'resolved, new 17');
  await pressButton('seen all');
  const all = await until(groups, (now) => now.length === 1);
  ab('reload');
  ab('wait', '[data-comment]');
  await rest(1500);
  check(
    '10c opened by its link it is framed; left, it alone is hidden; «seen all» hides the rest, and a reload brings none back',
    whileOpen === 'resolved, new 18' &&
      hasRing &&
      left[ 1 ] === 'resolved, new 17' &&
      all.length === 1 &&
      groups().join() === 'needs you 2',
    whileOpen,
    hasRing,
    left,
    all,
    groups(),
  );

  // lines 10 and 10b: his words ride with the picks, whole and once
  let wait = waiting();
  await rest(700);
  await openComment(asked);
  ab('focus', '[data-line]');
  type('the left one');
  ab('press', 'Enter');
  await until(view, ({ comments: some }) =>
    some.some(({ words }) => words.at(-1).text === 'the left one'),
  );
  await openComment(done[ 1 ]);
  ab('focus', '[data-line]');
  type('not yet');
  // leaving the line by a link saves it
  js(() =>
    [ ...document.querySelectorAll('nav a') ]
      .find((link) => link.innerText.startsWith('asks'))
      .click(),
  );
  let now = await until(view, ({ unsentComments }) => unsentComments === 2);
  const reopened = now.comments.find(({ number }) => number === done[ 1 ]);
  vellum('', 'comments', job, '--as', 'clio');
  const { unsentComments } = await view();
  await post('answer', {
    id:      'ask-1',
    isReady: true,
    note:    'with a warm grey',
    pick:    0,
  });
  await go('/ask/2', 'aside');
  const isTold = panel().includes('2 comments not sent');
  await pressButton('send all');
  let said = await until(wait.said, (text) => text.includes('not yet'));
  await rest(600);
  said = wait.said();
  check(
    "10 one press, one block: the pick, its note and both comments whole, with the agent's words before his",
    isTold &&
      said.match(/handed over/g)?.length === 1 &&
      [
        'with a warm grey',
        'keep the dark footer',
        `which one, ${ asked }?`,
        'the left one',
        `done ${ done[ 1 ] }`,
        'not yet',
      ].every((words) => said.includes(words)),
    isTold,
    said,
  );
  check(
    '10b an answer on a resolved one opens it again; an agent that lists them sends nothing; 17 resolved by clio go in one line',
    reopened.state === 'open' &&
      unsentComments === 2 &&
      said.match(/^resolved by clio.*$/gm)?.length === 1,
    reopened.state,
    unsentComments,
    said.match(/^resolved by.*$/gm),
  );
  wait.stop();
  wait = waiting();
  await rest(1200);
  const open = vellum('', 'comments', job, '--as', 'designer').said;
  check(
    '10b a second `wait` prints nothing, and the list still has all that is open',
    wait.said() === '' &&
      open.includes('the left one') &&
      open.includes('not yet'),
    wait.said(),
    open,
  );
  // an agent's own comment, resolved by him, sent alone
  const byAgent = () =>
    vellum(
      '',
      'comments',
      job,
      'open',
      '--as',
      'designer',
      'Main',
      'Jessica',
      'is this the right voice?',
    );
  byAgent();
  byAgent();
  now = await until(view, ({ comments: some }) => some.length === 21);
  const { number: theirs } = now.comments.at(-1);
  await openComment(theirs);
  ab('focus', '[data-line]');
  type('yes it is');
  await pressButton('resolve');
  now = await until(view, ({ unsentComments: count }) => count === 1);
  await pressButton('send all');
  said = await until(wait.said, (text) => text.includes('yes it is'));
  check(
    '10b a comment an agent left, twice the same call, is there once; he resolves it with his words, and it goes alone',
    now.comments.length === 21 &&
      now.unsentComments === 1 &&
      now.comments.at(-1).state === 'resolved' &&
      now.comments.at(-1).words.length === 2 &&
      said.includes('yes it is') &&
      !said.includes('the left one'),
    now.comments.length,
    now.comments.at(-1).words,
    now.unsentComments,
    said,
  );

  // the `wait` that printed it hangs, he says more, and a new `wait` tells both handovers
  // it says «delivered» after it printed
  await rest(600);
  wait.freeze();
  await post('comments', {
    by:     'dima',
    writes: [
      { comment: theirs, id: randomUUID(), kind: 'reply', text: 'once more' },
    ],
  });
  await post('send', {});
  const later = waiting();
  said = await until(later.said, (text) => text.includes('once more'));
  check(
    '10b a comment two handovers took is printed once, by a new `wait` beside one that hangs too',
    said.includes('printed before, by another wait') &&
      said.split('yes it is').length === 2 &&
      said.split('once more').length === 2,
    said,
  );
  later.stop();
  wait.stop();
  await post('comments', {
    by:     'dima',
    writes: [{ comment: theirs, id: randomUUID(), kind: 'resolve', text: '' }],
  });

  byAgent();
  now = await view();
  check(
    'the same words on the same element, once he resolved the first, are a new comment',
    now.comments.length === 22 && now.comments.at(-1).state === 'open',
    now.comments.length,
  );

  // an agent resolves the one he is typing in
  const { number: busy } = now.comments.at(-1);
  await openComment(busy);
  ab('focus', '[data-line]');
  answers('clio', `#${ busy } resolve done`);
  await until(panel, (text) => text.includes('clio resolved it'));
  await rest(300);
  type('wait, not that one');
  ab('press', 'Enter');
  const kept = await until(
    () => find(busy),
    ({ words }) => words.at(-1).by === 'dima',
  );
  check(
    'an agent resolves a comment while he is in its line: the line stays under his hands, and his words go whole, once',
    kept.words.map(({ text }) => text).join('|') ===
      'is this the right voice?|done|wait, not that one',
    kept.words,
  );

  const { address, board } = comments[ 0 ];
  const add = async (text) => {
    const [{ comment }] = await post('comments', {
      by:     'dima',
      writes: [{ address, board, id: randomUUID(), kind: 'open', text }],
    });

    return comment;
  };

  // an agent reads the one he is putting in other words
  const read1 = await add('make it rde');
  await openComment(read1);
  await pressButton('reword');
  await rest(200);
  js(() => document.activeElement.select());
  type('make it ');
  vellum('', 'comments', job, '--as', 'clio', String(read1));
  await until(panel, (text) => text.includes('an agent has read it'));
  await rest(300);
  type('red');
  ab('press', 'Enter');
  const under = await until(
    () => find(read1),
    ({ words }) => words.length > 1,
  );
  check(
    'an agent reads a comment while he puts it in other words: the line stays, and they go under it as his answer, whole',
    under.words.map(({ kind, text }) => `${ kind } ${ text }`).join('|') ===
      'open make it rde|reply make it red',
    under.words,
  );

  // line 10d: reword and take back
  const fresh = await add('make it rde');
  await openComment(fresh);
  await pressButton('reword');
  await rest(200);
  js(() => document.activeElement.select());
  type('make it red');
  ab('press', 'Enter');
  const reworded = await until(
    () => find(fresh),
    (one) => one.words[ 0 ].text === 'make it red',
  );
  const before = lines().length;
  const theyRead = vellum(
    '',
    'comments',
    job,
    '--as',
    'clio',
    String(fresh),
  ).said;
  await until(
    () => button('reword'),
    (at) => at === null,
  );
  const canReword = button('reword') !== null;
  await pressButton('take back');
  await until(
    () => find(fresh),
    (one) => !one,
  );
  const late = answers('clio', `#${ fresh } reply on it`);
  const told = vellum('', 'comments', job, '--as', 'clio').said;
  check(
    '10d reworded before anyone read it, the agent gets the new words alone; read, it can only be taken back; a late answer and the list say so',
    reworded.words.length === 1 &&
      theyRead.includes('make it red') &&
      !theyRead.includes('rde') &&
      !canReword &&
      late.code === 1 &&
      late.said.includes('dima took it back') &&
      told.includes('taken back') &&
      lines().length > before &&
      lines().some((line) => line.includes('make it rde')),
    reworded.words,
    theyRead,
    canReword,
    late,
    told,
  );
};

const onBoards = async () => {
  // line 10f and 9: forty on one board, three on one element, one click each
  const file = 'admin-900.dc.html';
  const path = join(job, 'boards', file);
  const html = readFileSync(path, 'utf8');
  const { addressOf, partsIn } = await import(join(app, 'wire/index.ts')).then(
    async (wire) => ({
      addressOf: wire.addressOf,
      partsIn:   (await import(join(app, 'wire/parts.ts'))).partsIn,
    }),
  );
  const { readMarkup } = await import(join(app, 'server/numbers/markup.ts'));
  const small = partsIn(readMarkup(html).body).filter(
    ({ children, text }) =>
      text.trim() && children.length === 0 && text.length < 60,
  );
  const [ , , three ] = small;
  const picks = [
    three,
    three,
    ...Array.from(
      { length: 38 },
      (_, index) => small[ Math.floor((index * small.length) / 38) ],
    ),
  ];
  const numbers = (
    await post('comments', {
      by:     'dima',
      writes: picks.map((part, index) => ({
        address: addressOf(part),
        board:   file,
        id:      randomUUID(),
        kind:    'open',
        text:    `forty ${ index }`,
      })),
    })
  ).map(({ comment }) => comment);
  await go('/board/admin-900', '[data-bubble]');
  // off the place a link frames, so a click that moves the view shows
  ab('mouse', 'move', '500', '400');
  ab('mouse', 'wheel', '60');
  await rest(500);
  const viewAt = () =>
    js(
      () =>
        document.querySelector('.react-transform-component').style.transform,
    );
  const still = viewAt();
  const drawn = Object.entries(bubbles()).filter(
    // the board runs past the screen's lower edge
    ([ number, { at }]) => numbers.includes(Number(number)) && at[ 1 ] < 885,
  );
  const missed = [];

  for (const [ number, { at }] of drawn) {
    press(at);
    await rest(100);
    if (!isOpenLine(`/${ basename(job) }/comment/${ number }`)) missed.push(number);
  }
  check(
    `10f forty on one board: ${ drawn.length } bubbles in view, three on one element, each free of the others and open by one click with the view unmoved; the rest open from the list`,
    drawn.length > 20 &&
      drawn.every(([ , { isFree }]) => isFree) &&
      missed.length === 0 &&
      viewAt() === still &&
      js(
        (all) =>
          all.every((one) =>
            document.querySelector(`[data-comment="${ one }"] a`),
          ),
        numbers,
      ),
    drawn.filter(([ , { isFree }]) => !isFree),
    missed,
    [ still, viewAt() ],
  );
  const [ twin ] = numbers;
  writeFileSync(
    path,
    html.replaceAll(
      /<([a-z0-9]+)([^>]*)>([^<]*)<\/\1>/g,
      (tag, _name, _marks, text) =>
        text.trim() === three.text.trim() ? '' : tag,
    ),
  );
  await rest(1000);
  await openComment(twin);
  const standing = () =>
    js(
      (number) => ({
        bubble: !!document.querySelector(`[data-bubble="${ number }"]`),
        moved:  /\bmoved\b/.test(
          document.querySelector(`[data-comment="${ number }"]`).innerText,
        ),
        ring: !!document.querySelector('[data-ring]'),
      }),
      twin,
    );
  const gone = await until(standing, ({ moved }) => moved);
  writeFileSync(path, html);
  const back = await until(standing, ({ bubble, moved }) => bubble && !moved);
  check(
    '9 its element gone from the board, a comment reads «moved» and sits on no other; the element back, it is back on it',
    gone.moved && !gone.bubble && !gone.ring && back.bubble && !back.moved,
    gone,
    back,
  );

  // words typed to a server that is down
  process.kill(Number(pid));
  await rest(500);
  const move = (to) =>
    js(
      (path) => {
        history.pushState(null, '', path);
        dispatchEvent(new PopStateEvent('popstate'));
      },
      `/${ basename(job) }${ to }`,
    );
  // a tick stands in front of it in the queue
  move('/ask/1');
  await rest(300);
  key('Enter');
  await rest(300);
  move(`/comment/${ twin }`);
  await rest(300);
  ab('focus', '[data-line]');
  type('said to nobody');
  ab('press', 'Enter');
  await until(panel, (text) => text.includes('once the server is back'));
  const isSaid =
    panel().includes('once the server is back') &&
    panel().includes('said to nobody');
  // away and back: they are still on their way, so nothing offers to throw them away
  js(() => {
    history.pushState(null, '', '/');
    dispatchEvent(new PopStateEvent('popstate'));
  });
  await rest(300);
  move(`/comment/${ twin }`);
  await rest(500);
  const isStillGoing =
    panel().includes('said to nobody') && !panel().includes('throw away');
  ab('focus', '[data-line]');
  type('and one more');
  const child = spawn('node', [ 'server/main.ts' ], {
    cwd:      app,
    detached: true,
    env:      { ...process.env, PORT: port, VELLUM_JOBS: dirname(job) },
    stdio:    'ignore',
  });
  child.unref();
  await rest(1000);
  const landed = await until(
    () => find(twin),
    ({ words }) => words.some(({ text }) => text === 'said to nobody'),
  );
  check(
    'an answer typed while the server is down, behind a tick: the page says so, and both land by themselves, once',
    isSaid &&
      isStillGoing &&
      (await view()).asks[ 0 ].state !== 'open' &&
      landed.words.filter(({ text }) => text === 'said to nobody').length === 1,
    [ isSaid, isStillGoing ],
    landed.words,
  );
  // the line goes with its page, and he comes back to the asks
  ab('open', 'about:blank');
  await go('/ask/1', 'aside');
  const isNoted = panel().includes('words on a comment are not saved yet');
  js(() =>
    [ ...document.querySelectorAll('aside a') ]
      .find((link) => link.innerText.startsWith('words on'))
      ?.click(),
  );
  await rest(300);
  const isListed = panel().includes('and one more');
  await pressButton('save');
  const saved = await until(
    () => find(twin),
    ({ words }) => words.some(({ text }) => text === 'and one more'),
  );
  await rest(400);
  check(
    'words in a line whose page went away: said beside the asks, listed whole, saved once by one press',
    isNoted &&
      isListed &&
      saved.words.filter(({ text }) => text === 'and one more').length === 1 &&
      saved.words.filter(({ text }) => text === 'said to nobody').length ===
        1 &&
      !panel().includes('not saved yet'),
    isNoted,
    isListed,
    saved.words,
  );
  console.log(`the server runs again, pid=${ child.pid }`);
};

await (part === 'talk' ? talk() : onBoards());
ab('close');
console.log(`comments, ${ part }: ${ checks - fails } ✅ · ${ fails } 🐞`);
process.exit(fails > 0 ? 1 : 0);
