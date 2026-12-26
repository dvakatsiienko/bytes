/**
 * What an edit of his leaves as it was: `node canvas-after.mjs <port>`. A drop on another part, beside an open level, by the far edge of a
 * large section; a bundle closed over the arrow he picked; the line that says «deleted»; a step back behind an edit that is refused;
 * ⌥ let go of first; a server from before his steps; a new build while an edit is on its way. In its own temp folder. Exit 1 on a miss.
 */
import { holdOf, middle, near, openHandRoom, same } from './hand-room.mjs';

const port = Number(process.argv[ 2 ]);
if (!port) {
  console.error('canvas-after: <port>');
  process.exit(2);
}
const DRAW = `box you: where you are now
circle ok: it goes well
level store: the store
  box one: number one
  box two: number two
box third: the third
next
section shop: the shop
  box list: the list
you -> one
you -> two`;
const room = await openHandRoom(port, 'after', DRAW);
const { check, edit, filed, hand, id, look, open, rest, settled } = room;
const [ ALT, COMMAND ] = [ 1, 4 ];
const [ box, circle, third, level, one, shop ] = [
  'where you are now',
  'it goes well',
  'the third',
  'the store',
  'number one',
  'the shop',
].map(id);
const says = () =>
  hand.js(() => document.querySelector('output')?.innerText ?? '');
const tap = async (key, modifiers = 0) => {
  await hand.key('keyDown', key, modifiers);
  await hand.frame();
  await hand.key('keyUp', key, modifiers);
};
/** no edit reaches the server until `window.lets()` */
const holdEdits = () =>
  hand.js(() => {
    const real = window.fetch;
    let isAway = true;
    window.lets = () => {
      isAway = false;
    };
    window.fetch = async (path, init) => {
      if (isAway && init?.method === 'POST' && String(path).endsWith('/edit'))
        throw new TypeError('Failed to fetch');

      return real(path, init);
    };
  });
const drag = async (part, by) => {
  const from = holdOf.low((await settled()).parts[ part ]);
  await hand.drag(from, [ from[ 0 ] + by[ 0 ], from[ 1 ] + by[ 1 ] ]);
};

try {
  let now = await open();

  {
    const to = middle(now.parts[ third ]);
    const from = holdOf.low(now.parts[ circle ]);
    await hand.drag(from, to);
    const after = await settled();
    const is = await filed();
    check(
      'dropped on another part it stays there',
      is[ circle ].pin === true &&
        near(
          [ 0, 1 ].map(
            (axis) => after.parts[ circle ][ axis ] - after.parts[ third ][ axis ],
          ),
          [ 0, 1 ].map(
            (axis) =>
              now.parts[ circle ][ axis ] +
              to[ axis ] -
              from[ axis ] -
              now.parts[ third ][ axis ],
          ),
          2 * now.zoom + 1,
        ),
      is[ circle ],
      is[ third ],
    );
    await tap('z', COMMAND);
  }

  // beside an open level, by the mouse and by a key
  {
    now = await open(`/${ one }`);
    const [ two ] = [ id('number two') ];
    const from = holdOf.low(now.parts[ two ]);
    // the mouse stays in the level, the part reaches out of it
    await hand.drag(from, [ from[ 0 ] + 80, from[ 1 ] ]);
    const after = await settled();
    const gone = (then) =>
      Object.keys(now.parts).filter(
        (part) =>
          ![ two, level ].includes(part) &&
          !near(
            [ 0, 1 ].map(
              (axis) => then.parts[ part ][ axis ] - then.parts[ one ][ axis ],
            ),
            [ 0, 1 ].map((axis) => now.parts[ part ][ axis ] - now.parts[ one ][ axis ]),
            0.5,
          ),
      );
    const moved = gone(after);
    await tap('ArrowRight', ALT);
    const then = await settled();
    check(
      'a part moved outwards in an open level: nothing beside the level moves, by the mouse or by ⌥→',
      after.parts[ two ][ 0 ] > now.parts[ two ][ 0 ] + 60 &&
        moved.length === 0 &&
        gone(then).length === 0,
      now.parts,
      moved,
      gone(then),
    );
  }

  // an agent makes the level larger after his move in it
  {
    const { part } = await edit({
      does: 'add',
      kind: 'box',
      part: {
        at:   [ 1100, 60 ],
        in:   level,
        size: [ 120, 52 ],
        text: 'far in',
      },
    });
    await rest(400);
    const { parts } = await settled();
    const [ x, y, w, h ] = parts[ level ];
    const under = [ box, circle, third, shop ].filter((one) => {
      const [ left, top, wide, high ] = parts[ one ];

      return left < x + w && left + wide > x && top < y + h && top + high > y;
    });
    check(
      'an agent makes the level larger after his move in it: what stands beside it goes aside at once',
      part in parts && under.length === 0 && w > 1200,
      under,
      parts,
    );
    await edit({ does: 'delete', part });
  }

  {
    await edit({ does: 'change', part: shop, set: { size: [ 1600, 3000 ] } });
  }

  for (const isPicked of [ true, false ]) {
    now = await open(`/${ shop }`);

    for (let times = 0; times < 6; times += 1) await tap('+');
    await settled();

    // its lower edge comes into the window
    for (let tries = 0; tries < 60; tries += 1) {
      const [ , y, , h ] = (await look()).parts[ shop ];
      if (y + h < 700) break;
      await hand.wheel(0, 200);
      await hand.frame();
    }
    if (!isPicked) await tap('Escape');
    const before = await settled();
    const [ x, y, w, h ] = before.parts[ shop ];
    // beside the handle in the middle of it
    const from = [ x + w / 4, y + h - 2 ];
    await hand.drag(from, [ from[ 0 ] + 30, from[ 1 ] ]);
    const after = await settled();
    check(
      `a section larger than the window, ${ isPicked ? 'picked' : 'not picked' }, dragged by its lower edge: the view stays`,
      (before.path === `/${ shop }`) === isPicked &&
        after.view === before.view &&
        near([ after.parts[ shop ][ 0 ] ], [ x + 30 ], 5),
      before.path,
      before.view,
      after.view,
      before.parts[ shop ],
    );
  }

  {
    const arrows = Object.entries(await filed())
      .filter(([ , part ]) => part.from === box)
      .map(([ arrow ]) => arrow);
    await open(`/${ arrows[ 1 ] }`);
    await hand.js(() => {
      const key = 'vellum-open:map';
      const kept = JSON.stringify({
        ...JSON.parse(localStorage.getItem(key)),
        ids: [],
      });
      localStorage.setItem(key, kept);
      window.dispatchEvent(
        new StorageEvent('storage', { key, newValue: kept }),
      );
    });
    await settled();
    await tap('Backspace');
    const said = await says();
    await settled();
    check(
      'an arrow that runs as one with another, its level closed in another tab: ⌫ says so and deletes none',
      said.includes('2 arrows run as one here') &&
        arrows.every((arrow) => arrow),
      said,
    );
    const is = await filed();
    check(
      'and both are there still',
      arrows.length === 2 && arrows.every((arrow) => arrow in is),
      arrows,
    );
  }

  {
    // he does something else before he presses it: it brings back that part alone
    now = await open(`/${ third }`);
    await tap('Backspace');
    await settled();
    const place = (await filed())[ circle ].at.join();
    await drag(circle, [ 24, 0 ]);
    await settled();
    const moved = (await filed())[ circle ].at.join();
    const isLeft = (await says()) !== '';
    if (!isLeft) {
      await tap('z', COMMAND);
      await settled();
      await tap('z', COMMAND);
      await settled();
    }
    check(
      'a part he takes in hand ends the line, so its undo never means another edit',
      place !== moved && !isLeft && third in (await filed()),
      { isLeft, moved, place },
    );
  }

  {
    const was = await filed();
    await open(`/${ third }`);
    await tap('Backspace');
    await settled();
    const gone = await filed();
    const at = await hand.js(() => {
      const { height, width, x, y } = document
        .querySelector('.drawing > output button')
        .getBoundingClientRect();

      return [ x + width / 2, y + height / 2 ];
    });
    await hand.down(at);
    await hand.up();
    await settled();
    const back = await filed();
    check(
      'a press on the undo of «deleted» brings it back with its arrows, and the line goes',
      !(third in gone) &&
        same(was, back, []).length === 0 &&
        (await says()) === '',
      await says(),
      same(was, back, []),
    );
  }

  {
    await open(`/${ third }`);
    await tap('Backspace');
    const said = await says();
    await tap('z', COMMAND);
    await settled();
    check(
      'a delete taken back by ⌘Z: the line that said «deleted» is gone',
      said.includes('deleted') &&
        (await says()) === '' &&
        third in (await filed()),
      said,
      await says(),
    );
  }

  {
    now = await open();
    await drag(box, [ 40, 60 ]);
    await settled();
    const saved = (await filed())[ box ].at.join();
    await holdEdits();
    await hand.drag(holdOf.low((await look()).parts[ circle ]), [ 300, 700 ]);
    await tap('z', COMMAND);
    await rest(200);
    const waiting = await hand.js(() =>
      Object.keys(localStorage)
        .filter((key) => key.startsWith('unsent-press/'))
        .toSorted()
        .map((key) => JSON.parse(localStorage.getItem(key)).body.does),
    );
    const gone = await edit({ does: 'delete', part: circle });
    const waited = Date.now();
    // the hold of the part he let go of may last a little
    let isGone = gone.is;

    while (isGone !== 'saved' && Date.now() - waited < 17_000) {
      await rest(500);
      isGone = (await edit({ does: 'delete', part: circle })).is;
    }
    await hand.js(() => window.lets());
    await rest(3500);
    const is = await filed();
    const texts = await hand.js(() => document.body.innerText);
    check(
      'a move that is refused and the ⌘Z he pressed after it: the edit before stands, and he is told',
      waiting.join() === 'move,undo' &&
        isGone === 'saved' &&
        !(circle in is) &&
        is[ box ].at.join() === saved &&
        texts.includes(', nor the ⌘Z after it') &&
        texts.includes('there is no') &&
        !texts.includes('goes by itself'),
      saved,
      is[ box ],
      gone,
      waiting,
    );
    await edit({ does: 'undo' });
  }

  {
    now = await open(`/${ box }`);
    await hand.key('keyDown', 'ArrowRight', ALT);
    await hand.key('keyUp', 'Alt');
    // on the way to ⇧, and to a key beside it
    await tap('Shift');
    await tap('q');

    for (let count = 0; count < 3; count += 1)
      await hand.key('keyDown', 'ArrowRight', 0, { autoRepeat: true });
    await hand.key('keyUp', 'ArrowRight');
    const after = await settled();
    await tap('ArrowRight');
    const next = await settled();
    check(
      '⌥ let go of before the arrow key: he stays on the part, and the next press walks on',
      after.path === `/${ box }` && next.path !== `/${ box }`,
      after.path,
      next.path,
    );
    await hand.js(() => {
      const line = document.createElement('textarea');
      window.heard = 0;
      line.addEventListener('keydown', ({ key }) => {
        if (key === 'Backspace') window.heard += 1;
      });
      document.body.append(line);
      line.focus();
    });
    await hand.key('keyDown', 'Backspace', ALT);
    await hand.key('keyUp', 'Alt');

    for (let count = 0; count < 3; count += 1)
      await hand.key('keyDown', 'Backspace', 0, { autoRepeat: true });
    await hand.key('keyUp', 'Backspace');
    const heard = await hand.js(() => window.heard);
    check(
      '⌥⌫ in a line of words, ⌥ let go of first: ⌫ goes on in the line',
      heard === 4,
      heard,
    );
  }

  {
    await open();
    await hand.js(() => {
      const real = window.fetch;
      window.fetch = async (path, init) => {
        const answer = await real(path, init);
        if (!String(path).endsWith('/api/canvases/map')) return answer;
        const {
          placedByDima: _placed,
          steps: _steps,
          ...old
        } = await answer.json();

        return Response.json(old);
      };
    });
    await edit({ does: 'change', part: box, set: { text: 'from an old one' } });
    await rest(800);
    const texts = await hand.js(() => document.body.innerText);
    check(
      'an answer of a server from before his steps is drawn as ever',
      texts.includes('from an old one') && !texts.includes('stopped'),
      texts.slice(0, 200),
    );
  }

  {
    // two steps back that land one by one: the part he drew goes by his own hand, and nothing asks where it is
    await open();
    await tap('r');
    await hand.down([ 60, 700 ]);
    await hand.go([ 200, 780 ]);
    await hand.up();
    await hand.type('short-lived');
    await tap('Escape');
    const { path } = await settled();
    await tap('ArrowRight', ALT);
    await settled();
    await holdEdits();
    await tap('z', COMMAND);
    await tap('z', COMMAND);
    await rest(200);
    await hand.js(() => window.lets());
    const now = await settled();
    await rest(300);
    const told = await hand.js(
      () => document.querySelector('[data-notices]').innerText,
    );
    check(
      'two steps back at once over a part he drew: it is gone and let go of, and no line says that it is missing',
      path !== '' &&
        now.path === '' &&
        !told.includes(`there is no ${ path.slice(1) } here`) &&
        !Object.values(await filed()).some(
          ({ text }) => text === 'short-lived',
        ),
      { now: now.path, path, told },
    );
  }

  {
    await open();
    await holdEdits();
    await drag(box, [ -60, 40 ]);
    await hand.js(() => {
      window.isOldPage = true;
      const real = window.fetch;
      window.fetch = async (path, init) =>
        String(path).endsWith('/api/health')
          ? Response.json({
              ...(await (await real(path, init)).json()),
              page: 'next',
            })
          : real(path, init);
    });
    await rest(17_000);
    const isOld = await hand
      .js(() => window.isOldPage === true)
      .catch(() => false);
    await hand.js(() => window.lets()).catch(() => {});
    check(
      'a new build while an edit of his is on its way: the page waits for it',
      isOld,
    );
  }
} finally {
  await room.close();
}
room.tally('canvas-after');
