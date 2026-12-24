/**
 * His hand on a drawing: `node canvas-hand.mjs <port> moves|beside|ends|keys|order`. `moves`: every kind of part by the mouse, and his words by a
 * double press. `beside`: under a wheel, an agent's edits, by an open level and out of the window. `ends`: every end that is no
 * good one. `keys`: the same by keys, a part deleted, and all of it taken back and done again. `order`: an
 * agent's three steps put in another order, by the mouse alone and by keys alone, and a new build while he holds a part.
 * In its own temp folder. Exit 1 on a miss.
 */
import { execFile } from 'node:child_process';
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
import { app, drive } from './drive.mjs';
import { handOn } from './hand.mjs';

const port = Number(process.argv[ 2 ]);
const part = process.argv[ 3 ];
if (!port || ![ 'beside', 'ends', 'keys', 'moves', 'order' ].includes(part)) {
  console.error('canvas-hand: <port> moves|beside|ends|keys|order');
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
const STEPS = `box sow: sow it
box water: water it
box eat: eat it`;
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
  const env = {
    ...process.env,
    PORT:         String(port),
    VELLUM_DATA:  join(root, 'data'),
    VELLUM_JOBS:  join(root, 'jobs'),
    VELLUM_REPOS: join(root, 'frame'),
    // the kit names the first part's server
    VELLUM_URL:   url,
  };
  server = await serveCanvas(env);
  await call('', {
    draw: part === 'order' ? STEPS : DRAW,
    name: 'map',
    repo: 'frame',
  });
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

    // a hand so quick that no move of it was drawn before he let go
    {
      const before = await settled();
      const count = hisEdits();
      const was = await filed();
      const from = holdOf.low(before.parts[ ids.circle ]);
      await hand.js(([ x, y ]) => {
        const flick = (type, buttons, far) =>
          document.elementFromPoint(x, y).dispatchEvent(
            new PointerEvent(type, {
              bubbles:     true,
              button:      0,
              buttons,
              cancelable:  true,
              clientX:     x + far,
              clientY:     y,
              isPrimary:   true,
              pointerId:   1,
              pointerType: 'mouse',
            }),
          );
        flick('pointerdown', 1, 0);
        flick('pointermove', 1, 60);
        flick('pointerup', 0, 60);
      }, from);
      const after = await settled();
      const is = await filed();
      check(
        'a drag quicker than a frame moves the part too',
        hisEdits() === count + 1 &&
          is[ ids.circle ].at[ 0 ] > was[ ids.circle ].at[ 0 ] + 40 &&
          !after.isHeld,
        was[ ids.circle ],
        is[ ids.circle ],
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
      // it comes back while the button is still down, and the hand goes on
      await edit({ does: 'undo' });

      for (let tries = 0; tries < 20; tries += 1) {
        if (ids.inside in (await look()).parts) break;
        await rest(100);
      }
      await hand.go([ from[ 0 ] + 60, from[ 1 ] + 30 ]);
      const { isHeld } = await look();
      await hand.up();
      await settled();
      check(
        'its section is deleted under his hand and comes back: nothing is held any more, no edit, and the next drag works',
        !isHeld &&
          !(ids.inside in after.parts) &&
          !after.isHeld &&
          hisEdits() === count &&
          (await nextWorks()),
        after,
        hisEdits() - count,
      );
    }

    // an agent takes the part to another place before his move of it lands
    {
      const before = await settled();
      await hand.js(() => {
        const real = window.fetch;
        window.lets = undefined;
        const may = new Promise((resolve) => {
          window.lets = resolve;
        });
        window.fetch = async (path, init) => {
          if (init?.method === 'POST' && String(path).endsWith('/edit'))
            await may;

          return real(path, init);
        };
      });
      const from = middle(before.parts[ ids.inside ]);
      await hand.drag(from, [ from[ 0 ] + 40, from[ 1 ] + 24 ]);
      const put = await look();
      const taken = await edit({
        at:   [ 0, 900 ],
        does: 'move',
        in:   null,
        part: ids.inside,
      });
      await hand.js(() => window.lets());
      const after = await settled();
      const is = await filed();
      check(
        'an agent moves the part out of its section before his move lands: his place stands, in the section he saw it in',
        taken.is === 'saved' &&
          is[ ids.inside ].in === ids.section &&
          near(
            [ 0, 1 ].map(
              (axis) =>
                after.parts[ ids.inside ][ axis ] - after.parts[ ids.section ][ axis ],
            ),
            [ 0, 1 ].map(
              (axis) =>
                put.parts[ ids.inside ][ axis ] - put.parts[ ids.section ][ axis ],
            ),
          ),
        taken,
        put.parts[ ids.inside ],
        after.parts[ ids.inside ],
        is[ ids.inside ],
      );
      now = await open();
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
      const [ first ] = Object.values(after.parts);
      await hand.go([ first[ 0 ] + 40, first[ 1 ] + 40 ]);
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

  if (part === 'keys') {
    const tap = async (key, modifiers, times = 1) => {
      for (let count = 0; count < times; count += 1)
        await hand.key('keyDown', key, modifiers, { autoRepeat: count > 0 });
      await hand.frame();
      const held = await look();
      await hand.key('keyUp', key, modifiers);

      return held;
    };
    const ALT = 1;
    const COMMAND = 4;
    const SHIFT = 8;
    const says = () =>
      hand.js(() =>
        [ '.drawing > output', '[data-notices]' ]
          .map((one) => document.querySelector(one)?.innerText ?? '')
          .join(' ')
          .trim(),
      );
    const first = await filed();
    const words = {
      [ ids.box ]:     'a box',
      [ ids.circle ]:  'a circle',
      [ ids.level ]:   'a closed level',
      [ ids.page ]:    'a board',
      [ ids.section ]: 'an open section',
      [ ids.text ]:    'a text',
    };

    for (const [ one, name ] of Object.entries(words)) {
      await open(`/${ one }`);
      const was = await filed();
      const count = hisEdits();
      const held = await tap('ArrowDown', ALT, 9);
      await settled();
      const is = await filed();
      check(
        `${ name } by ⌥↓, held down: nine steps of 4 px, one edit, and nothing else is elsewhere`,
        held.isHeld &&
          is[ one ].at[ 0 ] === was[ one ].at[ 0 ] &&
          is[ one ].at[ 1 ] === was[ one ].at[ 1 ] + 36 &&
          same(was, is, [ one ]).length === 0 &&
          hisEdits() === count + 1,
        was[ one ],
        is[ one ],
        hisEdits() - count,
      );
    }

    // a drag, a delete with a comment on it, three moves by keys, and an agent's words in between
    await call('/map/comments', {
      by:     'dima',
      writes: [
        { id: 'said-1', kind: 'open', spot: { part: ids.circle }, text: 'why' },
      ],
    });
    now = await open();
    const from = holdOf.low(now.parts[ ids.box ]);
    await hand.drag(from, [ from[ 0 ] + 50, from[ 1 ] + 50 ]);
    await settled();
    await edit({ does: 'change', part: ids.box, set: { text: 'reworded' } });
    now = await open(`/${ ids.circle }`);
    await tap('Backspace', 0);
    const said = await says();
    const gone = await settled();
    const without = await filed();
    const lost = (await call('/map')).comments[ 0 ];
    check(
      '⌫ deletes the picked part with its arrow, says what went and how it comes back, and nothing is picked',
      !(ids.circle in without) &&
        said.includes('deleted: it goes well, with 1 arrow') &&
        said.includes('⌘Z') &&
        gone.path === '' &&
        lost.place.is !== 'here',
      said,
      gone.path,
      lost,
    );
    await open(`/${ ids.text }`);

    for (let count = 0; count < 3; count += 1) await tap('ArrowRight', ALT);
    await settled();
    const moved = await filed();
    let steps = 0;
    let end = '';

    for (; steps < 25; steps += 1) {
      // now this tab, now another one of his
      if (steps % 2 === 0) await tap('z', COMMAND);
      else
        await call('/map/edit', {
          by:   'dima',
          does: 'undo',
          id:   `tab-${ steps }`,
        });
      await settled();
      end = await says();
      if (end.includes('undo:')) break;
    }
    const back = await filed();
    const comment = (await call('/map')).comments[ 0 ];
    const { text: _text, ...boxWas } = first[ ids.box ];
    const { text, ...boxIs } = back[ ids.box ];
    check(
      '⌘Z in two tabs in turn, until it says that nothing is left: each part is where it was, the agent’s words stand, the comment holds to its part again',
      moved[ ids.text ].at[ 0 ] === first[ ids.text ].at[ 0 ] + 12 &&
        steps > 9 &&
        text === 'reworded' &&
        JSON.stringify(boxIs) === JSON.stringify(boxWas) &&
        same(first, back, [ ids.box ]).length === 0 &&
        comment.place.is === 'here',
      steps,
      end,
      same(first, back, [ ids.box ]),
      back[ ids.box ],
      comment,
    );

    for (let count = 0; count < 25; count += 1) {
      await tap('z', COMMAND + SHIFT);
      await settled();
      if ((await says()).includes('redo:')) break;
    }
    const again = await filed();
    check(
      '⇧⌘Z does each of them again',
      same(moved, again, []).length === 0 && !(ids.circle in again),
      same(moved, again, []),
    );

    // two ways that take each other back
    {
      const was = await filed();
      const count = hisEdits();
      await open(`/${ ids.box }`);
      await hand.key('keyDown', 'ArrowRight', ALT);
      await hand.key('keyDown', 'ArrowLeft', ALT);
      await hand.frame();
      await hand.key('keyUp', 'ArrowRight', ALT);
      await hand.key('keyUp', 'ArrowLeft', ALT);
      await settled();
      check(
        '⌥→ and ⌥← down together leave the part where it was',
        hisEdits() === count && same(was, await filed(), []).length === 0,
        hisEdits() - count,
      );
    }

    // Esc while the key is down
    {
      const before = await settled();
      const count = hisEdits();
      await open(`/${ ids.box }`);
      await hand.key('keyDown', 'ArrowRight', ALT);
      await hand.key('keyDown', 'ArrowRight', ALT, { autoRepeat: true });
      await hand.frame();
      await hand.key('keyDown', 'Escape');
      await hand.frame();
      const put = await look();
      await hand.key('keyUp', 'ArrowRight', ALT);
      const later = await settled();
      check(
        'Esc under a held ⌥→ puts it back, writes nothing, and it stays picked',
        !put.isHeld && hisEdits() === count && later.path === `/${ ids.box }`,
        before.path,
        later.path,
        hisEdits() - count,
      );
    }

    // with a comment open, words in a line, or a level closed over it ⌫ does nothing
    {
      const was = await filed();
      await open('/comment/1');
      await tap('Backspace', 0);
      await open(`/${ ids.one }`);
      await hand.key('keyDown', 'x');
      await settled();
      await open(`/${ ids.box }`);
      await hand.key('keyDown', 'c');
      await tap('Backspace', 0);
      await settled();
      check(
        '⌫ with a comment open or the comment pointer on deletes nothing',
        same(was, await filed(), []).length === 0,
      );
    }

    // one step at a time past the room of an open level that the file has not
    {
      await open(`/${ ids.one }`);
      const top = await filed();
      await edit({
        at: [
          top[ ids.level ].at[ 0 ] + top[ ids.level ].size[ 0 ] - 8,
          top[ ids.level ].at[ 1 ] + 300,
        ],
        does: 'add',
        kind: 'box',
        part: {
          at: [
            top[ ids.level ].at[ 0 ] + top[ ids.level ].size[ 0 ] - 8,
            top[ ids.level ].at[ 1 ] + 300,
          ],
          text: 'walks',
        },
      });
      const all = await filed();
      const walks = Object.keys(all).find((one) => all[ one ].text === 'walks');
      await open(`/${ walks }`);
      const places = [ (await settled()).parts[ walks ][ 0 ] ];

      for (let count = 0; count < 6; count += 1) {
        await tap('ArrowLeft', ALT);
        const { parts, view, zoom } = await settled();
        const [ left ] = view.match(/-?[\d.]+/gu).map(Number);
        places.push(Math.round((parts[ walks ][ 0 ] - left) / zoom));
      }
      check(
        'step by step beside an open level it goes on at every press',
        places.slice(2).every((place, index) => place < places[ index + 1 ]),
        places,
      );
    }
  }

  if (part === 'order') {
    const [ sow, water, eat ] = [ 'sow it', 'water it', 'eat it' ].map(id);
    const bar = (does) =>
      hand.js((name) => {
        const button = document.querySelector(`[aria-label="${ name }"]`);
        const { height, width, x, y } = button.getBoundingClientRect();

        return {
          at:  [ x + width / 2, y + height / 2 ],
          off: button.disabled,
        };
      }, does);
    const BACK = 'take back my last change';
    const ON = 'do it again';
    /** the steps as they are read, from the top */
    const order = (parts) =>
      [ sow, water, eat ].toSorted(
        (one, other) => parts[ one ].at[ 1 ] - parts[ other ].at[ 1 ],
      );
    const list = () =>
      new Promise((resolve) => {
        execFile(
          process.execPath,
          [ 'cli/vellum.ts', 'canvas', 'map' ],
          { cwd: app, env },
          (_error, out, err) => resolve(`${ out }${ err }`),
        );
      });
    const hisIn = (said) =>
      said
        .split('\n')
        .filter((line) => line.includes('placed by dima'))
        .map((line) => line.split('~')[ 0 ]);
    const first = now;
    const { off: isOffBefore } = await bar(BACK);

    // by the mouse alone: water, eat, sow; then a slip, taken back by its button
    const lay = async (one, down) => {
      const from = middle(first.parts[ one ]).with(
        1,
        holdOf.low(first.parts[ one ])[ 1 ],
      );
      await hand.drag(from, [ from[ 0 ], from[ 1 ] + down ]);

      return settled();
    };
    await lay(eat, 120);
    await edit({
      does: 'change',
      part: water,
      set:  { text: 'water it daily' },
    });
    await lay(water, -120);
    await lay(sow, 240);
    const laid = await filed();
    const slip = holdOf.low((await settled()).parts[ water ]);
    await hand.drag(slip, [ slip[ 0 ] + 200, slip[ 1 ] + 300 ]);
    await settled();
    const slipped = await filed();
    const press = async (name) => {
      const { at } = await bar(name);
      await hand.down(at);
      await hand.up();
      await rest(300);

      return settled();
    };
    await press(BACK);
    const back = await filed();
    const said = await list();
    check(
      'three steps in another order by the mouse alone, a slip taken back by its button: it stands as he left it, the agent’s words with it, and the agent reads «placed by dima» on the three',
      isOffBefore &&
        order(back).join() === [ water, eat, sow ].join() &&
        same(laid, slipped, []).join() === water &&
        same(laid, back, []).length === 0 &&
        back[ water ].text === 'water it daily' &&
        hisIn(said).toSorted().join() === [ sow, water, eat ].toSorted().join(),
      order(back),
      back,
      said,
    );
    await press(ON);
    const on = await filed();
    const { off: isOffAtEnd } = await bar(ON);
    await press(BACK);
    check(
      '«do it again» does it again, and stands dim once nothing is left',
      same(slipped, on, []).length === 0 && isOffAtEnd,
      same(slipped, on, []),
      isOffAtEnd,
    );

    // by keys alone: sow, water, eat again, from wherever the keys come in
    const tap = async (key, modifiers = 0, times = 1) => {
      for (let count = 0; count < times; count += 1)
        await hand.key('keyDown', key, modifiers, { autoRepeat: count > 0 });
      await hand.key('keyUp', key, modifiers);

      return settled();
    };
    const trail = [];
    const walkTo = async (one) => {
      for (let tries = 0; tries < 16; tries += 1) {
        const { parts, path } = await settled();
        trail.push(path);
        if (path === `/${ one }`) return true;
        const from = path === '' ? undefined : parts[ path.slice(1) ];
        if (!from) {
          await tap('Tab');
          continue;
        }
        const [ right, down ] = [ 0, 1 ].map(
          (axis) => parts[ one ][ axis ] - from[ axis ],
        );
        const ways = [
          [ Math.abs(right), right > 0 ? 'ArrowRight' : 'ArrowLeft' ],
          [ Math.abs(down), down > 0 ? 'ArrowDown' : 'ArrowUp' ],
        ].toSorted((some, other) => other[ 0 ] - some[ 0 ]);

        // no part may lie that way: the other one then
        for (const [ , way ] of ways) if ((await tap(way)).path !== path) break;
      }

      return false;
    };
    await open();
    const were = await filed();
    const by = (one, other) => (were[ other ].at[ 1 ] - were[ one ].at[ 1 ]) / 4;
    const isThere = [ await walkTo(sow) ];
    await tap('ArrowUp', 1, by(water, sow));
    await edit({ does: 'change', part: eat, set: { text: 'eat it warm' } });
    isThere.push(await walkTo(water));
    await tap('ArrowDown', 1, by(water, eat));
    isThere.push(await walkTo(eat));
    await tap('ArrowDown', 1, by(eat, sow));
    const keyed = await filed();
    await tap('ArrowRight', 1, 30);
    await tap('z', 4);
    const kept = await filed();
    const read = await list();
    check(
      'the same by keys alone, the slip taken back by ⌘Z',
      isThere.every(Boolean) &&
        order(kept).join() === [ sow, water, eat ].join() &&
        same(keyed, kept, []).length === 0 &&
        kept[ eat ].text === 'eat it warm' &&
        hisIn(read).length === 3,
      isThere,
      trail,
      order(kept),
      same(keyed, kept, []),
      kept,
      read,
    );

    // a newer page on the server while he holds a part still
    now = await open();
    const from = holdOf.low(now.parts[ sow ]);
    await hand.down(from);
    await hand.go([ from[ 0 ] + 80, from[ 1 ] ]);
    await hand.js(() => {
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
    await rest(16_000);
    const held = await hand.js(() => [
      window.isOldPage === true,
      document.body.innerText.includes('a new version is here'),
      document.querySelector('[data-in-hand]') !== null,
    ]);
    await hand.up();
    let isOld = true;

    for (let tries = 0; tries < 40 && isOld; tries += 1) {
      await rest(250);
      isOld = await hand.js(() => window.isOldPage === true).catch(() => true);
    }
    const landed = await filed();
    check(
      'a new build while he holds a part still: the page stays, and loads it once he let go',
      held.every(Boolean) && !isOld && landed[ sow ].at[ 0 ] > kept[ sow ].at[ 0 ],
      held,
      isOld,
      landed[ sow ],
    );
  }
} finally {
  hand?.close();
  ab('close');
  server?.kill('SIGKILL');
  rmSync(root, { force: true, recursive: true });
}
tally(`canvas-hand ${ part }`);
