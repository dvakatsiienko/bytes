/**
 * Levels of a drawing: `node canvas-levels.mjs <port>`. Nine tiles, two of them dug, by the real command; opened and closed by
 * mouse and keys; what stands beside it moves aside and comes back; a reload, a link, a comment inside, a dig while he looks; the
 * picture; nine of nine open. The file's bytes never change by looking. All in its own temp folder. Exit 1 on a miss.
 */
import { execFile } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { app, drive } from './drive.mjs';

const port = Number(process.argv[ 2 ]);
if (!port) {
  console.error('canvas-levels: <port>');
  process.exit(2);
}
const root = mkdtempSync(join(tmpdir(), 'vellum-canvas-levels-'));

for (const dir of [ 'frame', 'bytes', 'jobs' ]) mkdirSync(join(root, dir));
const url = `http://localhost:${ port }`;
const { VELLUM_URL: _others, ...inherited } = process.env;
const env = {
  ...inherited,
  PORT:         String(port),
  VELLUM_DATA:  join(root, 'data'),
  VELLUM_JOBS:  join(root, 'jobs'),
  VELLUM_REPOS: `${ join(root, 'frame') }:${ join(root, 'bytes') }`,
};
const { ab, check, js, key, press, rest, tally, until } = drive(
  port,
  join(root, 'jobs/none'),
  `canvas-levels-${ port }`,
);
const textOf = (name) =>
  readFileSync(join(root, 'frame/vellum', `${ name }.canvas.json`), 'utf8');
const vellum = (args, input = '') =>
  new Promise((resolve) => {
    const child = execFile(
      process.execPath,
      [ 'cli/vellum.ts', 'canvas', ...args ],
      { cwd: app, env },
      (error, out, err) =>
        resolve({ code: error?.code ?? 0, err: err.trim(), out: out.trim() }),
    );
    child.stdin.end(input);
  });

const MAP = `level stash: the board
box guard: the guard
box holds: one writer a file
next
level redact: hidden keys
box orbit: his asks
box glide: a lane's way
next
box wind: a fresh start
box quiet: no noise
box hints: small hints
stash -> guard: asks
holds -> redact
orbit -> stash`;
const nine = (word) =>
  Array.from({ length: 9 }, (_, index) =>
    index % 3 === 0 && index > 0
      ? `next\nbox p${ index }: ${ word } ${ index }`
      : `box p${ index }: ${ word } ${ index }`,
  ).join('\n');

/** what is on screen: each part with its place there, the open levels, what is picked, the view */
const look = () =>
  js(() => ({
    note:  document.querySelector('output:not([data-notices])')?.innerText ?? '',
    parts: Object.fromEntries(
      [ ...document.querySelectorAll('.react-flow__node') ].map((node) => {
        const { height, width, x, y } = node.getBoundingClientRect();

        return [
          node.dataset.id,
          { h: height, says: node.innerText, w: width, x, y },
        ];
      }),
    ),
    path: location.pathname,
    picked:
      document.querySelector('[data-selected]')?.closest('[data-id]')?.dataset
        .id ?? null,
    places: Object.fromEntries(
      [ ...document.querySelectorAll('.react-flow__node') ].map((node) => [
        node.dataset.id,
        node.style.transform,
      ]),
    ),
    view: document.querySelector('.react-flow__viewport')?.style.transform,
  }));
const settled = async () => {
  await rest(400);
  let before = JSON.stringify(look());

  for (let tries = 0; tries < 15; tries += 1) {
    await rest(150);
    const now = JSON.stringify(look());
    if (now === before) break;
    before = now;
  }

  return JSON.parse(before);
};
const open = async (path) => {
  ab('open', `${ url }${ path }`);
  await until(
    () => look().view,
    (view) => view !== undefined,
  );

  return settled();
};
const pressPart = async (id, side = 'middle') => {
  const { h, w, x, y } = look().parts[ id ];
  press(side === 'title' ? [ x + 40, y + 20 ] : [ x + w / 2, y + h / 2 ]);

  return settled();
};
const pressFold = async (id) => {
  press(
    js((level) => {
      const { height, width, x, y } = document
        .querySelector(`[data-id="${ level }"] [data-fold]`)
        .getBoundingClientRect();

      return [ x + width / 2, y + height / 2 ];
    }, id),
  );

  return settled();
};
const inkey = async (name) => {
  key(name);

  return settled();
};
const lie = ({ parts }) => {
  const tops = Object.entries(parts).filter(([ id ]) => TOP.includes(id));

  return tops.flatMap(([ a, one ], index) =>
    tops
      .slice(index + 1)
      .filter(
        ([ , two ]) =>
          one.x + 1 < two.x + two.w &&
          two.x + 1 < one.x + one.w &&
          one.y + 1 < two.y + two.h &&
          two.y + 1 < one.y + one.h,
      )
      .map(([ b ]) => `${ a } on ${ b }`),
  );
};
let TOP = [];

try {
  const drawn = await vellum([ 'map', 'draw', 'frame', '-' ], MAP);
  TOP = [ ...drawn.out.matchAll(/^([bs]\d+)~\w+ /gmu) ].map(([ , id ]) => id);
  const dug = await vellum([ 'map', 'dig', 's1', '-' ], nine('part'));
  const more = await vellum([ 'map', 'dig', 's2', '-' ], nine('key'));
  const checked = await vellum([ 'map', 'check' ]);
  const link = `/canvas/map/s1`;
  check(
    'a map of nine is drawn and two of them dug, each answer has the new ids and the link, and nothing reads badly closed or open',
    drawn.code === 0 &&
      dug.out.includes('p0') &&
      dug.out.endsWith(link) &&
      more.code === 0 &&
      checked.code === 0,
    drawn,
    dug,
    checked,
  );
  const bytes = textOf('map');
  const [ first ] = /b\d+(?=~\w+ p0)/u.exec(dug.out);
  const [ second ] = /b\d+(?=~\w+ p0)/u.exec(more.out);
  ab('set', 'viewport', '1440', '900');

  const closed = await open('/canvas/map');
  check(
    'the top view shows nine tiles, a closed one says how much it holds',
    Object.keys(closed.parts).length === 9 &&
      closed.parts.s1.says.includes('9 parts'),
    closed,
  );
  const opened = await pressPart('s1');
  check(
    'a press opens it and picks it, its neighbours stand aside, and all of it is in sight',
    Object.keys(opened.parts).length === 18 &&
      opened.picked === 's1' &&
      lie(opened).length === 0 &&
      opened.parts.s1.x >= 0 &&
      opened.parts.s1.x + opened.parts.s1.w <= 1440 &&
      opened.parts.s1.y + opened.parts.s1.h <= 900,
    lie(opened),
    opened.parts,
  );
  const both = await pressPart('s2');
  check(
    'a second one opens beside it, and no two tiles lie on each other',
    Object.keys(both.parts).length === 27 && lie(both).length === 0,
    lie(both),
  );
  ab('reload');
  const again = await settled();
  check(
    'both are open after a reload',
    Object.keys(again.parts).length === 27,
    Object.keys(again.parts),
  );

  const shut = await pressFold('s2');
  // his zoom stayed, so it may stand out of sight
  await inkey('f');
  await pressPart('s1', 'title');
  const shutBoth = await inkey('x');
  check(
    'its own key closes one, `x` the one that is picked, and with the last one every place is the old one, the view too',
    shut.picked === 's2' &&
      Object.keys(shut.parts).length === 18 &&
      JSON.stringify(shutBoth.places) === JSON.stringify(closed.places) &&
      // the last one: back at the whole, with nothing picked
      shutBoth.picked === null &&
      shutBoth.view === closed.view,
    shut.picked,
    Object.keys(shut.parts).length,
    shutBoth,
  );

  await open('/canvas/map/s1');
  const inside = await inkey('Enter');
  const out = await inkey('Escape');
  check(
    'Enter opens a level and goes in, Esc goes out and closes nothing',
    /^b\d+$/u.test(inside.picked) &&
      !TOP.includes(inside.picked) &&
      Object.keys(inside.parts).length === 18 &&
      out.picked === 's1' &&
      Object.keys(out.parts).length === 18,
    inside.picked,
    out.picked,
  );
  const empties = [];

  // a level with nothing in it stays closed
  await vellum([ 'hollow', 'draw', 'frame', '-' ], 'level one: first\nbox a');

  for (const [ map, id ] of [
    [ 'map', 'b1' ],
    [ 'map', 'a1' ],
    [ 'hollow', 's1' ],
  ]) {
    const at = await open(`/canvas/${ map }/${ id }`);
    const on = await inkey('Enter');
    empties.push([ id, on.note, on.view === at.view, on.path ]);
  }
  check(
    'Enter on a box, an arrow or an empty level says that nothing is inside, and moves nothing',
    empties.every(
      ([ id, note, isStill, path ]) =>
        note === 'nothing inside' && isStill && path.endsWith(id),
    ),
    empties,
  );
  await open('/canvas/map/s1');
  js(() =>
    dispatchEvent(
      new KeyboardEvent('keydown', { bubbles: true, key: 'X', shiftKey: true }),
    ),
  );
  const all = await settled();
  check(
    'shift x closes all of them and shows the whole drawing',
    Object.keys(all.parts).length === 9 && all.view === closed.view,
    all.view,
    closed.view,
  );

  const cold = await open(`/canvas/map/${ second }`);
  check(
    'a cold link to a part one level down opens its level and shows the part',
    cold.picked === second &&
      cold.parts[ second ].x > 0 &&
      cold.parts[ second ].x < 1440 &&
      cold.parts[ second ].y > 0 &&
      cold.parts[ second ].y < 900,
    cold.picked,
    cold.parts[ second ],
  );
  // his other tab closes it, with a part of it picked here
  js(() => {
    const now = JSON.parse(localStorage.getItem('vellum-open:map'));
    localStorage.setItem(
      'vellum-open:map',
      JSON.stringify({ ...now, ids: [] }),
    );
    dispatchEvent(new StorageEvent('storage'));
  });
  const elsewhere = await settled();
  check(
    'closed in another tab it is closed here too, and is what is picked',
    Object.keys(elsewhere.parts).length === 9 && elsewhere.picked === 's2',
    Object.keys(elsewhere.parts).length,
    elsewhere.picked,
  );
  // the same key while he writes is a letter
  await open(`/canvas/map/${ first }`);
  key('c');
  await pressPart(first);
  ab('press', 'x');
  const typed = await settled();
  const line = js(() => [
    document.activeElement.tagName,
    document.activeElement.value,
  ]);
  check(
    '`x` in a line he writes in is a letter, and closes nothing',
    String(line) === 'TEXTAREA,x' &&
      first in typed.parts &&
      !typed.note.includes('stays open'),
    line,
    typed.note,
    typed.path,
  );
  ab('press', 'Backspace');
  ab('press', 'Escape');
  const said = await vellum([
    'map',
    'comments',
    'open',
    '--as',
    'clio',
    first,
    'is this one right?',
  ]);
  const byComment = await open('/canvas/map/comment/1');
  const held = await inkey('x');
  check(
    'a link to a comment one level down opens the level, and closing over it is refused in words',
    said.code === 0 &&
      first in byComment.parts &&
      first in held.parts &&
      held.note.includes('stays open: a comment in it is open'),
    said,
    held.note,
  );
  await open('/canvas/map/b1');
  js(() =>
    dispatchEvent(
      new KeyboardEvent('keydown', { bubbles: true, key: 'X', shiftKey: true }),
    ),
  );
  const counted = await settled();
  check(
    'a closed level says how many comments it holds, and shows no mark of theirs',
    counted.parts.s1.says.includes('9 parts, 1 comment') &&
      js(() => document.querySelectorAll('[data-bubble]').length) === 0,
    counted.parts.s1,
  );
  check('nothing he did changed a byte of the file', textOf('map') === bytes);

  // an agent digs while he looks
  const ids = [ ...dug.out.matchAll(/^(b\d+)~\w+ p\d/gmu) ].map(([ , id ]) => id);
  await vellum([ 'map', 'dig', 's1', '-' ], `gone ${ ids[ 8 ] }`);
  const fewer = await settled();
  check(
    'a dig into a closed level changes its count and nothing else',
    fewer.parts.s1.says.includes('8 parts') &&
      fewer.view === counted.view &&
      JSON.stringify(fewer.places) === JSON.stringify(counted.places),
    fewer.view,
    counted.view,
  );
  await open('/canvas/map/s1');
  const near = await inkey('ArrowRight');
  const middle = Object.entries(near.parts)
    .filter(([ id ]) => id.startsWith('b'))
    .toSorted(([ , a ], [ , b ]) => far(a) - far(b))[ 0 ][ 0 ];
  await vellum([ 'map', 'dig', 's1', '-' ], 'box extra: one that comes later');
  const wider = await settled();
  const [ was, is ] = [ near.parts[ middle ], wider.parts[ middle ] ];
  check(
    'a dig into an open one brings the part in, and what is at the middle of his screen stays put',
    Object.keys(wider.parts).length === Object.keys(near.parts).length + 1,
    middle,
    was,
    is,
  );
  check(
    `the part at the middle moved less than 2 px`,
    Math.hypot(was.x - is.x, was.y - is.y) < 2,
    middle,
    was,
    is,
    near.view,
    wider.view,
  );

  // by keys alone: one stop into the drawing, its own keys inside, and one more leaves it
  js(() => localStorage.removeItem('vellum-open:map'));
  await open('/canvas/map');
  const stop = () =>
    js(() => {
      const one = document.activeElement;
      if (one?.matches('[data-drawing]')) return 'drawing';

      return one?.closest('.react-flow__viewport') ? 'inside it' : 'past it';
    });

  for (let tries = 0; tries < 12 && stop() !== 'drawing'; tries += 1)
    ab('press', 'Tab');
  const reached = await settled();
  const walked = await inkey('ArrowRight');
  await inkey('ArrowLeft');
  const entered = await inkey('Enter');
  const inIt = stop();
  ab('press', 'Tab');
  const past = stop();
  check(
    'Tab leads to the part that is read first, the arrows walk, Enter opens it, and the next Tab leaves the drawing',
    reached.picked === 's1' &&
      TOP.includes(walked.picked) &&
      walked.picked !== 's1' &&
      Object.keys(entered.parts).length > Object.keys(reached.parts).length &&
      inIt === 'drawing' &&
      past === 'past it',
    reached.picked,
    walked.picked,
    entered.picked,
    inIt,
    past,
  );

  // on the way past it: what he reads or writes on a spot that is no part stays open
  await fetch(`${ url }/api/canvases/map/comments`, {
    body: JSON.stringify({
      by:     'dima',
      writes: [
        {
          id:   crypto.randomUUID(),
          kind: 'open',
          spot: { at: [ -120, -60 ] },
          text: 'here',
        },
      ],
    }),
    headers: { 'content-type': 'application/json', origin: url },
    method:  'POST',
  });
  const passes = [];

  for (const path of [ '/comment/2', '/comment/1', '/s2' ]) {
    await open(`/canvas/map${ path }`);

    for (let tries = 0; tries < 25 && stop() !== 'drawing'; tries += 1)
      ab('press', 'Tab');
    passes.push([ stop(), path, (await settled()).path ]);
  }
  check(
    'Tab into the drawing leaves the comment he reads open, on an empty spot too, and what he picked picked',
    passes.every(([ at, was, is ]) => at === 'drawing' && is.endsWith(was)),
    passes,
  );

  // the list beside it, a line in it half typed
  await open('/canvas/map/comment/1');
  const talk = () =>
    js(() => {
      const line = document.querySelector('aside textarea');

      return {
        isHere:   document.activeElement === line,
        isListed: document.querySelector('aside') !== null,
        says:     document.querySelector('aside')?.innerText ?? '',
      };
    });
  ab('focus', 'aside textarea');
  ab('keyboard', 'type', 'half a line');
  await rest(300);
  ab('press', 'Escape');
  await settled();
  const left = talk();
  ab('press', 'Escape');
  await settled();
  const putAway = talk();
  ab('open', `${ url }/canvas/map/comment/1`);
  const kept = await until(talk, ({ says }) => says.includes('half a line'));
  check(
    'Esc in a half typed line leaves the line alone and its words are said, the next one puts the list away',
    left.isListed &&
      !left.isHere &&
      left.says.includes('half a line') &&
      !putAway.isListed &&
      kept.says.includes('half a line'),
    left,
    putAway,
    kept,
  );
  js(() => localStorage.removeItem('vellum-open:map'));

  // the way it begins: the level is empty, he has opened it and looks at it, and the answer to «dig deeper» comes in
  await vellum(
    [ 'deep', 'draw', 'frame', '-' ],
    'box a\nbox b\nbox c\nnext\nbox d\nlevel one: the first\nbox e\nnext\nbox f\nbox g\nbox h',
  );
  const hold = async (draw, id) => {
    const was = (await settled()).parts;
    await vellum([ 'deep', 'dig', 's1', '-' ], draw);
    const now = await settled();
    const at = id(was);

    return [
      at,
      Math.hypot(was[ at ].x - now.parts[ at ].x, was[ at ].y - now.parts[ at ].y),
      Object.keys(now.parts).length,
    ];
  };
  await open('/canvas/deep/s1');

  // the middle still in it, and nearer to what stands on its right, which moves aside
  for (let press = 0; press < 4; press += 1) key('+');

  for (const _press of [ 1, 2 ])
    js(() =>
      dispatchEvent(
        new KeyboardEvent('keydown', {
          bubbles:  true,
          key:      'ArrowRight',
          shiftKey: true,
        }),
      ),
    );
  const empty = await hold(
    'box one: a\nbox two: short\nbox three: row',
    () => 's1',
  );
  await open('/canvas/deep/s1');
  const anew = await hold(
    'next\nbox p1: one\nbox p2: two\nbox p3: three\nbox p4: a longer row, so the short one is laid anew',
    (parts) =>
      Object.entries(parts)
        .filter(([ id ]) => id !== 's1' && Number(id.slice(1)) > 8)
        .toSorted(([ , a ], [ , b ]) => far(a) - far(b))[ 0 ][ 0 ],
  );
  check(
    'dug while it is empty and at the middle of his screen it stays put, and so does what is in it when all of it is laid out anew',
    empty[ 1 ] < 2 && empty[ 2 ] === 12 && anew[ 1 ] < 2 && anew[ 2 ] === 16,
    empty,
    anew,
  );

  // both ends of the zoom, and an edit elsewhere at each
  const ends = [];

  for (const [ sign, words ] of [
    [ '+', 'near' ],
    [ '-', 'far' ],
  ]) {
    for (let press = 0; press < 20; press += 1) key(sign);
    const was = await settled();
    await vellum([ 'deep', 'change', 'b2', words ]);
    const now = await settled();
    ends.push(
      was.view === now.view && Object.keys(now.parts).length === 16,
      now.view,
    );
  }
  check(
    'at both ends of the zoom it stays open, and an edit elsewhere leaves his view',
    ends[ 0 ] && ends[ 2 ] && ends[ 1 ] !== ends[ 3 ],
    ends,
  );
  const put = await vellum([ 'deep', 'move', 'b2', '2000,0' ]);
  await open('/canvas/deep/s1');
  const away = (await settled()).places.b2;
  const home = (await inkey('x')).places.b2;
  check(
    'one moved while the level is open stands aside, and once it is closed it is where it was put',
    put.code === 0 && home.includes('(2000px, 0px)') && away !== home,
    put,
    away,
    home,
  );

  const top = await vellum([ 'map', 'picture' ]);
  const one = await vellum([ 'map', 'picture', 's1' ]);
  check(
    'a picture of the map, and one of a level open',
    top.code === 0 && one.code === 0 && !one.err.includes('too small'),
    top,
    one,
  );
  console.log(`   ${ top.out }\n   ${ one.out }`);

  const full = await vellum([ 'map', 'dig', 's2', '-' ], 'box tenth: too many');
  const moved = await vellum([ 'map', 'move', 'b1', '0,0' ]);
  check(
    'the tenth part of a level and a move on another part are refused by name',
    full.code !== 0 &&
      full.err.includes('would hold 10 parts') &&
      moved.code !== 0 &&
      moved.err.includes('there b1 lies on s1'),
    full,
    moved,
  );

  // nine levels of nine, all of them open
  const words = [
    'one',
    'two',
    'three',
    'four',
    'five',
    'six',
    'seven',
    'eight',
    'nine',
  ];
  await vellum(
    [ 'big', 'draw', 'frame', '-' ],
    words
      .map(
        (word, index) =>
          `${ index % 3 === 0 && index > 0 ? 'next\n' : '' }level ${ word }: the ${ word } tile`,
      )
      // these run round the outermost tiles, and so do their words
      .concat(
        [
          [ 0, 6 ],
          [ 6, 0 ],
          [ 2, 8 ],
          [ 8, 2 ],
          [ 0, 2 ],
          [ 6, 8 ],
        ].map(
          ([ from, to ]) =>
            `${ words[ from ] } -> ${ words[ to ] }: all that it hands over there`,
        ),
      )
      .join('\n'),
  );

  for (const [ index, word ] of words.entries())
    await vellum([ 'big', 'dig', `s${ index + 1 }`, '-' ], nine(word));
  await open('/canvas/big');
  js(() =>
    localStorage.setItem(
      'vellum-open:big',
      JSON.stringify({
        drawing: 0,
        ids:     Array.from({ length: 9 }, (_, index) => `s${ index + 1 }`),
      }),
    ),
  );
  await open('/canvas/big');
  const titles = js(() =>
    [ ...document.querySelectorAll('.part-section > span') ].map((title) => {
      const zoom = Number(
        /scale\((?<zoom>[\d.]+)\)/u.exec(
          document.querySelector('.react-flow__viewport').style.transform,
        ).groups.zoom,
      );

      return {
        cut: title.scrollWidth > title.clientWidth + 1,
        px:  Number.parseFloat(getComputedStyle(title).fontSize) * zoom,
      };
    }),
  );
  const shot = join(tmpdir(), `vellum-levels-${ port }.png`);
  ab('screenshot', shot);
  console.log(`   ${ shot }`);
  check(
    'nine levels of nine, all open and all in sight: each title is 11 px high or more, and whole',
    titles.length === 9 && titles.every(({ cut, px }) => px >= 11 && !cut),
    titles,
  );
  js(() =>
    localStorage.setItem(
      'vellum-open:big',
      JSON.stringify({ drawing: 0, ids: [ 's1', 's3', 's5', 's6', 's7' ] }),
    ),
  );
  await open('/canvas/big');
  const some = js(() => {
    const zoom = Number(
      /scale\((?<zoom>[\d.]+)\)/u.exec(
        document.querySelector('.react-flow__viewport').style.transform,
      ).groups.zoom,
    );

    return [ ...document.querySelectorAll('.react-flow__node [data-id]') ]
      .filter((one) => /^s\d$/u.test(one.dataset.id))
      .map((one) => {
        const title = [ ...one.querySelectorAll('span') ].find((span) =>
          span.textContent.endsWith(' tile'),
        );

        return [
          one.dataset.id,
          Number.parseFloat(getComputedStyle(title).fontSize) * zoom,
          title.scrollWidth > title.clientWidth + 1,
        ];
      });
  });
  check(
    'five of them open and four closed, with arrows round the outermost: the same',
    some.length === 9 && some.every(([ , px, isCut ]) => px >= 11 && !isCut),
    some,
  );

  // a comment on a level's own title, opened by its mark: Enter answers it, and the drawing hears nothing of it
  await vellum(
    [ 'asked', 'draw', 'frame', '-' ],
    'level one: first\nbox a\nnext\nbox b',
  );
  await vellum([ 'asked', 'dig', 's1', '-' ], 'box p: in it\nbox q: too');
  await vellum([
    'asked',
    'comments',
    'open',
    '--as',
    'clio',
    's1',
    'is it right?',
    '--pick',
    'yes',
  ]);
  const isTicked = () =>
    js(() => document.querySelector('[data-tick]')?.ariaPressed);

  for (const isOpened of [ false, true ]) {
    await open('/canvas/asked');
    if (isOpened) {
      await pressPart('s1');

      for (let near = 0; near < 4; near += 1) key('+');
      await settled();
    }
    press(
      js(() => {
        const { height, width, x, y } = document
          .querySelector('[data-bubble]')
          .getBoundingClientRect();

        return [ x + width / 2, y + height / 2 ];
      }),
    );
    // he has moved on a little, so that not all of the level is in the window
    await settled();
    if (isOpened)
      js(() =>
        dispatchEvent(
          new KeyboardEvent('keydown', {
            bubbles:  true,
            key:      'ArrowDown',
            shiftKey: true,
          }),
        ),
      );
    const before = await settled();
    const said = isTicked();
    key('Enter');
    const after = await settled();
    const now = isTicked();
    await vellum([ 'asked', 'change', 'b1', '--text', `new ${ isOpened }` ]);
    const later = await settled();
    check(
      `Enter on a comment of ${ isOpened ? 'an open' : 'a closed' } level answers it, opens nothing, and his view stands still, after an agent's edit too`,
      before.path.includes('/comment/') &&
        Object.keys(before.parts).length === (isOpened ? 5 : 3) &&
        said !== now &&
        Object.keys(later.parts).length === Object.keys(before.parts).length &&
        after.view === before.view &&
        later.view === before.view,
      [ said, now ],
      [ before, after, later ].map(({ parts, path, view }) => [
        Object.keys(parts),
        path,
        view,
      ]),
    );
  }

  // an agent takes the part away under his half-typed words
  await open('/canvas/asked');
  key('c');
  await pressPart('b2');
  js(() => document.execCommand('insertText', false, 'why is it here'));
  const cut = await vellum([ 'asked', 'delete', 'b2' ]);
  await settled();
  ab('press', 'Enter');
  await settled();
  const heard = await vellum([ 'asked', 'comments', '--as', 'clio' ]);
  await open('/canvas/asked/comments');
  const list = js(() => document.body.innerText);
  check(
    'an agent deletes the part he types about: his comment lands, says that the part is gone, and the agent reads it',
    cut.code === 0 &&
      heard.out.includes('why is it here') &&
      heard.out.includes('box: b') &&
      /\bgone\n/u.test(list),
    cut,
    heard.out,
    list.slice(0, 300),
  );
} finally {
  const { pid } = await fetch(`${ url }/api/health`).then(
    (answer) => answer.json(),
    () => ({}),
  );
  if (pid) process.kill(pid, 'SIGKILL');
  ab('close');
  rmSync(root, { force: true, recursive: true });
}
function far({ h, w, x, y }) {
  return Math.hypot(x + w / 2 - 720, y + h / 2 - 450);
}
tally('canvas levels');
