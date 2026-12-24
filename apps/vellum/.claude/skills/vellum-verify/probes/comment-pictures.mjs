// comment-pictures.mjs line|lost|late <port> <job> <pid> <session> — the pictures he adds to his words, one `✅` or `🐞` line a check.
// line: a full browser, dropped by chrome's own drag, pasted, taken out, refused, beside the line, reloaded, saved, read by an
// agent. lost: a dead server, one killed in the middle of a picture, two tabs. late: a tick, a send and a reload right behind a
// drop, and pictures that never get there. lost and late stop <pid>
// and start servers of their own, and print the last pid.
import { spawnSync } from 'node:child_process';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import {
  chmodSync,
  existsSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from 'node:fs';
import { connect } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { app, drive, PNG } from './drive.mjs';

const [ part, port, job, pid, session ] = process.argv.slice(2);
if (!(
  [ 'line', 'lost', 'late' ].includes(part) &&
  port &&
  job &&
  pid &&
  session
)) {
  console.error(
    'comment-pictures: line|lost|late <port> <job> <pid> <session>',
  );
  process.exit(2);
}
const {
  ab,
  check,
  inBoard,
  js,
  key,
  page,
  paste,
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

const files = mkdtempSync(join(tmpdir(), 'vellum-added-'));
const made = (name, bytes) => {
  writeFileSync(join(files, name), bytes);

  return join(files, name);
};
const MB = 1024 * 1024;
const picture = (name, size = 0) =>
  // a real picture, and as many bytes behind it as wanted
  made(name, Buffer.concat([ PNG, randomBytes(size + 4) ]));
const sum = (path) =>
  createHash('sha256').update(readFileSync(path)).digest('hex');

/** chrome's own protocol: a script can't drag a file from outside the page */
const chrome = async (call, params) => {
  const url = ab('get', 'cdp-url');
  const pages = await (
    await fetch(`http://127.0.0.1:${ new URL(url).port }/json`)
  ).json();
  const here = js(() => location.href);
  const { webSocketDebuggerUrl } = pages.find(
    (one) => one.type === 'page' && one.url === here,
  );
  const socket = new WebSocket(webSocketDebuggerUrl);
  await new Promise((resolve) => {
    socket.addEventListener('open', resolve);
  });
  let id = 0;
  const send = (method, given) =>
    new Promise((resolve) => {
      id += 1;
      const mine = id;
      const hear = ({ data }) => {
        const said = JSON.parse(data);
        if (said.id !== mine) return;
        socket.removeEventListener('message', hear);
        resolve(said.result ?? said.error);
      };
      socket.addEventListener('message', hear);
      socket.send(JSON.stringify({ id: mine, method, params: given }));
    });
  try {
    return await call(send, params);
  } finally {
    socket.close();
  }
};
/** he drags them there and, unless `isHeld`, lets go; `quota`: all the bytes this browser may keep, for as long as the call is open */
const drag = (paths, [ x, y ], { isHeld = false, quota } = {}) =>
  chrome(async (send) => {
    const data = { dragOperationsMask: 1, files: paths, items: [] };
    if (quota !== undefined)
      await send('Storage.overrideQuotaForOrigin', {
        origin:    new URL(page).origin,
        quotaSize: quota,
      });

    for (const kind of [
      'dragEnter',
      'dragOver',
      'dragOver',
      ...(isHeld ? [] : [ 'drop' ]),
    ])
      await send('Input.dispatchDragEvent', { data, type: kind, x, y });
    if (quota !== undefined) await rest(1500);
  });
const lineAt = () =>
  js(() => {
    const line = [ ...document.querySelectorAll('[data-line]') ].at(-1);
    const { height, width, x, y } = line.getBoundingClientRect();

    return [ x + width / 2, y + height / 2 ];
  });
/** the line as he sees it: its words, its pictures that are drawn, what is refused */
const line = () =>
  js(() => {
    const field = [ ...document.querySelectorAll('[data-line]') ].at(-1);
    if (!field) return null;
    const box = field.parentElement;
    const drawn = [ ...box.querySelectorAll('[data-picture] img') ].filter(
      ({ naturalWidth }) => naturalWidth > 0,
    );

    return {
      isFocused: document.activeElement === field,
      pictures:  drawn.length,
      refused:   box.querySelector('[role=alert]')?.innerText ?? '',
      words:     field.value,
    };
  });
const withPictures = (count) => until(line, (now) => now?.pictures === count);
const wordsOf = async (number) =>
  (await view()).comments.find((one) => one.number === number)?.words ?? [];
const lastOf = async (number, isWanted) =>
  until(async () => (await wordsOf(number)).at(-1), isWanted);
const folder = join(job, 'replies/pictures');
const onDisk = () => (existsSync(folder) ? readdirSync(folder).toSorted() : []);
const ask = async (text) => {
  const [{ comment }] = await write('comments', {
    by:     'designer',
    writes: [
      {
        board: (await view()).asks[ 0 ].board,
        id:    randomUUID(),
        kind:  'open at pin',
        pin:   'ask-1',
        text,
      },
    ],
  });

  return comment;
};
const open = (number, wide = '1440') => {
  ab('set', 'viewport', wide, '900');
  ab('open', `${ page }/comment/${ number }`);
  ab('wait', '[data-line]');
};
const enter = () => ab('press', 'Enter');
const tabs = () => {
  const { data, tabs: bare } = JSON.parse(ab('tab', 'list', '--json'));

  return (data?.tabs ?? bare).map(({ tabId }) => tabId);
};

if (part === 'line') {
  // before any other: chrome gives a store that was used once more room than it says
  open(await ask('Is there room?'));
  press(await lineAt());
  type('no room');
  await drag([ picture('large.png', 15 * MB) ], await lineAt(), { quota: 1 });
  const full = await until(line, (now) => now.refused !== '');
  check(
    'a browser with no room says so, shows no picture it could lose, and his words stay',
    full.refused.includes('large.png is not added: the browser has no room') &&
      full.pictures === 0 &&
      full.words === 'no room',
    full,
  );

  const first = await ask('Which one do you mean?');
  open(first);
  press(await lineAt());
  type('these two');
  const one = picture('one.png');
  const two = picture('two.png');
  await drag([ one ], [ 700, 500 ], { isHeld: true });
  const isShown = await until(
    () => js(() => document.body.innerText.includes('drop your picture here')),
    Boolean,
  );
  await drag([ one, two ], await lineAt());
  await withPictures(2);
  paste('', 'image.png');
  const three = await withPictures(3);
  check(
    'two pictures dropped and one pasted stand small in the line, beside his words, and it says where to drop while he holds them',
    isShown &&
      three.pictures === 3 &&
      three.words === 'these two' &&
      three.isFocused,
    isShown,
    three,
  );

  press(
    js(() => {
      const { height, width, x, y } = document
        .querySelectorAll('[aria-label^="take out"]')[ 1 ]
        .getBoundingClientRect();

      return [ x + width / 2, y + height / 2 ];
    }),
  );
  const after = await withPictures(2);
  check(
    'one is taken out again: the line keeps its words and the focus, and nothing is saved by it',
    after.pictures === 2 &&
      after.isFocused &&
      after.words === 'these two' &&
      (await wordsOf(first)).length === 1,
    after,
  );

  const notes = made('notes.pdf', 'this is no picture');
  const huge = picture('huge.png', 20 * MB);
  await drag([ notes, huge ], await lineAt());
  const refused = await until(line, (now) => now.refused.includes('huge'));
  check(
    'a file that is no picture and one over 20 MB are refused by name and reason, and all he had stays',
    refused.refused.includes('notes.pdf is not added: it is no png') &&
      refused.refused.includes('huge.png is not added: it has 21 MB') &&
      refused.pictures === 2 &&
      refused.words === 'these two',
    refused,
  );

  // chrome opens a file nobody takes in a tab of its own, or in this one
  const tabsBefore = ab('tab');
  await drag([ one ], [ 500, 450 ]);
  await rest(400);
  const beside = line();
  check(
    'a drop beside the line does nothing: the page stays, and so does the line',
    beside?.pictures === 2 &&
      beside.words === 'these two' &&
      ab('tab') === tabsBefore,
    beside,
    ab('tab'),
    js(() => location.href),
  );

  paste('plain words', 'image.png');
  await rest(300);
  paste('image.png', 'image.png');
  const pasted = await withPictures(3);
  check(
    'words copied with a picture of themselves are pasted as words, a file copied in the Finder as a picture',
    pasted.pictures === 3,
    pasted,
  );
  js(() =>
    [ ...document.querySelectorAll('[aria-label^="take out"]') ].at(-1).click(),
  );
  await withPictures(2);

  js(() => {
    // what chrome says when another window comes to the front: the field stays the page's own
    document.activeElement.dispatchEvent(
      new FocusEvent('focusout', { bubbles: true }),
    );
  });
  await rest(500);
  const away = line();
  check(
    'he goes to another window for a picture: the line waits for him and saves nothing',
    away.words === 'these two' && (await wordsOf(first)).length === 1,
    away,
  );
  js(() => {
    document.activeElement.dispatchEvent(
      new FocusEvent('focusin', { bubbles: true }),
    );
  });

  ab('reload');
  ab('wait', '[data-line]');
  const back = await withPictures(2);
  press(await lineAt());
  enter();
  const said = await lastOf(first, (word) => word?.by === 'dima');
  check(
    'a reload keeps both, Enter saves them with his words, and both files are on the disk whole',
    back.pictures === 2 &&
      back.words === 'these two' &&
      said.text === 'these two' &&
      said.pictures?.length === 2 &&
      sum(join(folder, said.pictures[ 0 ])) === sum(one) &&
      onDisk().length === 2,
    back,
    said,
    onDisk(),
  );

  // his answer opened the next one that waits
  open(first);
  const shown = await until(
    () =>
      js(
        () =>
          [ ...document.querySelectorAll('ol [data-picture] a img') ].filter(
            ({ naturalWidth }) => naturalWidth > 0,
          ).length,
      ),
    (count) => count === 2,
  );
  const { stdout } = spawnSync(
    'node',
    [ 'cli/vellum.ts', 'comments', job, '--as', 'designer' ],
    { cwd: app, encoding: 'utf8' },
  );
  const paths = [ ...stdout.matchAll(/picture: (.+)$/gmu) ].map(
    ([ , path ]) => path,
  );
  check(
    'the saved answer shows both, and the agent that reads it gets the path of each',
    shown === 2 &&
      paths.length === 2 &&
      paths.every((path) => existsSync(path)) &&
      sum(paths[ 0 ]) === sum(one),
    shown,
    stdout,
  );

  const large = () =>
    js(() => {
      const box = document.querySelector('[role=dialog]');
      const { height, naturalWidth, width } = box?.querySelector('img') ?? {};
      const { bottom, right } = box?.getBoundingClientRect() ?? {};

      return {
        fits:  bottom <= innerHeight && right <= innerWidth,
        focus: document.activeElement?.closest('[data-line], a, [role=dialog]')
          ?.tagName,
        isDrawn: naturalWidth > 0 && width > 0 && height > 0,
        isOpen:  Boolean(box),
        keys:    document
          .querySelector('[aria-label=keys]')
          .getAttribute('aria-expanded'),
        path: location.pathname,
      };
    });
  const small = () =>
    js(() => {
      const { height, width, x, y } = document
        .querySelector('ol [data-picture] a')
        .getBoundingClientRect();

      return [ x + width / 2, y + height / 2 ];
    });
  const gone = () => until(large, (now) => !now.isOpen);
  const key = (name) =>
    js((pressed) => {
      document.activeElement.dispatchEvent(
        new KeyboardEvent('keydown', {
          bubbles:    true,
          cancelable: true,
          key:        pressed,
        }),
      );
    }, name);
  const tabs = ab('tab');
  press(small());
  // a key goes where the focus is, and that moves in a moment after it is drawn
  const opened = await until(
    large,
    (now) => now.isDrawn && now.focus === 'DIV',
  );
  key('j');
  key('c');
  key('?');
  await rest(200);
  const still = large();
  key('Escape');
  const closed = await gone();
  // on nothing: the page takes it as «to his line»
  key('Enter');
  const line2 = large();
  press(small());
  await until(large, (now) => now.isDrawn);
  press([ 5, 5 ]);
  const beside2 = await gone();
  check(
    'a click on one shows it large over the page, the keys of the page rest under it, and Esc or a press beside it puts it away; Enter then goes to his line',
    opened.isOpen &&
      opened.fits &&
      still.isOpen &&
      still.keys === 'false' &&
      still.path === opened.path &&
      !closed.isOpen &&
      line2.focus === 'TEXTAREA' &&
      !beside2.isOpen &&
      ab('tab') === tabs,
    opened,
    still,
    closed,
    line2,
    beside2,
  );

  const second = await ask('And here?');
  open(second, '390');
  press(await lineAt());
  await drag([ two ], await lineAt());
  await withPictures(1);
  enter();
  const wordless = await lastOf(second, (word) => word?.by === 'dima');
  ab('open', `${ page }/comments`);
  const rowOf = (number) =>
    js((one) => {
      const row = document.querySelector(`[data-comment="${ one }"]`);

      return [ ...(row?.querySelectorAll(':scope > p') ?? []) ]
        .map(({ innerText }) => innerText.trim())
        .join('\n');
    }, number);
  await until(
    () => rowOf(second),
    (text) => text.includes('picture'),
  );
  const rows = [ rowOf(second), rowOf(first) ];
  check(
    'at 390 a picture with no words is saved: an agent reads «see the picture», his page says how many, closed, and puts no words in his mouth',
    wordless.text === 'see the picture' &&
      wordless.pictures?.length === 1 &&
      /you:\s+1 picture$/u.test(rows[ 0 ]) &&
      rows[ 1 ].endsWith('you: these two\n2 pictures'),
    wordless,
    rows,
  );

  await write('comments', {
    by:     'designer',
    writes: [
      { comment: first, id: randomUUID(), kind: 'reply', text: 'thank you' },
    ],
  });
  const place = (await view()).comments.find((one) => one.number === first);
  // one he opened with a picture and no words, as the page writes it
  const [{ comment: own }] = await write('comments', {
    by:     'dima',
    writes: [
      {
        address:  place.address,
        board:    place.board,
        id:       randomUUID(),
        kind:     'open',
        pictures: [ said.pictures[ 0 ] ],
        text:     'see the picture',
      },
    ],
  });
  ab('open', `${ page }/comments`);
  await until(
    () => rowOf(own),
    (text) => text !== '',
  );
  await until(
    () => rowOf(first),
    (text) => text.includes('thank you'),
  );
  const answered = rowOf(first);
  const topic = js(
    (one) => document.querySelector(`[data-comment="${ one }"]`).innerText.trim(),
    own,
  );
  ab('open', `${ page }/comment/${ own }`);
  ab('wait', '[data-comment] button');
  js(() =>
    [ ...document.querySelectorAll('button') ]
      .find(({ innerText }) => innerText.trim() === 'reword')
      .click(),
  );
  const anew = await withPictures(1);
  check(
    'an agent answered: the closed comment still says how many he added; one he opened with a picture alone is called by it, and its new words start empty',
    answered.endsWith('thank you\n2 pictures') &&
      topic.match(/1 picture/gu)?.length === 1 &&
      !/^\d+\s*see the picture/u.test(topic) &&
      anew.words === '',
    answered,
    topic,
    anew,
  );

  const left = await ask('And after a reload?');
  open(left);
  press(await lineAt());
  type('from before');
  await drag([ one ], await lineAt());
  await withPictures(1);
  ab('reload');
  ab('wait', '[data-line]');
  await withPictures(1);
  press(await lineAt());
  js(() => {
    document.activeElement.dispatchEvent(
      new FocusEvent('focusout', { bubbles: true }),
    );
  });
  await rest(200);
  // the page alone goes, while he is in the other window
  ab('open', 'about:blank');
  open(left);
  const kept = await lastOf(left, (word) => word?.by === 'dima');
  check(
    'reloaded, then left for another window and closed: the words and the picture from before the reload are saved',
    kept?.text === 'from before' && kept.pictures?.length === 1,
    kept,
    await wordsOf(left),
  );

  const third = await ask('And with both at once?');
  open(third);
  press(await lineAt());
  type('quick');
  // the browser has not read the picture yet when he is done
  const pasteLarge = (then) =>
    js(
      (bytes, act) => {
        const data = new DataTransfer();
        data.items.add(
          new File(
            [
              Uint8Array.from(atob(bytes), (each) => each.charCodeAt()),
              new Uint8Array(15e6),
            ],
            'late.png',
          ),
        );
        const field = document.activeElement;
        field.dispatchEvent(
          new ClipboardEvent('paste', {
            bubbles:       true,
            cancelable:    true,
            clipboardData: data,
          }),
        );
        if (act === 'Enter')
          field.dispatchEvent(
            new KeyboardEvent('keydown', {
              bubbles:    true,
              cancelable: true,
              key:        'Enter',
            }),
          );
        if (act === 'resolve') document.querySelector('[data-resolve]').click();
        if (act === 'away') {
          history.pushState(null, '', '/');
          dispatchEvent(new PopStateEvent('popstate'));
        }
      },
      PNG.toString('base64'),
      then,
    );
  pasteLarge('Enter');
  const quick = await lastOf(third, (word) => word?.by === 'dima');
  check(
    'Enter pressed right behind a paste waits for the picture: both land as one answer',
    quick.text === 'quick' && quick.pictures?.length === 1,
    quick,
    await wordsOf(third),
  );

  const ends = [];

  for (const act of [ 'resolve', 'away' ]) {
    const next = await ask(`And ${ act }?`);
    open(next);
    // «resolve» takes no press in the first 0.4 s of a page: no hand is that fast, this one is
    await rest(500);
    press(await lineAt());
    type('with it');
    pasteLarge(act);
    await lastOf(next, (word) => word?.by === 'dima');
    await rest(500);
    const mine = (await wordsOf(next)).filter(({ by }) => by === 'dima');
    ends.push([
      act,
      mine.map(({ kind, pictures, text }) => [ kind, pictures?.length, text ]),
    ]);
  }
  check(
    'a resolve and a way out of the page behind a paste wait for it too: one word each, with its picture',
    JSON.stringify(ends) ===
      '[["resolve",[["resolve",1,"with it"]]],["away",[["reply",1,"with it"]]]]',
    ends,
  );

  const last = await ask('And what is no picture?');
  open(last);
  press(await lineAt());
  type('see the notes');
  js(() => {
    const data = new DataTransfer();
    data.items.add(
      new File([ 'no picture' ], 'notes.pdf', { type: 'application/pdf' }),
    );
    const field = document.activeElement;
    field.dispatchEvent(
      new ClipboardEvent('paste', {
        bubbles:       true,
        cancelable:    true,
        clipboardData: data,
      }),
    );
    field.dispatchEvent(
      new KeyboardEvent('keydown', {
        bubbles:    true,
        cancelable: true,
        key:        'Enter',
      }),
    );
  });
  const alone = await lastOf(last, (word) => word?.by === 'dima');
  const toldOf = await until(
    () => js(() => document.querySelector('[data-undo]')?.innerText ?? ''),
    (text) => text !== '',
  );
  check(
    'refused after he pressed Enter: his words go, and the list says what did not and why',
    alone.text === 'see the notes' &&
      !alone.pictures &&
      toldOf.includes('notes.pdf is not added: it is no png'),
    alone,
    toldOf,
  );

  // a live board has a document of its own, and he may come straight onto it
  ab('open', `${ page }/board/admin-chain-of-one`);
  ab('wait', '[data-board="admin-chain-of-one"] button');
  await rest(1000);
  ab('click', '[data-board="admin-chain-of-one"] button');
  const board = await until(
    () =>
      js(() => {
        const frame = document.querySelector('.loupe-board-live iframe');
        if (!frame) return null;
        const { height, width, x, y } = frame.getBoundingClientRect();
        const at = [ x + width / 2, y + height / 2 ];

        return document.elementFromPoint(...at) === frame ? at : null;
      }),
    (found) => found !== null,
  );
  const stands = () => [
    js(() => location.pathname),
    inBoard('.loupe-board-live iframe', () => location.pathname),
  ];
  const before = [ stands(), ab('tab') ];
  await drag([ one ], board);
  await rest(600);
  check(
    'a file dropped straight onto a live board opens nowhere: the page, the board and the tabs stay',
    JSON.stringify([ stands(), ab('tab') ]) === JSON.stringify(before),
    before,
    stands(),
    ab('tab'),
  );
}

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

if (part === 'lost') {
  const number = await ask('Show me?');
  open(number);
  const [ one, two ] = [ picture('one.png', 15 * MB), picture('two.png', 15 * MB) ];
  await kill();
  press(await lineAt());
  type('both of these');
  await drag([ one, two ], await lineAt());
  await withPictures(2);
  enter();
  const waits = await until(
    () =>
      js(
        () =>
          document
            .querySelector('[data-unsaved]')
            ?.querySelectorAll('[data-picture] img').length ?? 0,
      ),
    (count) => count === 2,
  );
  // agent-browser throws a closed browser's stores away, so the page alone goes
  ab('open', 'about:blank');
  await start();
  open(number);
  const landed = await lastOf(number, (word) => word?.by === 'dima');
  check(
    'two pictures of 15 MB dropped with the server stopped, the page closed: both land whole once both are back',
    waits === 2 &&
      landed.text === 'both of these' &&
      landed.pictures?.length === 2 &&
      sum(join(folder, landed.pictures[ 0 ])) === sum(one) &&
      sum(join(folder, landed.pictures[ 1 ])) === sum(two),
    waits,
    landed,
    onDisk(),
  );
  // one picture is half in the server's hands and his is on its way, and it dies
  press(await lineAt());
  type('and this');
  await drag([ one ], await lineAt());
  await withPictures(1);
  const before = onDisk();
  const half = connect(Number(port), 'localhost');
  half.on('error', () => {});
  half.write(
    [
      `PUT ${ new URL(page).pathname.replace('/', '/api/jobs/') }/pictures/${ randomUUID() }.png HTTP/1.1`,
      `host: localhost:${ port }`,
      `origin: ${ new URL(page).origin }`,
      'content-type: image/png',
      `content-length: ${ 15 * MB }`,
      '',
      '',
    ].join('\r\n'),
  );
  half.write(readFileSync(one).subarray(0, 8 * MB));
  await rest(300);
  process.kill(server, 'SIGSTOP');
  enter();
  await rest(700);
  process.kill(server, 'SIGKILL');
  await rest(300);
  const after = onDisk();
  await start();
  // a second page finds the same press and sends it too
  ab('tab', 'new', `${ page }/comment/${ number }`);
  const again = await lastOf(number, (word) => word?.text === 'and this');
  await rest(1500);
  const all = (await wordsOf(number)).filter(({ text }) => text === 'and this');
  check(
    'a server killed in the middle of a picture leaves none of it; with two pages open it lands once, whole',
    before.join() === after.join() &&
      again.pictures?.length === 1 &&
      sum(join(folder, again.pictures[ 0 ])) === sum(one) &&
      all.length === 1 &&
      onDisk().length === before.length + 1,
    before,
    after,
    again,
    all.length,
    onDisk(),
  );
}

if (part === 'late') {
  const asked = async (text) => {
    const number = await ask(text);
    const { address, board } = (await view()).comments.find(
      (one) => one.number === number,
    );
    const [{ comment }] = await write('comments', {
      by:     'designer',
      writes: [
        { address, asks: {}, board, id: randomUUID(), kind: 'open', text },
      ],
    });

    return comment;
  };
  const log = () =>
    readFileSync(join(job, 'replies/comments.jsonl'), 'utf8')
      .split('\n')
      .flatMap((line) => (line === '' ? [] : [ JSON.parse(line) ]));
  const mine = (number) =>
    log().filter((one) => one.author === 'dima' && one.comment === number);
  /** the sends that took his answer along */
  const sendsOf = (number) =>
    log().filter(
      ({ comments, kind }) => kind === 'sent' && comments.includes(number),
    ).length;
  /** a held tick, by its keys: he ticks and sends all; then the page loads again so many ms later */
  const sendIt = (reloadAfter) =>
    js((ms) => {
      document.activeElement.dispatchEvent(
        new KeyboardEvent('keydown', {
          bubbles:    true,
          cancelable: true,
          key:        'Enter',
          metaKey:    true,
        }),
      );
      if (ms !== null) setTimeout(() => location.reload(), ms);
    }, reloadAfter ?? null);
  const unsaved = () =>
    js(() => document.querySelector('[data-unsaved]')?.innerText ?? '');
  const large = picture('large.png', 20 * MB - 200);
  const ready = async (number, words) => {
    open(number);
    await rest(900);
    press(await lineAt());
    type(words);
  };
  const isWhole = (word) =>
    word?.pictures?.length === 1 &&
    sum(join(folder, word.pictures[ 0 ])) === sum(large);

  const first = await asked('Which way?');
  await ready(first, 'this way');
  await drag([ large ], await lineAt());
  sendIt();
  const sent = await until(
    () => [ mine(first), sendsOf(first) ],
    ([ , count ]) => count > 0,
  );
  check(
    'a picture of 20 MB dropped, ticked and sent at once: the send takes the answer along, with its picture whole',
    sent[ 0 ].length === 1 && isWhole(sent[ 0 ][ 0 ]) && sent[ 1 ] === 1,
    sent,
  );

  const second = await asked('And now?');
  await ready(second, 'over a reload');
  await kill();
  await drag([ large ], await lineAt());
  sendIt(60);
  // no server, no page: he opens it again once it is there
  await rest(1000);
  await start();
  open(second);
  const back = await until(
    () => [ mine(second), sendsOf(second) ],
    ([ , count ]) => count > 0,
  );
  await rest(1500);
  check(
    'the same with the server gone and the page loaded again 60 ms later: the tick, its words and the picture are kept, and land once',
    back[ 0 ].length === 1 &&
      isWhole(back[ 0 ][ 0 ]) &&
      mine(second).length === 1 &&
      sendsOf(second) === 1,
    back,
  );

  // the server has the job and can't write a picture in it
  const third = await asked('A picture that never gets there?');
  const other = await asked('Something else?');
  chmodSync(folder, 0o555);
  await ready(third, 'with a picture');
  // it hangs, so what he does next waits right behind the picture
  process.kill(server, 'SIGSTOP');
  await drag([ large ], await lineAt());
  key('Enter');
  await rest(600);
  js(
    (to) => {
      history.pushState(null, '', to);
      dispatchEvent(new PopStateEvent('popstate'));
    },
    new URL(`${ page }/comment/${ other }`).pathname,
  );
  await rest(900);
  press(await lineAt());
  type('my other answer');
  sendIt();
  await rest(300);
  process.kill(server, 'SIGCONT');
  const told = await until(unsaved, (text) => text.includes('not done'));
  const others = await until(
    () => [ mine(other).length, sendsOf(other), mine(third).length ],
    ([ , count ]) => count > 0,
  );
  chmodSync(folder, 0o755);
  await pressButton('press it again');
  const whole = await until(
    () => mine(third),
    ({ length }) => length > 0,
  );
  check(
    'a server that can’t keep the picture: its line says so, his other answer is sent, and pressed again it lands with the picture',
    told.includes('with a picture') &&
      told.includes('save it without the picture') &&
      JSON.stringify(others) === '[1,1,0]' &&
      isWhole(whole[ 0 ]) &&
      whole[ 0 ].mark === 'tick',
    told,
    others,
    whole,
  );

  const last = await asked('And what only looks like one?');
  await ready(last, 'see the shot');
  js((bytes) => {
    const data = new DataTransfer();
    data.items.add(
      new File([ 'no picture at all' ], 'shot.png', { type: 'image/png' }),
    );
    data.items.add(
      new File(
        [ Uint8Array.from(atob(bytes), (each) => each.charCodeAt()) ],
        'real.jpg',
        { type: 'image/jpeg' },
      ),
    );
    const field = document.activeElement;
    const given = { bubbles: true, cancelable: true };
    field.dispatchEvent(
      new ClipboardEvent('paste', { ...given, clipboardData: data }),
    );
    field.dispatchEvent(
      new KeyboardEvent('keydown', { ...given, key: 'Enter' }),
    );
  }, PNG.toString('base64'));
  const why = await until(unsaved, (text) => text.includes('not done'));
  await pressButton('save it without the picture');
  const alone = await until(
    () => mine(last),
    ({ length }) => length > 0,
  );
  check(
    'a file that only has a picture’s name, ticked at once: said beside his words, which go without it and with the real one, whatever that one’s name says it is',
    why.includes('see the shot') &&
      why.includes('is no png, jpeg') &&
      alone.length === 1 &&
      alone[ 0 ].text === 'see the shot' &&
      alone[ 0 ].pictures?.length === 1 &&
      unsaved() === '',
    why,
    alone,
    unsaved(),
  );

  // a second tab may take the turn to send, and only this page has the picture
  for (const isFull of [ false, true ]) {
    // a plain one: whatever still stands in its line is saved once he leaves it
    const held = await ask(isFull ? 'No room at all?' : 'No room on the disk?');
    await ready(held, 'only in this page');
    const [ here ] = tabs();
    ab('tab', 'new', `${ page }/comments`);
    ab('wait', 'aside');
    const beside = tabs().find((tab) => tab !== here);
    ab('tab', here);
    await kill();
    js((isAll) => {
      const refuse = () => {
        throw new DOMException('no', 'QuotaExceededError');
      };
      // it says so late, once he pressed Enter
      IDBFactory.prototype.open = () => ({
        addEventListener: (kind, hear) => {
          if (kind !== 'error') return;
          if (globalThis.isPressed) setTimeout(hear, 50);
          else globalThis.addEventListener('pressed', hear);
        },
        error: new DOMException('no', 'QuotaExceededError'),
      });
      if (isAll) Storage.prototype.setItem = refuse;
    }, isFull);
    press(await lineAt());
    await drag([ picture('held.png') ], await lineAt());
    key('Enter');
    // the disk has said nothing yet
    const early = await until(unsaved, (text) => text.includes('this page'));
    js(() => {
      globalThis.isPressed = true;
      dispatchEvent(new Event('pressed'));
    });
    const warned = await until(unsaved, (text) =>
      text.includes('leave this page open'),
    );
    // refused by the server on top of it, it still says so
    if (!isFull) chmodSync(folder, 0o555);
    await start();
    const refused = isFull
      ? ''
      : await until(unsaved, (text) => text.includes('not done'));
    if (!isFull) {
      chmodSync(folder, 0o755);
      await pressButton('press it again');
    }
    await until(
      () => mine(held),
      ({ length }) => length > 0,
    );
    await rest(2500);
    const landed = mine(held);
    // words that still stand in his line would be saved once more when he comes by
    js(
      (to) => {
        history.pushState(null, '', to);
        dispatchEvent(new PopStateEvent('popstate'));
      },
      new URL(`${ page }/comment/${ held }`).pathname,
    );
    await rest(600);
    const left = [
      js(
        (name) =>
          document.querySelector(`[data-line="${ name }"]`)?.value ?? 'no line',
        `speak/reply/${ held }`,
      ),
      unsaved(),
    ];
    check(
      `a disk that keeps no picture${ isFull ? ', and no room for his words either' : '' }, with a second tab open: the page says to leave it open, both land once, and nothing stays behind`,
      early.includes('leave this page open') &&
        warned.includes('leave this page open') &&
        (isFull ||
          (refused.includes('not done') &&
            refused.includes('leave this page open'))) &&
        landed.length === 1 &&
        landed[ 0 ].pictures?.length === 1 &&
        left.join('') === '',
      [ early, warned, refused ],
      landed,
      left,
    );
    ab('tab', beside);
    ab('tab', 'close');
    ab('tab', here);
  }
}
if (part !== 'line') console.log(`pid=${ server }`);
ab('close');
tally(`comment-pictures ${ part }`);
