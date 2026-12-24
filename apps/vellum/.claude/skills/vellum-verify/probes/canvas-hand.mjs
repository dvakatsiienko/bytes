/**
 * His hand on a drawing: `node canvas-hand.mjs <port> moves|beside|ends`. `moves`: every kind of part by the mouse, and his words by a
 * double press. `beside`: under a wheel, an agent's edits, by an open level and out of the window. `ends`: every end that is no good one.
 * In its own temp folder. Exit 1 on a miss.
 */
import {
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { serveCanvas } from './canvas-server.mjs';
import { drive } from './drive.mjs';
import { handOn } from './hand.mjs';

const port = Number(process.argv[ 2 ]);
const part = process.argv[ 3 ];
if (!port || ![ 'beside', 'ends', 'moves' ].includes(part)) {
  console.error('canvas-hand: <port> moves|beside|ends');
  process.exit(2);
}
const root = mkdtempSync(join(tmpdir(), 'vellum-canvas-hand-'));
const takes = join(root, 'jobs/own/takes');

for (const dir of [ 'frame', 'jobs/own/replies', 'jobs/own/takes' ])
  mkdirSync(join(root, dir), { recursive: true });
writeFileSync(
  join(takes, 'a.dc.html'),
  '<!doctype html><html><body style="margin:0;height:900px">a</body></html>',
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
const file = join(root, 'frame/vellum/map.canvas.json');
const { ab, check, rest, tally } = drive(
  port,
  join(root, 'jobs/none'),
  `canvas-hand-${ port }`,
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
let edits = 0;
const told = [];
const edit = async (body) => {
  edits += 1;
  const said = await call('/map/edit', {
    by: 'clio',
    id: `clio-${ edits }`,
    ...body,
  });
  if (!said.edit && !said.changes) told.push([ body.does, said ]);

  return said;
};
const filed = async () => (await call('/map')).parts;
const hisEdits = () => {
  const log = readdirSync(join(root, 'data'), { recursive: true }).find((one) =>
    one.endsWith('edits.jsonl'),
  );
  if (!log) return 0;

  return new Set(
    readFileSync(join(root, 'data', log), 'utf8')
      .split('\n')
      .filter((line) => line.includes('"by":"dima"'))
      .map((line) => JSON.parse(line).id),
  ).size;
};

const DRAW = `box you: where you are now
circle ok: it goes well
text note: some words to be selected
board page own/a.dc.html
next
section shop: the shop
  box list: the list
  box cart: the cart
next
level store: the store
  box one: number one
  box two: number two
you -> ok
you -> list: a pick
cart -> one`;
let server;
let hand;
/** the whole picture, as it stands on the screen */
const look = () =>
  hand.js(() => {
    const rect = (node) => {
      const { height, width, x, y } = node.getBoundingClientRect();

      return [ x, y, width, height ].map((one) => Math.round(one * 10) / 10);
    };
    const zoom = Number(
      /scale\((?<by>[\d.]+)\)/u.exec(
        document.querySelector('.react-flow__viewport').style.transform,
      ).groups.by,
    );

    return {
      cursor: getComputedStyle(document.querySelector('.drawing')).cursor,
      isHeld: document.querySelector('[data-in-hand]') !== null,
      landing:
        document.querySelector('[data-landing]') &&
        rect(document.querySelector('[data-landing]')),
      line:  document.querySelector('[data-landing] line') !== null,
      loose: [
        ...document.querySelectorAll('.react-flow__edge path.arrow'),
      ].filter((path) => {
        const matrix = path.getScreenCTM();
        const long = path.getTotalLength();
        const ends = [ 0, long ].map((far) => {
          const { x, y } = path.getPointAtLength(far).matrixTransform(matrix);

          return [ x, y ];
        });

        // each end stands on the edge of a part
        return !ends.every(([ x, y ]) =>
          [ ...document.querySelectorAll('.react-flow__node') ].some((node) => {
            const at = node.getBoundingClientRect();
            const off = Math.max(
              at.left - x,
              x - at.right,
              at.top - y,
              y - at.bottom,
            );

            return Math.abs(off) < 2;
          }),
        );
      }).length,
      parts: Object.fromEntries(
        [ ...document.querySelectorAll('.react-flow__node') ].map((node) => [
          node.dataset.id,
          rect(node),
        ]),
      ),
      path:     location.pathname.replace('/canvas/map', ''),
      selected: getSelection().toString(),
      unsent:   Object.keys(localStorage).filter((key) =>
        key.startsWith('unsent-press/'),
      ).length,
      view: document.querySelector('.react-flow__viewport').style.transform,
      zoom,
    };
  });
/** once nothing moves any more and all is saved */
const settled = async () => {
  let before = '';

  for (let tries = 0; tries < 40; tries += 1) {
    const now = await look();
    const text = JSON.stringify(now);
    if (text === before && now.unsent === 0) return now;
    before = text;
    await rest(120);
  }

  return JSON.parse(before);
};
const open = async (path = '') => {
  ab('open', `${ url }/canvas/map${ path }`);
  hand?.close();
  hand = await handOn(ab, url);

  for (let tries = 0; tries < 50; tries += 1) {
    const isThere = await hand.js(
      () => document.querySelectorAll('.react-flow__node').length > 0,
    );
    if (isThere) break;
    await rest(100);
  }

  return settled();
};
const near = (one, other, by = 2) =>
  one.every((value, index) => Math.abs(value - other[ index ]) <= by);
const same = (before, now, but) =>
  Object.keys(before).filter(
    (id) =>
      !but.includes(id) &&
      JSON.stringify(before[ id ]) !== JSON.stringify(now[ id ]),
  );
const middle = ([ x, y, w, h ]) => [ x + w / 2, y + h / 2 ];
/** where he takes hold of it */
const holdOf = {
  edge:  ([ x, y, w ]) => [ x + w / 2, y + 1 ],
  low:   ([ x, y, w, h ]) => [ x + w / 2, y + h - 5 ],
  title: ([ x, y ]) => [ x + 40, y + 20 ],
};

try {
  server = await serveCanvas({
    ...process.env,
    PORT:         String(port),
    VELLUM_DATA:  join(root, 'data'),
    VELLUM_JOBS:  join(root, 'jobs'),
    VELLUM_REPOS: join(root, 'frame'),
  });
  await call('', { draw: DRAW, name: 'map', repo: 'frame' });
  const made = await filed();
  const id = (words) =>
    Object.keys(made).find(
      (one) => made[ one ].text === words && !made[ one ].from,
    );
  const ids = {
    box:     id('where you are now'),
    circle:  id('it goes well'),
    inside:  id('the list'),
    level:   id('the store'),
    one:     id('number one'),
    page:    Object.keys(made).find((one) => one.startsWith('d')),
    section: id('the shop'),
    text:    id('some words to be selected'),
  };
  ab('set', 'viewport', '1440', '900');
  let now = await open();

  if (part === 'moves') {
    const kinds = [
      [ 'a box', ids.box, holdOf.low ],
      [ 'a circle', ids.circle, holdOf.low ],
      [ 'a text', ids.text, middle ],
      [ 'a board', ids.page, holdOf.low ],
      [ 'a closed level', ids.level, middle ],
      [ 'an open section by its title', ids.section, holdOf.title ],
      [ 'an open section by its edge', ids.section, holdOf.edge ],
      [ 'a part in a section', ids.inside, middle ],
    ];
    const by = [ 61, 37 ];

    for (const [ name, one, grip ] of kinds) {
      const count = hisEdits();
      const was = await filed();
      const before = now;
      const from = grip(before.parts[ one ]);
      const to = [ from[ 0 ] + by[ 0 ], from[ 1 ] + by[ 1 ] ];
      await hand.down(from);
      await hand.go(to);
      const mid = await look();
      await hand.up();
      now = await settled();
      const is = await filed();
      const inside = Object.keys(was).filter((id) => was[ id ].in === one);
      const moved = [ 0, 1 ].map((axis) => is[ one ].at[ axis ] - was[ one ].at[ axis ]);
      check(
        `${ name }: under the mouse all the way, there in the file once he lets go, one edit, picked, and nothing else is elsewhere`,
        mid.isHeld &&
          mid.cursor === 'grabbing' &&
          near(
            mid.parts[ one ].slice(0, 2),
            [ before.parts[ one ][ 0 ] + by[ 0 ], before.parts[ one ][ 1 ] + by[ 1 ] ],
            2 * mid.zoom + 1,
          ) &&
          mid.loose === 0 &&
          now.loose === 0 &&
          same(before.parts, mid.parts, [ one, ...inside ]).length === 0 &&
          is[ one ].pin === true &&
          is[ one ].at.every((at) => at % 4 === 0) &&
          near(
            moved,
            by.map((px) => px / before.zoom),
            3,
          ) &&
          same(was, is, [ one ]).length === 0 &&
          hisEdits() === count + 1 &&
          now.path === `/${ one }` &&
          !now.isHeld &&
          // the view may show it whole, and then all of it moves alike
          (now.view !== before.view ||
            near(now.parts[ one ], mid.parts[ one ], 0.2)),
        { before: before.parts[ one ], mid, moved, now },
        same(before.parts, mid.parts, [ one, ...inside ]),
        same(was, is, [ one ]),
        hisEdits() - count,
      );
    }

    // the room in a section, an arrow, the desk: the drawing moves, and no part of it
    now = await open();
    {
      const count = hisEdits();
      const [ x, y, w, h ] = now.parts[ ids.section ];
      const room = [ x + w - 14, y + h - 14 ];
      const under = await hand.js(
        ([ left, top ]) =>
          getComputedStyle(document.elementFromPoint(left, top)).cursor,
        room,
      );
      await hand.drag(room, [ room[ 0 ] - 60, room[ 1 ] - 30 ]);
      const atEnd = await settled();
      check(
        'a drag in the room of a section moves the drawing, and its cursor said so',
        under === 'grab' &&
          near(atEnd.parts[ ids.section ].slice(0, 2), [ x - 60, y - 30 ], 6) &&
          hisEdits() === count,
        under,
        now.parts[ ids.section ],
        atEnd.parts[ ids.section ],
      );
    }

    // his words, by a double press, picked or not
    for (const [ name, one ] of [
      [ 'a box', ids.box ],
      [ 'a text', ids.text ],
      [ 'a circle', ids.circle ],
    ])
      for (const isPicked of [ false, true ]) {
        now = await open(isPicked ? `/${ one }` : '');
        const count = hisEdits();
        const at = await hand.js((id) => {
          const words = document.querySelector(
            `.react-flow__node[data-id="${ id }"] [data-words]`,
          );
          const range = document.createRange();
          const text = document
            .createTreeWalker(words, NodeFilter.SHOW_TEXT)
            .nextNode();
          range.setStart(text, 1);
          range.setEnd(text, 2);
          const { height, x, y } = range.getBoundingClientRect();

          return [ x + 2, y + height / 2 ];
        }, one);
        await hand.down(at, 1);
        await hand.up(1);
        await hand.down(at, 2);
        const word = (await look()).selected;
        const { zoom } = now;
        await hand.go([ at[ 0 ] + 60 * zoom, at[ 1 ] ]);
        const more = await look();
        await hand.up(2);
        const atEnd = await settled();
        check(
          `${ name }, ${ isPicked ? 'picked' : 'not picked' }: a double press selects a word, a drag from it more of them, and nothing moves`,
          word.length > 0 &&
            more.selected.length > word.length &&
            made[ one ].text.includes(more.selected.trim()) &&
            atEnd.selected === more.selected &&
            !more.isHeld &&
            more.parts[ one ][ 0 ] === atEnd.parts[ one ][ 0 ] &&
            hisEdits() === count,
          { more, atEnd, word },
        );
      }
  }

  if (part === 'beside') {
    // a wheel and a pinch under a drag, and an agent at work
    {
      const from = holdOf.low(now.parts[ ids.box ]);
      const off = [ 0, 1 ].map((axis) => from[ axis ] - now.parts[ ids.box ][ axis ]);
      const to = [ from[ 0 ] + 40, from[ 1 ] + 40 ];
      const isUnder = (seen) =>
        near(
          seen.parts[ ids.box ].slice(0, 2),
          [ 0, 1 ].map((axis) => to[ axis ] - (off[ axis ] * seen.zoom) / now.zoom),
          2 * seen.zoom + 1,
        );
      await hand.down(from);
      await hand.go(to);
      await hand.wheel(40, 60);
      await hand.frame();
      const wheeled = await look();
      await hand.wheel(0, -20, 2);
      await hand.frame();
      const pinched = await look();
      check(
        'a wheel and a pinch in a drag move the drawing, and the part stays under the mouse',
        wheeled.view !== now.view &&
          pinched.zoom > now.zoom &&
          isUnder(wheeled) &&
          isUnder(pinched),
        { now, pinched, to, wheeled },
      );
      const misses = [];
      const work = [
        {
          at:   [ -400, -300 ],
          does: 'add',
          kind: 'box',
          part: { at: [ -400, -300 ], text: 'a new one' },
        },
        { at: [ 900, -400 ], does: 'move', part: ids.circle },
        { does: 'change', part: ids.box, set: { text: 'said anew' } },
        { at: [ 40, 900 ], does: 'move', part: ids.box },
        { does: 'delete', part: ids.text },
        { does: 'dig', draw: 'box three: number three', part: ids.level },
        { does: 'tidy' },
      ];

      for (const { at, ...body } of work) {
        await edit(body.does === 'move' ? { ...body, at } : body);

        for (let looks = 0; looks < 6; looks += 1) {
          await hand.frame();
          const seen = await look();
          if (!isUnder(seen)) misses.push([ body.does, seen.parts[ ids.box ] ]);
        }
      }
      const { zoom } = await look();
      await hand.up();
      now = await settled();
      const is = await filed();
      check(
        'an agent adds, moves, rewords, deletes, digs and tidies under his drag: the part stays under the mouse, and lands where he let go',
        misses.length === 0 &&
          told.length === 0 &&
          is[ ids.box ].text === 'said anew' &&
          !(ids.text in is) &&
          zoom > 0 &&
          is[ ids.box ].pin === true &&
          !now.isHeld,
        misses,
        told,
        is[ ids.box ],
        ids.text in is,
        now.isHeld,
      );
    }

    // beside an open level the screen has room the file has not
    await open(`/${ ids.one }`);
    await hand.key('keyDown', 'f');
    now = await settled();
    const other = Object.keys(now.parts).find(
      (id) =>
        !(id in made) &&
        id !== ids.box &&
        id.startsWith('b') &&
        now.parts[ id ][ 0 ] ===
          Math.min(...Object.values(now.parts).map(([ x ]) => x)),
    );
    {
      const from = holdOf.low(now.parts[ other ]);
      const count = hisEdits();
      const was = await filed();
      await hand.down(from);
      let mid;

      // the keys of the view work in a drag, and closer in the level is large enough to see how far off the place is
      await hand.go([ 720, 450 ]);
      await hand.key('keyDown', '+');
      await rest(400);
      const [ x, y, w, h ] = (await look()).parts[ ids.level ];

      // half of its room is nowhere in the file
      for (const down of [ 0.5, 0.7, 0.9 ])
        for (const along of [ 0.5, 0.7, 0.9, 1.1 ]) {
          if (mid?.line) break;
          await hand.go([ x + w * along, y + h * down ], 2);
          mid = await look();
        }
      await hand.up();
      const atEnd = await settled();
      const is = await filed();
      const gone = [ 0, 1 ].map(
        (axis) => atEnd.parts[ ids.level ][ axis ] - mid.parts[ ids.level ][ axis ],
      );
      check(
        'dropped where an open level only seems to have room: an outline says the place, a line leads to it, it goes there, and nothing else moves',
        mid.landing !== null &&
          mid.line &&
          near(
            atEnd.parts[ other ].slice(0, 2),
            [ mid.landing[ 0 ] + gone[ 0 ], mid.landing[ 1 ] + gone[ 1 ] ],
            2,
          ) &&
          atEnd.landing === null &&
          atEnd.zoom === mid.zoom &&
          Object.keys(mid.parts)
            .filter((id) => id !== other)
            .every((id) =>
              near(
                atEnd.parts[ id ],
                [
                  mid.parts[ id ][ 0 ] + gone[ 0 ],
                  mid.parts[ id ][ 1 ] + gone[ 1 ],
                  ...mid.parts[ id ].slice(2),
                ],
                1,
              ),
            ) &&
          same(was, is, [ other ]).length === 0 &&
          hisEdits() === count + 1,
        { mid, now, atEnd },
        same(was, is, [ other ]),
      );
    }

    // let go outside of his window
    now = await open();
    {
      const from = holdOf.low(now.parts[ other ]);
      await hand.down(from);
      await hand.go([ 1500, 960 ]);
      await hand.up();
      const atEnd = await settled();
      const [ x, y, w, h ] = atEnd.parts[ other ];
      check(
        'let go outside of the window it stands there, and the view shows the whole of it, picked',
        x >= 0 &&
          y >= 0 &&
          x + w <= 1440 &&
          y + h <= 900 &&
          atEnd.path === `/${ other }` &&
          (await filed())[ other ].at[ 0 ] > 0,
        atEnd.parts[ other ],
        atEnd.path,
      );
    }
  }

  if (part === 'ends') {
    const nextWorks = async (one = ids.circle) => {
      const before = await settled();
      const count = hisEdits();
      const from = holdOf.low(before.parts[ one ]);
      await hand.drag(from, [ from[ 0 ] + 24, from[ 1 ] ]);
      const after = await settled();

      return hisEdits() === count + 1 && !after.isHeld;
    };
    const bad = [
      [ 'Esc', () => hand.key('keyDown', 'Escape'), 0 ],
      [
        'a second button',
        async () => {
          await hand.mouse('mousePressed', [ 700, 500 ], {
            button:  'right',
            buttons: 3,
          });
          await hand.mouse('mouseMoved', [ 702, 500 ], { buttons: 3 });
          await hand.mouse('mouseReleased', [ 702, 500 ], {
            button:  'right',
            buttons: 1,
          });
        },
        0,
      ],
      [
        'a press the browser takes away',
        () =>
          hand.js(() => {
            document
              .querySelector('.drawing')
              .dispatchEvent(
                new PointerEvent('pointercancel', { bubbles: true }),
              );
          }),
        0,
      ],
      [
        'a window that loses the focus',
        () => hand.js(() => void dispatchEvent(new Event('blur'))),
        1,
      ],
    ];

    for (const [ name, end, sent ] of bad) {
      const before = await settled();
      const count = hisEdits();
      const from = holdOf.low(before.parts[ ids.box ]);
      await hand.down(from);
      await hand.go([ from[ 0 ] + 80, from[ 1 ] + 40 ]);
      const mid = await look();
      await end();
      await hand.frame();
      const after = await look();
      await hand.go([ from[ 0 ] + 160, from[ 1 ] + 80 ]);
      const later = await look();
      await hand.up();
      const atEnd = await settled();
      const at = sent ? mid : before;
      check(
        `${ name } in a drag: the part ${ sent ? 'stands where it was then, one edit' : 'is back, no edit' }, and the next drag works`,
        mid.isHeld &&
          !after.isHeld &&
          !later.isHeld &&
          near(after.parts[ ids.box ], at.parts[ ids.box ], 1) &&
          near(later.parts[ ids.box ], after.parts[ ids.box ], 0.2) &&
          hisEdits() === count + sent &&
          (sent || atEnd.path === before.path) &&
          (await nextWorks()),
        {
          after:  after.parts[ ids.box ],
          before: before.parts[ ids.box ],
          later:  later.parts[ ids.box ],
          mid:    mid.parts[ ids.box ],
          atEnd,
        },
        hisEdits() - count,
      );
    }

    // his hand shakes, and a drag that ends where it began
    {
      const before = await settled();
      const count = hisEdits();
      const from = holdOf.low(before.parts[ ids.circle ]);
      await hand.drag(from, [ from[ 0 ] + 3, from[ 1 ] ], 2);
      await hand.down(from);
      await hand.go([ from[ 0 ] + 60, from[ 1 ] ]);
      await hand.go(from);
      await hand.up();
      await settled();
      check(
        'a press that shook by 3 px and a drag back to its start write nothing',
        hisEdits() === count,
        hisEdits() - count,
      );
    }

    // a new build of the page waits for his hand: what it reads
    {
      const before = await settled();
      const from = holdOf.low(before.parts[ ids.inside ]);
      const count = hisEdits();
      await hand.down(from);
      await hand.go([ from[ 0 ] + 30, from[ 1 ] + 10 ]);
      await edit({ does: 'delete', part: ids.section });
      let after = await look();

      for (let tries = 0; tries < 20 && ids.inside in after.parts; tries += 1) {
        await rest(100);
        after = await look();
      }
      await hand.up();
      await settled();
      check(
        'its section is deleted under his hand: nothing is held, no edit, and the next drag works',
        !(ids.inside in after.parts) &&
          !after.isHeld &&
          hisEdits() === count &&
          (await nextWorks()),
        after,
        hisEdits() - count,
      );
    }
    {
      const before = await settled();
      const from = holdOf.low(before.parts[ ids.box ]);
      const count = hisEdits();
      await hand.down(from);
      await hand.go([ from[ 0 ] + 30, from[ 1 ] + 10 ]);
      // git takes it away and brings another by that name
      const text = readFileSync(file, 'utf8');
      rmSync(file);
      await rest(1200);
      await call('', {
        draw: 'box you: another one\ncircle ok: it goes well',
        name: 'map',
        repo: 'frame',
      });
      let after = await look();

      for (
        let tries = 0;
        tries < 30 && Object.keys(after.parts).length !== 2;
        tries += 1
      ) {
        await rest(100);
        after = await look();
      }
      await hand.up();
      const atEnd = await settled();
      check(
        'the drawing is replaced under his hand: nothing is held and no edit goes to the new one',
        text.length > 0 &&
          Object.keys(atEnd.parts).length === 2 &&
          !after.isHeld &&
          atEnd.unsent === 0 &&
          hisEdits() <= count,
        after,
        atEnd,
        hisEdits() - count,
      );
    }
  }
} finally {
  hand?.close();
  ab('close');
  server?.kill('SIGKILL');
  rmSync(root, { force: true, recursive: true });
}
tally(`canvas-hand ${ part }`);
