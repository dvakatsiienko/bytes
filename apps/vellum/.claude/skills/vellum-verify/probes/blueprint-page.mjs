/**
 * A drawing on the page, by a real browser: `node blueprint-page.mjs <port> [look|git]`.
 * look: the words' size at both widths and themes, an agent's edits live in two
 * windows while his view stays, the keys, and that no key and no hand changes the
 * file. git: what a checkout, a merge, a hand or a dead server does under an open
 * page. All in its own temp folder. Exit 1 on a miss.
 */
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { openRoom } from './blueprint-room.mjs';
import { app, drive } from './drive.mjs';

const one = await openRoom({
  parts: [ 'look', 'git' ],
  repos: [ 'frame', 'bytes' ],
});
const {
  ab,
  call,
  check,
  close,
  fileOf,
  js,
  key,
  kill,
  part,
  port,
  press,
  rest,
  root,
  serve,
  until,
  url,
} = one;
const two = drive(port, join(root, 'none'), `blueprint-page-${ port }-two`);
let edits = 0;
const edit = (name, asked) => {
  edits += 1;

  return call(`/${ name }/edit`, { id: `e${ edits }`, ...asked });
};
const LONG = 'more words than a box can hold '.repeat(10).trim();
const box = (name, at, text, more = {}) =>
  edit(name, {
    does: 'add',
    kind: 'box',
    part: { at, size: [ 240, 72 ], text, ...more },
  });
const arrow = (name, from, to, more = {}) =>
  edit(name, { does: 'add', kind: 'arrow', part: { from, to, ...more } });

/** what is in the window: each part with its place, its words' size in window px, and the view */
const look = (window = one) =>
  window.js(() => {
    const view = document.querySelector('.react-flow__viewport')?.style
      .transform;
    const zoom = Number(/scale\((?<zoom>[\d.]+)\)/u.exec(view)?.groups?.zoom);

    return {
      arrows: [ ...document.querySelectorAll('.react-flow__edge') ].map(
        ({ dataset }) => dataset.id,
      ),
      notice: document.querySelector('[data-notices]')?.innerText ?? '',
      parts:  Object.fromEntries(
        [ ...document.querySelectorAll('.react-flow__node') ].map((node) => [
          node.dataset.id,
          `${ node.style.transform } ${ node.innerText }`,
        ]),
      ),
      path: location.pathname,
      selected:
        document.querySelector('[data-selected]')?.closest('[data-id]')?.dataset
          .id ?? null,
      smallest: Math.min(
        ...[ ...document.querySelectorAll('.react-flow__viewport span') ]
          .filter(({ textContent }) => textContent.trim() !== '')
          .map(
            (words) =>
              Number.parseFloat(getComputedStyle(words).fontSize) * zoom,
          ),
      ),
      view,
      zoom,
    };
  });
const middleOf = (id) =>
  js((wanted) => {
    const { height, width, x, y } = document
      .querySelector(`.react-flow__node[data-id="${ wanted }"]`)
      .getBoundingClientRect();

    return [ x + width / 2, y + height / 2 ];
  }, id);
const open = async (path, window = one) => {
  window.ab('open', `${ url }${ path }`);
  await until(
    () => look(window),
    ({ view }) => view !== undefined,
  );
  await rest(250);
};
/** the contrast of every word on what lies under it, the least of them */
const leastContrast = () =>
  js(() => {
    const paint = document
      .createElement('canvas')
      .getContext('2d', { willReadFrequently: true });
    const rgb = (colour) => {
      paint.clearRect(0, 0, 1, 1);
      paint.fillStyle = colour;
      paint.fillRect(0, 0, 1, 1);

      return paint.getImageData(0, 0, 1, 1).data;
    };
    const light = (colour) => {
      const [ r, g, b ] = [ ...rgb(colour) ].slice(0, 3).map((value) => {
        const part = value / 255;

        return part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;
      });

      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const desk = getComputedStyle(document.body).getPropertyValue('--desk');
    const under = (from) => {
      for (let node = from; node; node = node.parentElement) {
        const { backgroundColor } = getComputedStyle(node);
        if (rgb(backgroundColor)[ 3 ] === 255) return backgroundColor;
      }

      return desk;
    };

    return Math.min(
      ...[ ...document.querySelectorAll('.react-flow__viewport span') ]
        .filter(({ textContent }) => textContent.trim() !== '')
        .map((words) => {
          const [ a, b ] = [
            light(getComputedStyle(words).color),
            light(under(words)),
          ];

          return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
        }),
    );
  });

const drawGrid = async (name) => {
  await call('', { name, repo: 'frame' });

  for (let n = 0; n < 12; n += 1)
    await box(name, [ (n % 4) * 304, Math.floor(n / 4) * 136 ], `part ${ n + 1 }`);
  await arrow(name, 'b1', 'b2', { text: 'sends' });
  await arrow(name, 'b2', 'b6');
};

const lookPart = async () => {
  await drawGrid('map');

  for (const theme of [ 'light', 'dark' ]) {
    ab('set', 'media', theme);
    ab('set', 'viewport', '1440', '900');
    await open('/blueprint/map');
    const wide = look();
    const contrast = leastContrast();
    ab('set', 'viewport', '390', '844');
    await open('/blueprint/map');
    const phone = look();
    press(middleOf('b7'));
    await rest(400);
    const pressed = look();
    if (theme === 'light') {
      await open('/blueprint/map');
      await edit('map', {
        does: 'add',
        kind: 'section',
        part: { at: [ 0, 1000 ], size: [ 520, 200 ], text: 'a section' },
      });
      await until(
        () => look(),
        ({ parts }) => parts.s1 !== undefined,
      );
      key('f');
      await rest(400);
      press(middleOf('s1'));
      await rest(400);
      const wideAs = js(
        () =>
          document
            .querySelector('.react-flow__node[data-id="s1"]')
            .getBoundingClientRect().width,
      );
      check(
        'at 390, a press on a section brings it to the width of the window',
        wideAs > 320 && wideAs <= 390,
        wideAs,
      );
      await edit('map', { does: 'delete', part: 's1' });
    }
    check(
      `${ theme }: twelve parts, the smallest words ${ wide.smallest.toFixed(1) } px when all fit at 1440, contrast ${ contrast.toFixed(1) }; at 390 ${ phone.smallest.toFixed(1) } px, ${ (14 * pressed.zoom).toFixed(1) } px after one press`,
      wide.smallest >= 11 &&
        contrast >= 4.5 &&
        14 * pressed.zoom >= 12 &&
        pressed.selected === 'b7',
      wide,
      pressed,
    );
  }

  // presses that come while the view still travels: each counts
  ab('set', 'viewport', '1440', '900');
  await open('/blueprint/map');
  const quick = async (name, times, shiftKey = false) => {
    const where = () => {
      const { a, e } = new DOMMatrix(
        document.querySelector('.react-flow__viewport').style.transform,
      );

      return { x: e, zoom: a };
    };
    const before = js(where);
    js(
      (pressed, count, isShift) => {
        let left = count;
        const timer = setInterval(() => {
          window.dispatchEvent(
            new KeyboardEvent('keydown', { key: pressed, shiftKey: isShift }),
          );
          left -= 1;
          if (left === 0) clearInterval(timer);
        }, 33);
      },
      name,
      times,
      shiftKey,
    );
    await rest(times * 33 + 500);
    const after = js(where);

    return { by: after.x - before.x, ratio: after.zoom / before.zoom };
  };
  const zoomed = await quick('-', 4);
  const slid = await quick('ArrowRight', 10, true);
  check(
    'keys pressed faster than the view travels: four «-» are four steps, ten ⇧→ are ten',
    Math.abs(zoomed.ratio - 0.8 ** 4) < 0.01 && Math.abs(slid.by + 1200) < 2,
    zoomed,
    slid,
  );

  // one notch alone: the library tells of its start and of no move
  key('f');
  await rest(400);
  ab('mouse', 'move', '700', '450');
  const rested = look().view;
  ab('mouse', 'wheel', '30', '20');
  await rest(300);
  const notched = look().view;
  const stepped = await quick('ArrowRight', 1, true);
  check(
    'one notch of the wheel, then a key: the key goes on from there',
    rested !== notched && Math.abs(stepped.by + 120) < 1,
    rested,
    notched,
    stepped,
  );

  await call('', { name: 'kinds', repo: 'frame' });
  await edit('kinds', {
    does: 'add',
    kind: 'screen',
    part: { at: [ 0, 0 ], screen: 'demo/a.dc.html', size: [ 240, 96 ], text: '' },
  });
  await edit('kinds', {
    does: 'add',
    kind: 'screen',
    part: {
      at:     [ 0, 200 ],
      screen: 'demo/a.dc.html',
      size:   [ 240, 96 ],
      text:   'the screen of a design',
    },
  });
  await box('kinds', [ 400, 0 ], 'small', { size: [ 4, 4 ] });
  await open('/blueprint/kinds');
  const kinds = js(() => {
    const small = document
      .querySelector('.react-flow__node[data-id="b1"] > [data-id]')
      .getBoundingClientRect();
    const zoom = new DOMMatrix(
      getComputedStyle(document.querySelector('.react-flow__viewport'))
        .transform,
    ).a;

    return {
      screens: [ 'd1', 'd2' ].map(
        (id) =>
          document.querySelector(`.react-flow__node[data-id="${ id }"]`)
            .innerText,
      ),
      frames: document.querySelectorAll('iframe').length,
      link:   document.querySelector('.react-flow__attribution a')?.href ?? '',
      small:  [ small.width / zoom, small.height / zoom ],
    };
  });
  check(
    "a design’s screen is a box with its name, and says what it is once, a tiny part is drawn as large as it is, the library's link is there",
    kinds.screens[ 0 ].includes('demo/a.dc.html') &&
      kinds.screens[ 0 ].includes('screen of a design') &&
      kinds.screens[ 1 ].trim() === 'the screen of a design' &&
      kinds.frames === 0 &&
      kinds.small.every((side) => Math.abs(side - 4) < 0.5) &&
      kinds.link.includes('reactflow'),
    kinds,
  );
  await edit('kinds', { does: 'delete', part: 'b1' });
  await edit('kinds', { does: 'delete', part: 'd1' });
  await edit('kinds', { does: 'delete', part: 'd2' });
  const bare = await until(
    () =>
      js(() => ({
        parts: document.querySelectorAll('.react-flow__node').length,
        words: document.querySelector('.drawing').innerText,
      })),
    ({ parts }) => parts === 0,
  );
  check(
    'the last part deleted under an open page: the drawing is empty, and no words say so',
    bare.parts === 0 && !bare.words.includes('nothing is drawn'),
    bare,
  );
  await box('kinds', [ 6000, 5000 ], 'far off');
  await until(
    () => look(),
    ({ parts }) => parts.b2 !== undefined,
  );
  const [ farX, farY ] = middleOf('b2');
  check(
    'the next first part, far from the last one: in the middle of the window',
    Math.abs(farX - 720) < 5 && Math.abs(farY - 450) < 5,
    farX,
    farY,
  );

  // what a link opens on, and what stays when he lets go of it
  await call('', { name: 'far', repo: 'frame' });
  await box('far', [ 0, 3000 ], 'one end');
  await box('far', [ 3000, 0 ], LONG);
  await arrow('far', 'b1', 'b2');
  await open('/blueprint/far/a1');
  const line = js(() => {
    const path = document.querySelector('.react-flow__edge-path');
    const at = path.getScreenCTM();

    return Array.from({ length: 201 }, (_, step) =>
      path
        .getPointAtLength((path.getTotalLength() * step) / 200)
        .matrixTransform(at),
    ).filter(({ x, y }) => x > 0 && y > 0 && x < innerWidth && y < innerHeight)
      .length;
  });
  check(
    'a link to a long arrow: all of its line is in sight',
    line === 201,
    line,
  );
  await open('/blueprint/far/b2');
  const opened = look();
  key('?');
  key('Escape');
  const kept = look();
  key('Escape');
  await rest(300);
  ab('set', 'viewport', '1340', '900');
  await rest(300);
  const let_go = look();
  check(
    'esc puts the keys away and his part stays; the next one lets go of it, and a narrower window keeps his place',
    kept.selected === 'b2' &&
      let_go.selected !== 'b2' &&
      let_go.view === opened.view,
    opened,
    kept,
    let_go,
  );
  ab('mouse', 'move', ...middleOf('b2').map(String));
  await rest(100);
  const hint = js(
    () => document.querySelector('[data-id="b2"] span[title]')?.title ?? '',
  );
  check(
    'words that are cut show whole on a hover, after a link to them too',
    hint === LONG,
    hint,
  );
  await open('/blueprint/later');
  await call('', { name: 'later', repo: 'frame' });
  await box('later', [ 0, 0 ], 'made after');
  const tab = await until(
    () => js(() => document.title),
    (title) => title === 'later · vellum',
    15_000,
  );
  check(
    'a drawing made under its open link: the tab has its name',
    tab === 'later · vellum',
    tab,
  );
  ab('set', 'viewport', '1440', '900');

  // his own place, zoom and part, while an agent draws; two windows, since one behind the other asks more slowly
  ab('set', 'viewport', '1440', '900');
  two.ab('set', 'viewport', '1100', '800');
  await open('/blueprint/map');
  await open('/blueprint/map', two);
  press(middleOf('b6'));
  ab('mouse', 'move', '900', '700');
  ab('mouse', 'wheel', '60', '35');
  key('+');
  await rest(400);
  const mine = look();
  const slow = [];
  const changes = [
    [
      'added',
      () => box('map', [ 0, 408 ], 'a new one'),
      ({ parts }) => parts.b13?.includes('a new one'),
    ],
    [
      'changed',
      () =>
        edit('map', {
          does: 'change',
          part: 'b1',
          set:  { text: 'other words' },
        }),
      ({ parts }) => parts.b1.includes('other words'),
    ],
    [
      'moved',
      () => edit('map', { at: [ 304, 408 ], does: 'move', part: 'b13' }),
      ({ parts }) => parts.b13?.includes('304px'),
    ],
    [
      'connected',
      () => arrow('map', 'b13', 'b9'),
      ({ arrows }) => arrows.includes('a3'),
    ],
    [
      'deleted',
      () => edit('map', { does: 'delete', part: 'b13' }),
      ({ arrows, parts }) => !parts.b13 && !arrows.includes('a3'),
    ],
  ];

  for (const [ what, act, isSeen ] of changes) {
    const start = performance.now();
    await act();
    const seen = await Promise.all(
      [ one, two ].map(async (window) => {
        while (!isSeen(look(window)) && performance.now() - start < 3000)
          await rest(20);

        return performance.now() - start;
      }),
    );
    slow.push([ what, Math.round(Math.max(...seen)) ]);
  }
  const after = look();
  check(
    `five edits, each on both windows: ${ slow.map(([ what, ms ]) => `${ what } ${ ms } ms`).join(', ') }; his view and his part stay`,
    slow.every(([ , ms ]) => ms <= 1000) &&
      after.view === mine.view &&
      after.selected === 'b6' &&
      mine.selected === 'b6',
    mine,
    after,
  );

  // a look at it writes nothing
  await open('/blueprint/map/b6');
  const before = [ readFileSync(fileOf('map')), look() ];
  const at = middleOf('b6');

  key('Enter');
  press(at);
  press(at);
  // on the bare desk, with the hand; esc only leaves the line that Enter opened
  key('Escape');
  key('h');
  ab('mouse', 'move', '700', '780');
  ab('mouse', 'down');
  ab('mouse', 'move', '640', '720');
  ab('mouse', 'up');
  await rest(400);
  const dragged = look();
  key('v');

  for (const name of [ 'ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp' ])
    key(name);
  await rest(400);
  const walked = look();
  check(
    'Enter, two clicks and the arrows on a selected part, and a drag on the desk with the hand: the file’s bytes and every part the same, the drag moved the view',
    readFileSync(fileOf('map')).equals(before[ 0 ]) &&
      JSON.stringify(walked.parts) === JSON.stringify(before[ 1 ].parts) &&
      dragged.view !== before[ 1 ].view &&
      dragged.selected === 'b6' &&
      walked.selected === 'b6',
    before[ 1 ],
    dragged,
    walked,
  );

  // by keys alone: into a section, over its parts, out again
  await call('', { name: 'nest', repo: 'bytes' });
  await edit('nest', {
    does: 'add',
    kind: 'section',
    part: { at: [ 0, 0 ], size: [ 640, 200 ], text: 'a section' },
  });
  await box('nest', [ 24, 64 ], 'left', { in: 's1' });
  await box('nest', [ 376, 64 ], 'right', { in: 's1' });
  await box('nest', [ 760, 64 ], 'outside');
  const onTray = [];

  for (const theme of [ 'light', 'dark' ]) {
    ab('set', 'media', theme);
    await open('/blueprint/nest');
    onTray.push(leastContrast());
  }
  check(
    `words in a section, contrast ${ onTray.map((one) => one.toFixed(1)).join(' and ') }`,
    onTray.every((one) => one >= 4.5),
    onTray,
  );
  const way = [];

  for (const name of [
    'ArrowLeft',
    'Enter',
    'ArrowRight',
    'ArrowRight',
    'ArrowLeft',
    'Enter',
    'Escape',
    'Escape',
  ]) {
    key(name);
    await rest(60);
    way.push(look().selected);
  }
  const still = look();
  key('-');
  await rest(300);
  const smaller = look();
  key('f');
  await rest(300);
  const whole = look();
  js(() => {
    document.body.dispatchEvent(
      new KeyboardEvent('keydown', {
        bubbles:  true,
        key:      'ArrowDown',
        shiftKey: true,
      }),
    );
  });
  await rest(300);
  const panned = look();
  check(
    `the keys walk: ${ way.join(' ') }; zoom, fit and pan`,
    way.join() === 's1,b1,b2,b3,s1,b1,s1,' &&
      smaller.zoom < still.zoom &&
      whole.view === still.view &&
      panned.zoom === whole.zoom &&
      panned.view !== whole.view,
    way,
    [ still, smaller, whole, panned ].map(({ view }) => view),
  );

  ab('open', `${ url }/blueprint`);
  await rest(500);
  const list = js(() =>
    [ ...document.querySelectorAll('main a[href]') ].map((link) =>
      link.getAttribute('href'),
    ),
  );
  check(
    'the list has both blueprints and the way to the designs',
    [ '/', '/blueprint/map', '/blueprint/nest' ].every((path) =>
      list.includes(path),
    ),
    list,
  );
};

const gitPart = async () => {
  const repo = join(root, 'frame');
  const git = (...args) =>
    execFileSync(
      'git',
      [
        '-c',
        'user.name=x',
        '-c',
        'user.email=x@x',
        '-c',
        'commit.gpgsign=false',
        '-c',
        'core.hooksPath=/dev/null',
        ...args,
      ],
      { cwd: repo, encoding: 'utf8', stdio: 'pipe' },
    );
  git('init', '-qb', 'main');
  git('commit', '-qm', 'none', '--allow-empty');
  git('branch', 'bare');
  await drawGrid('map');
  git('add', '.');
  git('commit', '-qm', 'one');
  await open('/blueprint/map/b6');
  const start = look();
  const cli = () => {
    try {
      return execFileSync(
        process.execPath,
        [ 'cli/vellum.ts', 'blueprint', 'map', 'change', 'b1', 'late' ],
        {
          cwd:      app,
          encoding: 'utf8',
          env:      { ...process.env, VELLUM_URL: url },
          stdio:    'pipe',
        },
      );
    } catch (error) {
      return error.stderr;
    }
  };
  const text = readFileSync(fileOf('map'), 'utf8');
  /** does it, waits until the page says so, and reads what an edit makes of the file */
  const under = async (
    what,
    act,
    says,
    isDrawn = (now) =>
      JSON.stringify(now.parts) === JSON.stringify(start.parts),
  ) => {
    const began = performance.now();
    act();
    const now = await until(look, (seen) =>
      says === ''
        ? seen.notice === '' && isDrawn(seen)
        : seen.notice.includes(says),
    );
    const ms = Math.round(performance.now() - began);
    let is;
    try {
      is = readFileSync(fileOf('map'));
    } catch {}
    const told = says === '' ? '' : cli();
    let then;
    try {
      then = readFileSync(fileOf('map'));
    } catch {}
    const isSame =
      says === '' ||
      (is === undefined ? then === undefined : then?.equals(is) === true);
    check(
      `${ what }: ${ says === '' ? 'the page is well again' : `«${ now.notice.replaceAll('\n', ' ') }»` }, ${ ms } ms`,
      ms <= 2000 &&
        (says === '' ? now.notice === '' : now.notice.includes(says)) &&
        isDrawn(now) &&
        now.view === start.view &&
        (says === '' || told.includes(says)) &&
        isSame,
      now,
      told,
    );
  };
  const put = (next) => () => writeFileSync(fileOf('map'), next);
  await under(
    'a branch without the blueprint',
    () => git('checkout', '-q', 'bare'),
    'its file is gone',
  );
  await under('back on its branch', () => git('checkout', '-q', 'main'), '');
  await under(
    'a hand edit',
    put(text.replace('part 12', 'by hand')),
    '',
    ({ parts }) => parts.b12.includes('by hand'),
  );
  await under('the edit undone by git', () => git('checkout', '-q', '.'), '');
  await under(
    'half merged',
    put(text.replace('\n"b2"', '\n<<<<<<< HEAD\n"b2"')),
    'line 5: a merge left its marks',
  );
  await under(
    'a slip of a hand',
    put(text.replace('\n"b2": {', '\n"b2": ')),
    'line 5 is no json',
  );
  await under(
    'one part twice after a merge',
    put(text.replace('"b3":', '"b2":')),
    'b2 stands twice',
  );
  await under(
    'a newer version',
    put(text.replace('"version": 1', '"version": 99')),
    'newer than this vellum',
  );
  await under('an empty file', put(''), 'its file is empty');
  await under('the file again', put(text), '');

  // a file that is empty for a moment is somebody writing it
  const flashes = [];
  writeFileSync(join(root, 'whole'), text);
  put('')();
  // from outside: every look below holds this process up
  spawn('sh', [
    '-c',
    `sleep 0.15; cp '${ join(root, 'whole') }' '${ fileOf('map') }'`,
  ]);

  for (const until = performance.now() + 900; performance.now() < until;)
    flashes.push(look().notice);
  check(
    'an empty file for 150 ms: nothing is said',
    flashes.every((notice) => notice === ''),
    flashes,
  );

  put(text.replace('"from":"b2","to":"b6"', '"from":"b2","to":"b99"'))();
  const loose = await until(look, ({ notice }) =>
    notice.includes('a2 lost its end'),
  );
  await edit('map', { does: 'change', part: 'b3', set: { text: 'later' } });
  const later = await until(look, ({ parts }) => parts.b3.includes('later'));
  check(
    `an arrow to a part that is not there: «${ loose.notice.replaceAll('\n', ' ') }», not drawn, and in the file after the next edit`,
    loose.notice.includes('a2') &&
      !later.arrows.includes('a2') &&
      later.arrows.includes('a1') &&
      readFileSync(fileOf('map'), 'utf8').includes('"b99"'),
    loose,
  );

  await edit('map', { does: 'delete', part: 'b6' });
  const gone = await until(look, ({ parts }) => !parts.b6);
  await edit('map', { does: 'undo' });
  const back = await until(look, ({ parts }) => parts.b6 !== undefined);
  check(
    'his selected part is deleted: none is selected, the page names it, the view stays; given back it is selected again',
    gone.selected === null &&
      gone.notice.includes('b6') &&
      gone.view === start.view &&
      back.selected === 'b6',
    gone,
    back,
  );

  mkdirSync(join(root, 'bytes/vellum'));
  writeFileSync(join(root, 'bytes/vellum/map.blueprint.json'), text);
  const doubled = await until(look, ({ notice }) =>
    notice.includes('frame and in bytes'),
  );
  rmSync(join(root, 'bytes/vellum'), { recursive: true });
  const single = await until(
    look,
    ({ notice }) => !notice.includes('frame and in bytes'),
  );
  check(
    'the name in both repos: said over the last drawing, and gone once one is renamed',
    doubled.notice.includes('frame and in bytes') &&
      doubled.parts.b1 !== undefined &&
      !single.notice.includes('in bytes'),
    doubled,
    single,
  );

  await kill();
  const dead = await until(look, ({ notice }) =>
    notice.includes('does not answer'),
  );
  await serve();
  const alive = await until(
    look,
    ({ notice }) => !notice.includes('does not answer'),
  );
  check(
    'a dead server: said over the drawing, and gone by itself when it is back',
    dead.notice.startsWith('the local server does not answer\n') &&
      !dead.notice.includes('last good') &&
      dead.parts.b1 !== undefined &&
      !alive.notice.includes('does not answer') &&
      alive.view === start.view,
    dead,
    alive,
  );

  // a drawing and a design this tab has not read yet, while the server is dead: each try is a first read anew
  for (const [ what, path ] of [
    [ 'a drawing', '/blueprint/second' ],
    [ 'a design', '/shop' ],
  ]) {
    await open('/blueprint/map');
    await kill();
    js((to) => {
      const seen = { asked: 0, blank: 0, said: 0 };
      window.firstReads = seen;
      const { fetch } = window;
      window.fetch = (...asked) => {
        if (String(asked[ 0 ]).endsWith(to.split('/').at(-1))) seen.asked += 1;

        return fetch(...asked);
      };
      const read = () => {
        const isSaid = document.body.innerText.includes('does not answer');
        if (isSaid) seen.said += 1;
        else if (seen.said > 0) seen.blank += 1;
      };
      // each thing React puts on the page, one that stands for less than a frame too
      new MutationObserver(read).observe(document.body, {
        characterData: true,
        childList:     true,
        subtree:       true,
      });
      history.pushState(null, '', to);
      dispatchEvent(new PopStateEvent('popstate'));
    }, path);
    const seen = await until(
      () => js(() => window.firstReads),
      ({ asked }) => asked > 3,
      9000,
    );
    check(
      `${ what } opened first with a dead server: said, and it stands through three more tries, with no blank between`,
      seen.asked > 3 && seen.said > 0 && seen.blank === 0,
      seen,
    );
    await serve();
  }
};

try {
  await serve();
  if (part === 'look') await lookPart();
  else await gitPart();
  const errors = ab('errors');
  check('no error in the page', errors === '', errors);
} finally {
  try {
    if (part === 'look') two.ab('close');
  } finally {
    await close();
  }
}
one.tally(`blueprint-page ${ part }`);
