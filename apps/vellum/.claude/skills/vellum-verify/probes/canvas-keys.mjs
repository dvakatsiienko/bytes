/**
 * Who has a key on a drawing: `node canvas-keys.mjs <port> two|moves|frame`. `two`: where two parts of the page want one key, by the
 * browser's own input, a cell at a time; every other cell is a line of `src/keys/who-takes.test.ts`. `moves`: his view, his line
 * and the focus, as an agent edits, a comment opens, a button is pressed and git brings another drawing. `frame`:
 * the frame round the window, by tab alone. In its own temp folder. Exit 1 on a miss.
 */
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { serveCanvas } from './canvas-server.mjs';
import { drive } from './drive.mjs';

const port = Number(process.argv[ 2 ]);
const part = process.argv[ 3 ];
if (!port || ![ 'frame', 'moves', 'two' ].includes(part)) {
  console.error('canvas-keys: <port> two|moves|frame');
  process.exit(2);
}
const root = mkdtempSync(join(tmpdir(), 'vellum-canvas-keys-'));
const takes = join(root, 'jobs/own/takes');

for (const dir of [ 'frame', 'jobs/own/replies', 'jobs/own/takes' ])
  mkdirSync(join(root, dir), { recursive: true });
writeFileSync(
  join(takes, 'a.dc.html'),
  '<!doctype html><html><body style="margin:0;height:900px"><textarea autofocus></textarea></body></html>',
);
writeFileSync(
  join(takes, 'canvas.json'),
  JSON.stringify({
    boards: { 'a.dc.html': { h: 900, title: 'a', w: 1440, x: 0, y: 0 } },
  }),
);
writeFileSync(
  join(root, 'jobs/own/asks.json'),
  JSON.stringify({ asks: [], boards: 'takes', round: 1 }),
);
const url = `http://localhost:${ port }`;
const { ab, check, js, press, rest, tally, until } = drive(
  port,
  join(root, 'jobs/none'),
  `canvas-keys-${ port }`,
);
const call = async (path, body) =>
  (
    await fetch(`${ url }/api/canvases${ path }`, {
      ...(body && {
        body:    JSON.stringify(body),
        headers: { 'content-type': 'application/json' },
        method:  'POST',
      }),
    })
  ).json();
const say = (id, by, words, part = 'b1') =>
  call('/map/comments', {
    by,
    writes: [{ id, kind: 'open', spot: { part }, ...words }],
  });
const comments = async () => (await call('/map')).comments;

/** what a key can change */
const look = () =>
  js(() => {
    const focus = document.activeElement;
    const { x: lineX, y: lineY } =
      document
        .querySelector('[data-line*="/open/"]')
        ?.getBoundingClientRect() ?? {};

    return {
      focus:
        focus === document.body
          ? 'page'
          : (focus.dataset.line?.replace(/.*\/(?=open|reply)|\/.*$/gu, '') ??
            focus.tagName.toLowerCase()),
      isAwake:    document.querySelector('[data-awake]') !== null,
      isPointing: document.querySelector('.drawing[data-pointing]') !== null,
      keys:       document
        .querySelector('[aria-label=keys]')
        ?.getAttribute('aria-expanded'),
      line: lineX === undefined ? null : [ lineX, lineY ],
      list: document.querySelector('[data-list]') !== null,
      note: document.querySelector('.drawing > output')?.innerText ?? '',
      path: location.pathname.replace('/canvas/map', ''),
      picked:
        document.querySelector('[data-selected]')?.closest('[data-id]')?.dataset
          .id ?? null,
      view:  document.querySelector('.react-flow__viewport')?.style.transform,
      words: focus.value ?? '',
    };
  });
const settled = async () => {
  await rest(250);
  let before = JSON.stringify(look());

  for (let tries = 0; tries < 15; tries += 1) {
    await rest(130);
    const now = JSON.stringify(look());
    if (now === before) break;
    before = now;
  }

  return JSON.parse(before);
};
const scaleOf = ({ view }) =>
  Number(/scale\((?<by>[\d.]+)\)/u.exec(view).groups.by);
const open = async (path) => {
  ab('open', `${ url }/canvas/map${ path }`);
  await until(
    () => look().view,
    (view) => view !== undefined,
  );
  // what opens by itself takes no answer for 400 ms
  await rest(450);

  return settled();
};
const placeOf = (query) =>
  js((one) => {
    const { height, width, x, y } = document
      .querySelector(one)
      .getBoundingClientRect();

    return [ x + width / 2, y + height / 2 ];
  }, query);
const partOf = (id) => `.react-flow__node[data-id="${ id }"]`;

let ws;
let next = 0;
const waits = new Map();
/** the browser's own input: a page can't tell it from his, and an Enter presses the button that has the focus */
const connect = async () => {
  const debug = new URL(ab('get', 'cdp-url')).port;
  const pages = await (await fetch(`http://127.0.0.1:${ debug }/json`)).json();
  ws = new WebSocket(
    pages.find((page) => page.type === 'page' && page.url.includes(`:${ port }`))
      .webSocketDebuggerUrl,
  );
  await new Promise((resolve) => {
    ws.addEventListener('open', resolve);
  });
  ws.addEventListener('message', ({ data }) => {
    waits.get(JSON.parse(data).id)?.();
  });
};
const send = (method, params) =>
  new Promise((resolve) => {
    next += 1;
    waits.set(next, resolve);
    ws.send(JSON.stringify({ id: next, method, params }));
  });
const NUMBER = { '?': 191, ArrowRight: 39, Enter: 13, Escape: 27, Tab: 9 };
const key = async (said) => {
  const isShifted = said.startsWith('⇧');
  const name = said.replace('⇧', '');
  const text = name === 'Enter' ? '\r' : name.length === 1 ? name : undefined;
  const pressed = {
    code:                  /^[a-z]$/u.test(name) ? `Key${ name.toUpperCase() }` : name,
    key:                   name,
    modifiers:             name === '?' || isShifted ? 8 : 0,
    windowsVirtualKeyCode: NUMBER[ name ] ?? name.toUpperCase().codePointAt(0),
  };
  await send('Input.dispatchKeyEvent', {
    ...pressed,
    text,
    type: text ? 'keyDown' : 'rawKeyDown',
  });
  await send('Input.dispatchKeyEvent', { ...pressed, type: 'keyUp' });

  return settled();
};
const type = (text) => send('Input.insertText', { text });
/** ⌘A as the browser has it: the key, and the command chrome makes of it when the page leaves it alone */
const selectAll = async () => {
  await send('Input.dispatchKeyEvent', {
    code:                  'KeyA',
    commands:              [ 'selectAll' ],
    key:                   'a',
    modifiers:             4,
    type:                  'rawKeyDown',
    windowsVirtualKeyCode: 65,
  });
  await rest(100);
};
/** what ⌘A took: in a line, and on the page */
const painted = () =>
  js(() => {
    const line = document.activeElement;

    return {
      line: line.value?.slice(line.selectionStart, line.selectionEnd) ?? '',
      page: getSelection().type === 'Range' ? String(getSelection()) : '',
    };
  });

let server;

/** a cell: two parts of the page want the key, and what changes says who had it */
const cell = async (name, set, pressed, isRight) => {
  await set();
  const before = await settled();
  const after = await key(pressed);
  check(`${ name }: ${ pressed }`, isRight(after, before), before, after);
};

const two = async () => {
  await say('ask1', 'codie', { asks: { pick: 'yes' }, text: 'shall i?' });
  await say('ask2', 'codie', { asks: { pick: 'yes' }, text: 'and this?' });
  await say('ask3', 'codie', { asks: { pick: 'yes' }, text: 'and that?' });
  const stateOf = async (number) =>
    (await comments()).find((one) => one.number === number);
  await open('');
  await connect();

  const line = async () => {
    await open('');
    await key('c');
    press(placeOf(partOf('b1')));
    await until(
      () => look().focus,
      (focus) => focus === 'open',
    );
  };
  const lineAndKeys = async () => {
    await line();
    js(() => document.querySelector('[aria-label=keys]').click());
    js(() => document.querySelector('[data-line*="/open/"]').focus());
  };
  await cell(
    'a line, «?» open',
    lineAndKeys,
    'x',
    (is, was) =>
      is.words === 'x' && is.keys === was.keys && is.focus === 'open',
  );
  await cell(
    'a line, «?» open',
    lineAndKeys,
    'Escape',
    (is, was) => was.keys === 'true' && is.keys === 'false',
  );

  const pointAndKeys = async () => {
    await open('/b1');
    await key('c');
    await key('?');
  };
  await cell(
    '«?» open, pointing',
    pointAndKeys,
    'Escape',
    (is) => is.keys === 'false' && is.isPointing,
  );
  await cell(
    '«?» open, pointing at a picked box',
    pointAndKeys,
    'Enter',
    (is) => is.focus === 'open' && is.picked === 'b1',
  );

  const listAndPoint = async () => {
    await open('/comments');
    await key('c');
  };
  await cell(
    'the list, pointing',
    listAndPoint,
    'Escape',
    (is) => !is.isPointing && is.list,
  );
  await cell('the list, pointing', listAndPoint, 'j', (is) =>
    is.path.startsWith('/comment/'),
  );

  const askAndPoint = async () => {
    await open('/comment/1');
    await key('c');
    await rest(450);
  };
  await cell(
    'a question open, pointing',
    askAndPoint,
    'Escape',
    (is) => !is.isPointing && is.path === '/comment/1',
  );
  await cell(
    'a question open, pointing',
    askAndPoint,
    'ArrowRight',
    (is) => is.isPointing && is.path !== '/comment/1' && is.picked !== 'b1',
  );

  const askAndKeys = async () => {
    await open('/comment/1');
    await key('?');
    await rest(450);
  };
  await cell(
    'a question open, «?» open',
    askAndKeys,
    'Escape',
    (is) => is.keys === 'false' && is.path === '/comment/1',
  );
  await cell(
    'a question open, «?» open',
    askAndKeys,
    'Enter',
    (is) => is.path !== '/comment/1',
  );
  check(
    'and it is answered',
    (await stateOf(1)).asks.is === 'ticked',
    await stateOf(1),
  );

  const askAndButton = async () => {
    await open('/comment/2');
    js(() => document.querySelector('[aria-label^="zoom in"]').focus());
  };
  await cell(
    'a question open, the focus on «+»',
    askAndButton,
    'Enter',
    (is, was) => is.path === '/comment/2' && scaleOf(is) > scaleOf(was),
  );
  await cell(
    'a question open, the focus on «+»',
    askAndButton,
    '⇧a',
    (is) => is.path !== '/comment/2',
  );
  check(
    'and only the second one answered it',
    (await stateOf(2)).asks.is === 'replay',
    await stateOf(2),
  );

  const awake = async () => {
    await open('/d1');
    await key('Enter');
    await until(look, (is) => is.isAwake);
    js(() => {
      document.activeElement.blur();
      document.querySelector('[data-drawing]').focus();
    });
    // a board that had his keys gives them back after a second of rest
    await rest(1200);
  };
  await cell(
    'a board awake, pointing',
    async () => {
      await awake();
      await key('c');
    },
    'Escape',
    (is, was) => was.isAwake && was.isPointing && is.isAwake && !is.isPointing,
  );
  await cell(
    'a board awake, a question open',
    async () => {
      await awake();
      await key('j');
      await until(look, (is) => is.path.startsWith('/comment/'));
    },
    'Escape',
    (is, was) => was.isAwake && !is.isAwake && is.path === was.path,
  );
};

const moves = async () => {
  // of a box Enter opens its words: only what can hold a part says that it holds none
  const hollow = await Promise.all(
    [ 'one', 'two' ].map((text) =>
      call('/map/edit', {
        by:   'clio',
        does: 'add',
        id:   `hollow-${ text }`,
        kind: 'section',
        part: { text: `hollow ${ text }` },
      }),
    ),
  );
  const [ none, neither ] = hollow.map(({ part }) => part);
  await open(`/${ none }`);
  await connect();
  const enter = await key('Enter');
  js((to) => {
    history.replaceState({ isInPlace: true }, '', `/canvas/map/${ to }`);
    window.dispatchEvent(new PopStateEvent('popstate'));
  }, neither);
  const on = await settled();
  const again = await key('Enter');
  check(
    '«nothing inside» goes as he picks another part, and comes anew for that one',
    enter.note.includes('nothing inside') &&
      on.picked === neither &&
      on.note === '' &&
      again.note.includes('nothing inside'),
    enter,
    on,
    again,
  );
  await open('/b1');
  await selectAll();
  const onDrawing = painted();
  js(() => document.querySelector('[aria-label^="zoom in"]').focus());
  await selectAll();
  const onButton = painted();
  await open('/b1');
  const typing = await key('Enter');
  check(
    'Enter on a box opens the line of its words, and says nothing',
    typing.focus === 'textarea' && typing.note === '',
    typing,
  );
  await key('Escape');

  await key('c');
  press(placeOf(partOf('b1')));
  await until(look, ({ focus }) => focus === 'open');
  await type('keep me');
  await selectAll();
  const inLine = painted();
  const fromPart = ([ x, y ]) => {
    const [ partX, partY ] = placeOf(partOf('b1'));

    return [ Math.round(x - partX), Math.round(y - partY) ];
  };
  check(
    '⌘A paints no words on the drawing, nor with the focus on a button, and takes all of them in a line',
    onDrawing.page === '' && onButton.page === '' && inLine.line === 'keep me',
    { inLine, onButton, onDrawing },
  );
  const written = await settled();
  const beside = fromPart(written.line);
  const { at } = (await call('/map')).parts.b1;
  await call('/map/edit', {
    at:   [ at[ 0 ] - 300, at[ 1 ] + 160 ],
    does: 'move',
    id:   'away',
    part: 'b1',
  });
  await until(
    () => call('/map'),
    ({ parts }) => parts.b1.at[ 0 ] !== at[ 0 ],
  );
  await rest(600);
  const moved = await settled();
  check(
    'the line he types in goes along with its box when an agent moves it, his words in it',
    moved.focus === 'open' &&
      moved.words === 'keep me' &&
      fromPart(moved.line).every(
        (one, axis) => Math.abs(one - beside[ axis ]) <= 2,
      ),
    beside,
    fromPart(moved.line),
    written,
    moved,
  );
  await key('Escape');

  for (const name of [ 'zoom in', 'show the whole' ]) {
    await open('/b2');
    press(placeOf(`[aria-label^="${ name }"]`));
    const pressed = await settled();
    const then = await key('Enter');
    check(
      `after «${ name }» by mouse the next Enter is for the picked box, and presses the button no second time`,
      pressed.focus === 'page' &&
        then.view === pressed.view &&
        then.focus === 'textarea',
      pressed,
      then,
    );
    await key('Escape');
  }

  await open('/b2');
  js(() => document.querySelector('[data-panel-fold]').focus());
  const shown = await key('Enter');
  const away = await key('Enter');
  const focused = () =>
    js(() => 'panelFold' in (document.activeElement?.dataset ?? {}));
  check(
    '«list» by keys shows the list, and the focus is on the button that puts it away again',
    shown.list && !away.list && focused() && away.path === '/b2',
    shown,
    away,
  );

  // so many that a look at all of them is too small to read
  const { part: farBox } = await call('/map/edit', {
    does: 'add',
    id:   'far',
    kind: 'box',
    part: { at: [ 9000, 5000 ], size: [ 120, 52 ], text: 'far' },
  });
  await say('one', 'codie', { text: 'a word on the second box' }, 'b2');
  const [{ number }] = (await comments()).filter(({ words }) =>
    JSON.stringify(words).includes('a word on the second box'),
  );
  const whole = await open('');
  press(placeOf(`.drawing [href$="/comment/${ number }"]`));
  const byMark = await settled();
  press(placeOf(`[data-list] [href$="/comment/${ number }"]`));
  const byList = await settled();
  check(
    'a comment open by its mark, pressed in the list, comes to a size he can read',
    scaleOf(whole) < 0.3 &&
      byMark.path === `/comment/${ number }` &&
      scaleOf(byMark) < 0.3 &&
      byList.path === byMark.path &&
      scaleOf(byList) >= 0.8,
    whole,
    byMark,
    byList,
  );

  await open(`/comment/${ number }`);
  await key('f');
  js(
    (path) => document.querySelector(`[data-list] [href$="${ path }"]`).focus(),
    `/comment/${ number }`,
  );
  const byKeys = await key('Enter');
  check(
    'and so it does by keys',
    byKeys.path === `/comment/${ number }` && scaleOf(byKeys) >= 0.8,
    byKeys,
  );

  await open(`/${ none }`);
  const said = await key('Enter');
  press(placeOf(`.drawing [href$="/comment/${ number }"]`));
  const went = await settled();
  check(
    '«nothing inside» goes as he opens a comment by its mark too',
    said.note.includes('nothing inside') &&
      went.path === `/comment/${ number }` &&
      went.note === '',
    said,
    went,
  );

  const numberOf = async (id, words) => {
    await call('/map/comments', {
      by:     'codie',
      writes: [{ id, kind: 'open', ...words }],
    });

    return (await comments()).find((one) =>
      JSON.stringify(one.words).includes(words.text),
    ).number;
  };
  const desk = await numberOf('desk', {
    spot: { at: [ -420, 380 ] },
    text: 'on the empty desk',
  });
  await open('/comments');
  press(placeOf(`[data-list] [href$="/comment/${ desk }"]`));
  const onDesk = await settled();
  const [ markX, markY ] = placeOf(`.drawing [href$="/comment/${ desk }"]`);
  check(
    'a comment on the empty desk beside the drawing, pressed in the list, comes into the window',
    onDesk.path === `/comment/${ desk }` &&
      markX > 0 &&
      markX < 1440 &&
      markY > 0 &&
      markY < 900,
    [ markX, markY ],
    onDesk,
  );

  const linked = await numberOf('link', {
    spot: { part: 'b2' },
    text: 'look at https://example.com/a/long/way/to/somewhere.html',
  });
  await open(`/comment/${ linked }`);
  const hasHint = () =>
    js(() => document.querySelector('[data-slot=tooltip-content]') !== null);
  ab(
    'mouse',
    'move',
    ...placeOf('[data-list] a[target=_blank]').map((one) =>
      String(Math.round(one)),
    ),
  );
  const hinted = await until(hasHint, Boolean);
  const unhinted = await key('Escape');
  check(
    'Esc with a link’s hint open puts the hint away, and the comment stays',
    hinted &&
      !hasHint() &&
      unhinted.path === `/comment/${ linked }` &&
      unhinted.list,
    hinted,
    unhinted,
  );

  await call('/map/edit', { does: 'delete', id: 'no-far', part: farBox });
  await open('');
  press(placeOf(partOf('s1')));
  await settled();
  press(placeOf(partOf('d1')));
  await settled();
  await key('Enter');
  await until(look, (is) => is.isAwake);
  await rest(600);

  // out, until the board leaves the fold free
  const isFoldFree = () =>
    js(() => {
      const fold = document.querySelector('[data-fold]');
      const { height, width, x, y } = fold.getBoundingClientRect();

      return fold.contains(
        document.elementFromPoint(x + width / 2, y + height / 2),
      );
    });

  for (let tries = 0; tries < 12 && !isFoldFree(); tries += 1) {
    press(placeOf('[aria-label^="zoom out"]'));
    await settled();
  }
  const awake = look();
  press(placeOf('[data-fold]'));
  const folded = await settled();
  check(
    'the last open level closed by its fold while a board runs: the board stops, and what he picked stays picked',
    awake.isAwake &&
      awake.path === '/d1' &&
      !folded.isAwake &&
      folded.path === '/d1',
    awake,
    folded,
  );

  await open('/b2');
  await key('+');
  rmSync(join(root, 'frame/vellum/map.canvas.json'));
  await call('', {
    draw: 'box one: another\nbox two: drawing\n',
    name: 'map',
    repo: 'frame',
  });
  const inWindow = () =>
    js(() =>
      [ ...document.querySelectorAll('.react-flow__node') ].map((node) => {
        const { bottom, right, x, y } = node.getBoundingClientRect();

        return [
          node.innerText,
          x >= 0 && y >= 0 && right <= innerWidth && bottom <= innerHeight,
        ];
      }),
    );
  const fresh = await until(
    inWindow,
    (nodes) => nodes.length === 2 && nodes.every(([ , isIn ]) => isIn),
  );
  check(
    'another drawing under the same name is seen whole',
    fresh.length === 2 &&
      fresh.every(([ says, isIn ]) => isIn && /another|drawing/u.test(says)),
    fresh,
    look(),
  );
};

/** the frame round the window says where the Tab key brought him, and nothing else draws it */
const frame = async () => {
  const drawn = () =>
    js(() => {
      const desk = document.querySelector('[data-drawing]');
      const { outlineStyle, outlineWidth } = getComputedStyle(desk);

      return {
        hasFocus: document.activeElement === desk,
        isDrawn:  outlineStyle !== 'none' && Number.parseFloat(outlineWidth) > 0,
      };
    });
  const pressEmpty = async () => {
    for (const type of [ 'mousePressed', 'mouseReleased' ])
      await send('Input.dispatchMouseEvent', {
        button:     'left',
        clickCount: 1,
        type,
        x:          700,
        y:          800,
      });
    await settled();

    return drawn();
  };
  const seen = [];
  await open('');
  await connect();
  seen.push(await pressEmpty());

  // a press after any key, a script gives the focus after it
  for (const said of [ 'x', 'ArrowRight', 'v', 'Escape' ]) {
    await key(said);
    seen.push(await drawn(), await pressEmpty());
  }
  await key('Enter');
  await pressEmpty();
  js(() => document.querySelector('[aria-label^="zoom in"]').focus());
  seen.push(await pressEmpty());
  check(
    'a press on empty room, before and after a key, draws no frame round the window',
    seen.every(({ isDrawn }) => !isDrawn),
    seen,
  );
  await open('');
  let byTab;

  for (let tries = 0; tries < 20 && !byTab?.hasFocus; tries += 1) {
    await key('Tab');
    byTab = await drawn();
  }
  await key('ArrowRight');
  const walked = await drawn();
  const pressed = await pressEmpty();
  js(() => document.querySelector('[aria-label^="zoom in"]').focus());
  let back;

  for (let tries = 0; tries < 20 && !back?.hasFocus; tries += 1) {
    await key('⇧Tab');
    back = await drawn();
  }
  await open('/b1');
  let there;

  for (let tries = 0; tries < 20 && !there?.hasFocus; tries += 1) {
    await key('Tab');
    there = await drawn();
  }
  await key('.');
  const inPanel = await drawn();
  await key('Escape');
  const outAgain = await drawn();
  check(
    'from the panel of a part he is back in the frame that tab drew',
    !inPanel.hasFocus && outAgain.hasFocus && outAgain.isDrawn,
    { inPanel, outAgain, there },
  );
  check(
    'he comes there by tab, either way, and the frame says so till he presses',
    byTab.hasFocus &&
      byTab.isDrawn &&
      walked.isDrawn &&
      !pressed.isDrawn &&
      back.hasFocus &&
      back.isDrawn,
    { back, byTab, pressed, walked },
  );
};

try {
  const { VELLUM_URL: _others, ...inherited } = process.env;
  server = await serveCanvas({
    ...inherited,
    PORT:         String(port),
    VELLUM_DATA:  join(root, 'data'),
    VELLUM_JOBS:  join(root, 'jobs'),
    VELLUM_REPOS: join(root, 'frame'),
  });
  await call('', {
    draw: 'box one: one\nbox two: two\nnext\nlevel lev: a level\nbox far: far\nnext\nboard dd own/a.dc.html: board\none -> two: words\n',
    name: 'map',
    repo: 'frame',
  });
  ab('set', 'viewport', '1440', '900');
  await { frame, moves, two }[ part ]();
} finally {
  ws?.close();
  try {
    ab('close');
  } catch {}
  server?.kill();
  rmSync(root, { force: true, recursive: true });
}
tally(`canvas-keys ${ part }`);
