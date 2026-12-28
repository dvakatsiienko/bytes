/**
 * What dima says on a drawing, by a real mouse and real keys: `node canvas-talk.mjs <port>`.
 * A comment on a box, an arrow, a section's title and two empty spots; one that is
 * opened from the drawing, from the list and by its link; an answer that comes while
 * he looks; a part that goes and comes back; a send; a dead server; a phone's width; an arrow
 * too long for any window; a new drawing under a line that is open. All in its own temp folder. Exit 1 on a miss.
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { serveCanvas } from './canvas-server.mjs';
import { drive } from './drive.mjs';

const port = Number(process.argv[ 2 ]);
if (!port) {
  console.error('canvas-talk: <port>');
  process.exit(2);
}
const root = mkdtempSync(join(tmpdir(), 'vellum-canvas-talk-'));

for (const dir of [ 'frame', 'jobs' ]) mkdirSync(join(root, dir));
const url = `http://localhost:${ port }`;
const api = `${ url }/api/canvases`;
const {
  ab,
  check,
  js,
  key,
  paste,
  press,
  pressButton,
  rest,
  tally,
  type,
  until,
} = drive(port, join(root, 'jobs/none'), `canvas-talk-${ port }`);
const serve = () =>
  serveCanvas({
    ...process.env,
    PORT:         String(port),
    VELLUM_DATA:  join(root, 'data'),
    VELLUM_JOBS:  join(root, 'jobs'),
    VELLUM_REPOS: join(root, 'frame'),
  });
const post = async (path, body) =>
  (
    await fetch(`${ api }${ path }`, {
      body:    JSON.stringify(body),
      headers: { 'content-type': 'application/json' },
      method:  'POST',
    })
  ).json();
const view = async (name = 'map') => (await fetch(`${ api }/${ name }`)).json();
let made = 0;
const edit = (name, asked) => {
  made += 1;

  return post(`/${ name }/edit`, { id: `e${ made }`, ...asked });
};
const says = (by, ...writes) => {
  made += 1;

  return post('/map/comments', {
    by,
    writes: writes.map((write, index) => ({
      id: `w${ made }-${ index }`,
      ...write,
    })),
  });
};

const look = () =>
  js(() => {
    const boxOf = (one) => {
      const { height: h, width: w, x, y } = one.getBoundingClientRect();

      return { h, w, x, y };
    };
    const line = document.querySelector('[data-line*="/open/"]');
    // not there yet on a page that still loads
    const desk = document.querySelector('.drawing');

    return {
      desk:  desk && boxOf(desk),
      focus: document.activeElement?.dataset?.line ?? null,
      line:  line && {
        ...boxOf(line.closest('.slab')),
        says: line.closest('.slab').querySelector('p').textContent,
      },
      list:  document.querySelector('aside')?.innerText ?? null,
      marks: Object.fromEntries(
        [ ...document.querySelectorAll('[data-bubble]') ].map((mark) => [
          mark.dataset.bubble,
          boxOf(mark),
        ]),
      ),
      open:
        document.querySelector('[data-bubble][aria-current]')?.dataset.bubble ??
        null,
      path:     location.pathname,
      pointing: document.querySelector('.drawing[data-pointing]') !== null,
      selected:
        document.querySelector('[data-selected]')?.closest('[data-id]')?.dataset
          .id ??
        document.querySelector('.arrow-selected')?.closest('[data-id]')?.dataset
          .id ??
        null,
      view: document.querySelector('.react-flow__viewport')?.style.transform,
    };
  });
const boxOf = (id) =>
  js((wanted) => {
    const {
      height: h,
      width: w,
      x,
      y,
    } = document
      .querySelector(`.react-flow__node[data-id="${ wanted }"]`)
      .getBoundingClientRect();

    return { h, w, x, y };
  }, id);
const open = async (path) => {
  ab('open', `${ url }${ path }`);
  await until(look, (seen) => seen.view !== undefined);
  await rest(400);
};
const zoomOf = (transform) =>
  Number(/scale\((?<zoom>[\d.]+)\)/u.exec(transform)?.groups?.zoom);
const isOnDesk = ({ h, w, x, y }, { desk }) =>
  x >= desk.x &&
  y >= desk.y &&
  x + w <= desk.x + desk.w &&
  y + h <= desk.y + desk.h;
/** a press with the comment pointer, words, Enter */
const comment = async (at, words) => {
  press(at);
  const seen = await until(look, ({ focus }) => focus?.includes('/open/'));
  type(words);
  ab('press', 'Enter');
  await until(look, ({ line }) => line === null);

  return seen;
};
let server;

try {
  server = await serve();
  await post('', {
    draw: 'section home: home\n  box log: the log\n  box page: the page\nbox you: you\nbox gh: github\nlog -> page\nyou -> gh: merges',
    name: 'map',
    repo: 'frame',
  });
  ab('set', 'viewport', '1440', '900');
  await open('/canvas/map');
  key('c');
  const pointing = await until(look, (seen) => seen.pointing);
  const [ s1, b1, b3, b4 ] = [
    await boxOf('s1'),
    await boxOf('b1'),
    await boxOf('b3'),
    await boxOf('b4'),
  ];
  const onBox = await comment([ b1.x + 20, b1.y + 20 ], 'is this one needed');
  const onArrow = await comment(
    [ (b3.x + b3.w + b4.x) / 2, b3.y + b3.h / 2 ],
    'say it plainer',
  );
  const onSpot = await comment(
    [ s1.x + 60, s1.y + s1.h - 12 ],
    'something is missing',
  );
  const onDesk = await comment([ b3.x, b3.y + 220 ], 'and a title');
  const onTitle = await comment([ s1.x + 30, s1.y + 20 ], 'a better name');
  const { comments } = await until(view, (seen) => seen.comments.length === 5);
  const spots = comments.map(({ spot }) => spot);
  const after = await until(
    look,
    ({ marks }) => Object.keys(marks).length === 5,
  );
  check(
    'the pointer takes a box, an arrow, an empty spot in a section and outside, and a section by its title; each has its mark, and nothing is picked by it',
    pointing.pointing &&
      spots[ 0 ]?.part === 'b1' &&
      spots[ 1 ]?.part === 'a2' &&
      spots[ 2 ]?.in === 's1' &&
      spots[ 3 ]?.at !== undefined &&
      spots[ 3 ]?.in === undefined &&
      spots[ 4 ]?.part === 's1' &&
      Object.keys(after.marks).length === 5 &&
      after.path === '/canvas/map' &&
      after.pointing,
    spots,
    after,
  );
  check(
    'the line says in words what it is on, and what it is on is lit while he writes',
    onBox.line?.says === 'the log' &&
      onBox.selected === 'b1' &&
      onArrow.line?.says === 'arrow from you to github: merges' &&
      onArrow.selected === 'a2' &&
      onSpot.line?.says === 'empty spot in section home' &&
      onDesk.line?.says === 'empty spot of the canvas' &&
      onTitle.line?.says === 'section home' &&
      [ onBox, onArrow, onSpot, onDesk, onTitle ].every((seen) =>
        isOnDesk(seen.line, seen),
      ),
    [ onBox, onArrow, onSpot, onDesk, onTitle ].map(({ line, selected }) => [
      line,
      selected,
    ]),
  );

  // a press elsewhere saves what stands in the line, Esc ends the pointing and picks nothing off
  press([ b4.x + 20, b4.y + 20 ]);
  await until(look, ({ focus }) => focus !== null);
  type('left by a press');
  press([ b1.x + 20, b1.y + 20 ]);
  await until(view, (seen) => seen.comments.length === 6);
  ab('press', 'Escape');
  await rest(100);
  ab('press', 'Escape');
  const ended = await until(
    look,
    (seen) => !seen.pointing && seen.line === null,
  );
  const { comments: six } = await view();
  check(
    'a press elsewhere saves the words that stand in a line; Esc leaves an empty line, and then the pointer',
    six.length === 6 &&
      six[ 5 ].spot.part === 'b4' &&
      !ended.pointing &&
      ended.line === null,
    six.map(({ spot }) => spot),
    ended,
  );
  press([ b4.x + 20, b4.y + 20 ]);
  await until(look, (seen) => seen.selected === 'b4');
  key('c');
  await until(look, (seen) => seen.pointing);
  key('Enter');
  const byKeys = await until(look, ({ focus }) => focus !== null);
  ab('press', 'Escape');
  await rest(100);
  ab('press', 'Escape');
  const kept = await until(look, (seen) => !seen.pointing);
  check(
    'by keys alone: Enter with the pointer on takes the picked part, and the Esc that ends the pointer leaves it picked',
    byKeys.line?.says === 'github' &&
      kept.selected === 'b4' &&
      kept.path === '/canvas/map/b4',
    byKeys,
    kept,
  );

  // opened from the drawing his view stays, by its link it is framed
  key('Escape');
  key('-');
  key('-');
  key('-');
  await rest(400);
  const far = await look();
  press([ far.marks[ 1 ].x + 12, far.marks[ 1 ].y + 12 ]);
  const opened = await until(
    look,
    (seen) => seen.open === '1' && seen.list !== null,
  );
  await rest(400);
  const stays = await look();
  check(
    'a mark opens its comment in the list beside the drawing, what it is on is lit, and his zoom stays',
    opened.path === '/canvas/map/comment/1' &&
      stays.selected === 'b1' &&
      zoomOf(stays.view) === zoomOf(far.view) &&
      stays.list.includes('is this one needed') &&
      isOnDesk(stays.marks[ 1 ], stays),
    far,
    stays,
  );
  const letGo = [];

  for (const leave of [
    () => key('Escape'),
    () => press([ stays.desk.x + 30, stays.desk.y + stays.desk.h / 2 ]),
  ]) {
    leave();
    const seen = await until(look, ({ path }) => path === '/canvas/map');
    letGo.push(seen.path === '/canvas/map' && seen.selected === null);
    press([ seen.marks[ 1 ].x + 12, seen.marks[ 1 ].y + 12 ]);
    await until(look, ({ open: now }) => now === '1');
  }
  check(
    'esc and a press on the bare desk let go of an open comment',
    letGo.every(Boolean),
    letGo,
  );
  await says('clio', {
    comment: 1,
    kind:    'reply',
    text:    'he reads it each day',
  });
  // it was never read by her: nothing is answered blind
  await post('/map/comments/read', { by: 'clio' });
  await says('clio', {
    comment: 1,
    kind:    'reply',
    text:    'he reads it each day',
  });
  const answered = await until(look, ({ list }) =>
    list?.includes('he reads it each day'),
  );
  check(
    'an answer comes into the open list by itself, and it waits for him',
    answered.list.includes('he reads it each day') &&
      answered.list.includes('1 waits for you') &&
      ab('get', 'title').startsWith('(1)'),
    answered.list,
    ab('get', 'title'),
  );
  key('Enter');
  await until(look, ({ focus }) => focus?.includes('/reply/'));
  type('then keep it');
  ab('press', 'Enter');
  const replied = await until(
    view,
    (seen) => seen.comments[ 0 ].words.length === 3,
  );
  key('j');
  const next = await until(look, ({ open: now }) => now !== '1');
  key('p');
  const folded = await until(look, ({ list }) => list === null);
  check(
    'the keys: Enter goes to his line and saves it, j to the next one, p puts the list away',
    replied.comments[ 0 ].words[ 2 ]?.text === 'then keep it' &&
      next.open !== null &&
      folded.list === null,
    replied.comments[ 0 ].words,
    next.open,
    folded,
  );

  await edit('map', { does: 'delete', part: 'b1' });
  await open('/canvas/map/comment/1');
  const gone = await until(look, ({ list }) =>
    list?.includes('its part is gone'),
  );
  await edit('map', { does: 'undo' });
  const back = await until(look, (seen) => seen.marks[ 1 ] !== undefined);
  check(
    'a comment whose part is deleted stays in the list and says so, with no mark; with an undo it is back on it',
    gone.list.includes('its part is gone') &&
      gone.list.includes('the log') &&
      gone.marks[ 1 ] === undefined &&
      !back.list.includes('its part is gone'),
    gone,
    back,
  );
  const links = [];

  for (const [ number, selected ] of [
    [ 2, 'a2' ],
    [ 3, null ],
    [ 4, null ],
  ]) {
    await open(`/canvas/map/comment/${ number }`);
    const seen = await look();
    links.push(
      seen.open === String(number) &&
        seen.selected === selected &&
        zoomOf(seen.view) >= 0.85 &&
        isOnDesk(seen.marks[ number ], seen),
    );
  }
  check(
    'a link to a comment on an arrow and on both empty spots, opened cold: it is in sight at a size to read',
    links.every(Boolean),
    links,
  );

  const { size } = (await view()).parts.s1;
  await edit('map', {
    does: 'change',
    part: 's1',
    set:  { size: [ size[ 0 ], size[ 1 ] - 24 ] },
  });
  await open('/canvas/map/comment/3');
  const smaller = await look();
  const frame = await boxOf('s1');
  await edit('map', { does: 'change', part: 's1', set: { size } });
  check(
    'a comment on an empty spot stays in its section when that gets smaller',
    smaller.marks[ 3 ].y + smaller.marks[ 3 ].h / 2 <= frame.y + frame.h + 14,
    smaller.marks[ 3 ],
    frame,
  );

  const { arrival, unsent } = await view();
  const fresh = await look();
  const isPressed = await pressButton('wake an agent');
  const sent = await until(view, (seen) => seen.unsent === 0);
  const missed = await until(look, ({ list }) => list?.includes('called at'));
  // by the list, with no `wait`: that is how most agents read
  await post('/map/comments/read', { by: 'kit' });
  const told = await until(look, ({ list }) => list?.includes('read by an'));
  check(
    'one line answers whether his words arrived: new and to be read, called with nobody there, read at a time',
    unsent > arrival.comments &&
      fresh.list.includes(`${ arrival.comments } new, any agent can read`) &&
      isPressed &&
      sent.unsent === 0 &&
      /called at \d\d:\d\d, nobody listens now/u.test(missed.list) &&
      /read by an agent at \d\d:\d\d/u.test(told.list),
    unsent,
    fresh.list,
    missed.list,
    told.list,
  );

  // two tabs share the words he types, and a tab with nothing to say stays as it is
  await open('/canvas/map');
  ab('tab', 'new', `${ url }/canvas/map`);
  await until(look, (seen) => seen.view !== undefined);
  key('c');
  await until(look, (seen) => seen.pointing);
  const there = await boxOf('b2');
  press([ there.x + 20, there.y + 20 ]);
  await until(look, ({ focus }) => focus?.includes('/open/'));
  type('half a thou');
  await rest(300);
  ab('tab', 't1');
  const other = await look();
  ab('tab', 't2');
  // back in his line, he leaves it: another tab in front ended nothing
  ab('press', 'Escape');
  ab('tab', 'close');
  await open('/canvas/map');
  key('c');
  await until(look, (seen) => seen.pointing);
  press([ there.x + 20, there.y + 40 ]);
  await until(look, ({ focus }) => focus?.includes('/open/'));
  type('on a part that goes');
  await edit('map', { does: 'delete', part: 'b2' });
  ab('press', 'Enter');
  const cutOff = await until(
    async () =>
      (await view()).comments.find(({ words }) =>
        words[ 0 ].text.endsWith('on a part that goes'),
      ),
    Boolean,
  );
  await edit('map', { does: 'undo' });
  check(
    'words he types in one tab open no list in another; on a part deleted under them they land, and it is told as gone',
    other.list === null && cutOff?.place.why === 'its part is gone',
    other,
    cutOff,
  );

  await open('/canvas/map');
  key('c');
  await until(look, (seen) => seen.pointing);
  const words = (await view()).parts.b2.text;
  press([ there.x + there.w - 12, there.y + 40 ]);
  await until(look, ({ focus }) => focus?.includes('/open/'));
  type('no, never this');
  await edit('map', {
    does: 'change',
    part: 'b2',
    set:  { text: 'reworded meanwhile' },
  });
  ab('press', 'Enter');
  const { number } = await until(
    async () =>
      (await view()).comments.find(({ words: said }) =>
        said[ 0 ].text.endsWith('no, never this'),
      ),
    Boolean,
  );
  await open(`/canvas/map/comment/${ number }`);
  const saidThen = () =>
    js(() => document.querySelector('[data-said-then]')?.innerText ?? null);
  const reworded = await until(saidThen, Boolean);
  const listed = execFileSync(
    'node',
    [
      join(import.meta.dirname, '../../../../cli/vellum.ts'),
      'canvas',
      'map',
      'comments',
      '--as',
      'clio',
    ],
    {
      encoding: 'utf8',
      env:      { ...process.env, VELLUM_URL: url },
    },
  );
  await edit('map', { does: 'undo' });
  const asBefore = await until(saidThen, (said) => said === null);
  check(
    'a part reworded while he types about it: he and an agent read what it said then beside today’s words, and nothing once those are back',
    reworded === `it said «${ words }» then` &&
      listed.includes(`it said «${ words }» then`) &&
      listed.includes('reworded meanwhile') &&
      asBefore === null,
    { asBefore, listed, reworded },
  );

  await post('', { name: 'bare', repo: 'frame' });
  ab('open', `${ url }/canvas/bare`);
  await rest(500);
  key('c');
  await rest(200);
  const bare = js(() => ({
    isOff: [ ...document.querySelectorAll('button') ].find(({ textContent }) =>
      textContent.includes('comment'),
    )?.disabled,
    says: document.querySelector('main').innerText,
  }));
  check(
    'with nothing drawn there is nothing to comment on, and the button says so',
    bare.isOff === true && !bare.says.includes('click what you mean'),
    bare,
  );

  await edit('bare', { does: 'add', kind: 'box', part: { text: 'one' } });
  await until(look, (seen) => seen.view !== undefined);
  await rest(400);
  key('c');
  await until(look, (seen) => seen.pointing);
  const only = await boxOf('b1');
  press([ only.x + 20, only.y + 20 ]);
  await until(look, ({ focus }) => focus?.includes('/open/'));
  await edit('bare', { does: 'delete', part: 'b1' });
  await rest(400);
  await edit('bare', { does: 'undo' });
  await until(look, (seen) => seen.view !== undefined);
  await rest(300);
  const again = await look();
  check(
    'a line that went with the whole drawing does not come back by itself',
    again.line === null && !again.pointing,
    again,
  );

  // a server that dies: the words are kept, said, and land once it is back
  await open('/canvas/map');
  const before = (await view()).comments.length;
  const died = new Promise((resolve) => {
    server.on('exit', resolve);
  });
  server.kill('SIGKILL');
  await died;
  key('c');
  await until(look, (seen) => seen.pointing);
  const { x, y } = await boxOf('b2');
  await comment([ x + 20, y + 20 ], 'said with no server');
  const held = await until(look, ({ list }) => list?.includes('not saved'));
  server = await serve();
  const landed = await until(
    view,
    (seen) => seen.comments.length === before + 1,
  );
  check(
    'with the server gone the list comes by itself and says what is not saved; it lands once the server is back',
    held.list?.includes('said with no server') &&
      landed.comments.at(-1)?.spot.part === 'b2',
    held.list,
    landed.comments.length,
  );

  const small = [];
  ab('set', 'viewport', '390', '844');
  await open('/canvas/map/comment/1');
  await rest(300);
  const phone = await look();
  small.push(isOnDesk(phone.marks[ 1 ], phone), phone.list !== null);
  await open('/canvas/map');
  await pressButton('comment');
  await until(look, (seen) => seen.pointing);
  const part = await boxOf('b1');
  press([ part.x + part.w / 2, part.y + part.h / 2 ]);
  const line = await until(look, (seen) => seen.line !== null);
  small.push(line.line.says === 'the log', isOnDesk(line.line, line));
  check(
    'at 390 px: the open comment is in sight above its list, and the line he writes in stands whole in the window',
    small.every(Boolean),
    small,
    phone,
    line,
  );

  ab('set', 'viewport', '1440', '900');
  await post('', { name: 'wide', repo: 'frame' });

  for (const at of [
    [ 0, 0 ],
    [ 70_000, 0 ],
  ])
    await edit('wide', {
      does: 'add',
      kind: 'box',
      part: { at, size: [ 240, 72 ], text: 'end' },
    });
  await edit('wide', {
    does: 'add',
    kind: 'arrow',
    part: { from: 'b1', to: 'b2' },
  });
  await open('/canvas/wide/a1');
  const wide = await until(
    () =>
      js(() => {
        const line = document
          .querySelector('.arrow-selected')
          ?.getBoundingClientRect();
        const heads = document.querySelector('.react-flow__viewport').style
          .transform;

        return {
          isIn:
            line &&
            line.y > 0 &&
            line.y < innerHeight &&
            line.x < 0 &&
            line.right > innerWidth,
          view: heads,
        };
      }),
    ({ isIn }) => isIn,
  );
  check(
    'a link to an arrow 70,000 px long opens on its middle, at a size to see it',
    wide.isIn && zoomOf(wide.view) > 0.5,
    wide,
  );

  const long = 'more words than the box can hold '.repeat(8).trim();
  await open('/canvas/map');
  const under = await boxOf('b3');
  ab('mouse', 'move', String(under.x + 60), String(under.y + under.h / 2));
  await rest(100);
  await edit('map', { does: 'change', part: 'b3', set: { text: long } });
  const hover = await until(
    () =>
      js(
        () =>
          document.querySelector('.react-flow__node[data-id="b3"] span').title,
      ),
    (title) => title === long,
  );
  check(
    'words an agent writes under a mouse that rests show whole on its hover',
    hover === long,
    hover,
  );

  // another drawing takes the name while his words are on their way
  const drawSwap = () =>
    post('', { draw: 'box one: one', name: 'swap', repo: 'frame' });
  const redraw = async () => {
    rmSync(join(root, 'frame/vellum/swap.canvas.json'));
    await drawSwap();
  };
  const startLine = async (words) => {
    await open('/canvas/swap');
    key('c');
    await until(look, (seen) => seen.pointing);
    const one = await js(() => {
      const { x, y } = document
        .querySelector('.react-flow__node')
        .getBoundingClientRect();

      return { x, y };
    });
    press([ one.x, one.y + 220 ]);
    await until(look, ({ focus }) => focus?.includes('/open/'));
    type(words);
  };
  const whys = async (count) =>
    (
      await until(
        () => view('swap'),
        (seen) => seen.comments.length === count,
      )
    ).comments.map(({ place }) => place.why ?? place.is);
  await drawSwap();
  await startLine('typed on the first');
  await redraw();
  await until(
    () => js(() => document.querySelector('[data-id="b2"]') !== null),
    Boolean,
  );
  ab('press', 'Enter');
  const [ typed ] = await whys(1);

  await startLine('kept on the second');
  server.kill('SIGKILL');
  await rest(200);
  ab('press', 'Enter');
  await until(look, ({ list }) => list?.includes('not saved'));
  ab('open', 'about:blank');
  server = await serve();
  await redraw();
  await open('/canvas/swap');
  const [ , late ] = await whys(2);
  check(
    'words on an empty spot stay with the drawing he said them on, when another takes its name before they land',
    [ typed, late ].every((why) => why === 'its drawing is gone'),
    typed,
    late,
  );

  // the cursor is a mark with a tip, and the comment's own mark stands with its tip on that same point
  await open('/canvas/map');
  key('c');
  await until(look, (seen) => seen.pointing);
  const cursorOver = (at) =>
    js(([ x, y ]) => {
      const on = document.elementFromPoint(x, y);
      // the library lays one over the bare desk, with a cursor of its own
      const over = on.matches('.react-flow__pane') ? '::before' : undefined;

      return getComputedStyle(on, over).cursor;
    }, at);
  const tips = [];

  for (const [ step, times ] of [
    [ '+', 3 ],
    [ '-', 3 ],
    [ '-', 3 ],
  ]) {
    for (let one = 0; one < times; one += 1) key(step);
    await rest(500);
    const { desk, marks, view: at } = await look();
    const spot = [ desk.x + desk.w - 60, desk.y + 200 + 40 * tips.length ];
    const box = await boxOf('b1');
    const from = await boxOf('b3');
    const cursors = [
      spot,
      [ box.x + 9, box.y + 9 ],
      // an arrow, beside its words
      [ from.x + from.w + 6, from.y + from.h / 2 ],
    ].map(cursorOver);
    press(spot);
    await until(look, ({ focus }) => focus?.includes('/open/'));
    type(`tip ${ tips.length }`);
    ab('press', 'Enter');
    const { marks: now } = await until(
      look,
      (seen) => Object.keys(seen.marks).length > Object.keys(marks).length,
    );
    const mark = Object.entries(now).find(([ id ]) => !(id in marks))?.[ 1 ];
    tips.push({
      isOurs: cursors.every((one) => one.includes('svg')),
      off:    mark && Math.hypot(mark.x - spot[ 0 ], mark.y + mark.h - spot[ 1 ]),
      zoom:   zoomOf(at),
    });
  }
  ab('press', 'Escape');
  await until(look, (seen) => !seen.pointing);
  const isBack = !cursorOver([ 700, 850 ]).includes('svg');
  check(
    'the comment cursor is ours, and a comment stands with its tip within 1 px of where the cursor’s was, at three zooms; out of it the old one is back',
    tips.length === 3 &&
      tips.every(({ isOurs, off }) => isOurs && off <= 1) &&
      isBack,
    tips,
    isBack,
  );
  await open('/canvas/map/comments');
  const rows = await until(
    () =>
      js(() =>
        [ ...document.querySelectorAll('[data-comment]') ].map((row) => ({
          first: row.innerText.split('\n').find(Boolean),
          isLast:
            Math.abs(
              row.querySelector(':scope > a').getBoundingClientRect().bottom -
                row.getBoundingClientRect().bottom,
            ) <= 1,
          topic: row.querySelector('[data-topic]')?.innerText.split('\n')[ 0 ],
        })),
      ),
    ({ length }) => length > 3,
  );
  check(
    'a comment begins with its topic, and what it is on stands last',
    rows.length > 3 &&
      rows.every(
        ({ first, isLast, topic }) => topic && first === topic && isLast,
      ),
    rows,
  );

  // on a drawing of its own, so no count above moves
  await post('', { draw: 'box one: one', name: 'pictures', repo: 'frame' });
  await open('/canvas/pictures');
  key('c');
  await until(look, (seen) => seen.pointing);
  const one = await boxOf('b1');
  press([ one.x + 20, one.y + 20 ]);
  await until(look, ({ focus }) => focus !== null);
  type('like this');
  paste('', 'image.png');
  await until(
    () => js(() => document.querySelectorAll('[data-picture] img').length),
    (count) => count === 1,
  );
  ab('press', 'Enter');
  const { comments: withPicture } = await until(
    () => view('pictures'),
    (seen) => seen.comments.length === 1,
  );
  const [ said ] = withPicture[ 0 ]?.words ?? [];
  const { comments: read } = await post('/pictures/comments/read', {
    by: 'clio',
  });
  const dir = join(root, 'data/canvases/frame/pictures/pictures');
  check(
    'a new comment takes a picture too: it lies among the drawing’s own files, out of the repo, and an agent gets its path',
    said?.text === 'like this' &&
      said.pictures?.length === 1 &&
      readdirSync(dir).join() === said.pictures[ 0 ] &&
      read[ 0 ].words[ 0 ].pictures[ 0 ] === join(dir, said.pictures[ 0 ]),
    said,
    read,
  );
} finally {
  ab('close');
  server?.kill('SIGKILL');
  rmSync(root, { force: true, recursive: true });
}
tally('canvas talk');
