// line.mjs all <port> <job> <pid> <session> [shots dir] — the line from the panel to the open ask's spot, read in every frame
// while a real mouse drags the boards about, at three zooms. One `✅` or `🐞` line an ask.
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { app, drive } from './drive.mjs';

const [ part, port, job, pid, session, shots ] = process.argv.slice(2);
if (!(part && port && job && pid && session)) {
  console.error('line: all <port> <job> <pid> <session> [shots dir]');
  process.exit(2);
}
const { ab, check, js, page, rest, tally, until, view } = drive(
  port,
  job,
  session,
);

/** reads the line once a frame, as it was painted, until `stopReading` */
const startReading = () =>
  js(() => {
    const seen = { arrows: 0, frames: 0, loading: 0, onSpot: 0, wrong: [] };
    // after the frame is painted: what draws in it may come later than this asks
    const next = () => {
      window.lineReader = requestAnimationFrame(() => setTimeout(read));
    };
    const isOnBoard = (x, y) =>
      [ ...document.querySelectorAll('[data-board]') ].some((one) => {
        const box = one.getBoundingClientRect();

        return (
          x >= box.left - 6 &&
          x <= box.right + 6 &&
          y >= box.top - 6 &&
          y <= box.bottom + 6
        );
      });
    const read = () => {
      const line = document.querySelector('[data-leader]');
      const surface = document
        .querySelector('.react-transform-wrapper')
        .getBoundingClientRect();
      const right =
        document.querySelector('aside').getBoundingClientRect().x - 6;
      const [ clear, quiet, dot, arrow ] = line.children;
      const x = Number(dot.getAttribute('cx'));
      const y = Number(dot.getAttribute('cy'));
      const isDrawn =
        !line.hasAttribute('hidden') &&
        clear.getAttribute('d') + quiet.getAttribute('d') !== '';
      const isArrow = arrow.getAttribute('d') !== '';
      const ring = document
        .querySelector('[data-ring]:not([data-ring="pointed"])')
        ?.getBoundingClientRect();
      const box = ring && {
        bottom: ring.bottom + 5,
        left:   ring.left - 5,
        right:  ring.right + 5,
        top:    ring.top - 5,
      };
      const isInSight =
        box &&
        box.right >= 12 &&
        box.left <= right &&
        box.bottom >= 12 &&
        box.top <= surface.bottom - 12;
      seen.frames += 1;
      const lastLampY = window.lampY;
      const lamp = document
        .querySelector('[data-lamp]')
        .getBoundingClientRect();
      const list = document
        .querySelector('[data-list]')
        .getBoundingClientRect();
      const lampY = Math.min(
        list.bottom - 8,
        Math.max(list.top + 8, lamp.y + lamp.height / 2),
      );
      // walked from the lamp: one piece, no turning back, and it ends at the dot
      const pieces = [ clear, quiet ].flatMap((one) =>
        [ ...one.getAttribute('d').matchAll(/M(\S+) (\S+?)L(\S+) ([^M]+)/g) ].map(
          (found) => found.slice(1).map(Number),
        ),
      );
      const isNear = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by) < 0.1;
      let at = pieces.find(
        ([ fromX, fromY ]) =>
          [ lampY, lastLampY ].some((lamp) => Math.abs(fromY - lamp) <= 1) &&
          !pieces.some(([ , , toX, toY ]) => isNear(toX, toY, fromX, fromY)),
      );
      // the browser tells of a scroll a frame after it
      window.lampY = lampY;
      let walked = 0;
      let isBack = false;

      while (at && walked < pieces.length) {
        walked += 1;
        const [ fromX, fromY, toX, toY ] = at;
        const next = pieces.find((one) => isNear(one[ 0 ], one[ 1 ], toX, toY));
        isBack ||=
          !!next &&
          (next[ 2 ] - next[ 0 ]) * (toX - fromX) +
            (next[ 3 ] - next[ 1 ]) * (toY - fromY) <
            -0.01;
        if (!next) break;
        at = next;
      }
      if (
        !at ||
        walked < pieces.length ||
        isBack ||
        !isNear(at[ 2 ], at[ 3 ], x, y)
      )
        seen.wrong.push([ 'one piece', lampY, walked, pieces, isBack, x, y ]);
      if (isInSight) {
        const isInside =
          x >= box.left - 1 &&
          x <= box.right + 1 &&
          y >= box.top - 1 &&
          y <= box.bottom + 1;
        const toSide = Math.min(
          Math.abs(x - box.right),
          Math.abs(y - box.top),
          Math.abs(y - box.bottom),
        );
        // one that fills the window and runs on under the panel has no side in sight
        const isOn = isInside && (toSide <= 1 || Math.abs(x - right) <= 1);
        if (isDrawn && !isArrow && isOn) seen.onSpot += 1;
        else seen.wrong.push([ 'on the spot', isDrawn, isArrow, x, y, box ]);
      } else {
        const isAtEdge =
          x <= 13 || x >= right - 1 || y <= 13 || y >= surface.bottom - 13;
        if (isDrawn && isArrow && isAtEdge) seen.arrows += 1;
        // back in view its board still loads: the line is on the place the spot had
        else if (!box && isDrawn && !isArrow && isOnBoard(x, y))
          seen.loading += 1;
        else
          seen.wrong.push([
            'at the edge',
            isDrawn,
            isArrow,
            x,
            y,
            box ?? 'no ring',
          ]);
      }
      next();
    };
    window.lineSeen = seen;
    next();
  });
const stopReading = () =>
  js(() => {
    cancelAnimationFrame(window.lineReader);

    return window.lineSeen;
  });
/** a pinch around the spot, one step a frame */
const zoomTo = async (scale) => {
  js((wanted) => {
    const surface = document.querySelector('.react-transform-wrapper');
    const ring = document.querySelector('[data-ring]').getBoundingClientRect();
    const step = () => {
      const zoom = Number(
        document
          .querySelector('.react-transform-component > div')
          .style.getPropertyValue('--zoom'),
      );
      const left = Math.log2(wanted / zoom);
      if (Math.abs(left) < 0.02) return;
      surface.dispatchEvent(
        new WheelEvent('wheel', {
          bubbles:    true,
          cancelable: true,
          ctrlKey:    true,
          clientX:    ring.x + ring.width / 2,
          clientY:    ring.y + ring.height / 2,
          deltaY:     Math.max(-25, Math.min(25, -100 * left)),
        }),
      );
      requestAnimationFrame(step);
    };
    step();
  }, scale);
  await rest(400);
};
/** the hand takes the desk at the middle and goes about: far to each side, and home again */
const ROUND = [
  [ 700, 450 ],
  [ 1000, 450 ],
  [ 1000, 800 ],
  [ 500, 860 ],
  [ 60, 700 ],
  [ 20, 450 ],
  [ 60, 60 ],
  [ 500, 20 ],
  [ 1000, 60 ],
  [ 500, 450 ],
];
const drag = async () => {
  ab('mouse', 'move', '500', '450');
  ab('mouse', 'down');
  let [ x, y ] = [ 500, 450 ];

  for (const [ toX, toY ] of ROUND) {
    for (const share of [ 0.5, 1 ])
      ab(
        'mouse',
        'move',
        String(Math.round(x + (toX - x) * share)),
        String(Math.round(y + (toY - y) * share)),
      );
    [ x, y ] = [ toX, toY ];
  }
  ab('mouse', 'up');

  // glides of the page's own: far away, and back to the spot, whose board may have to load again
  for (const isHome of [ false, true ]) {
    const to = js((isToSpot) => {
      const one = isToSpot
        ? '.loupe-map [class*="muted-foreground/60"]'
        : '.loupe-map';
      const box = document.querySelector(one).getBoundingClientRect();

      return isToSpot
        ? [ box.x + box.width / 2, box.y + box.height / 2 ]
        : [ box.right - 14, box.bottom - 14 ];
    }, isHome);
    ab('mouse', 'move', ...to.map(String));
    ab('mouse', 'down');
    ab('mouse', 'up');
    await rest(isHome ? 700 : 400);
  }
  js(() =>
    document
      .querySelector('[data-list]')
      .scrollBy({ behavior: 'smooth', top: 400 }),
  );
  await rest(500);
};

ab('set', 'viewport', '1440', '900');
const { asks } = await view();

for (const { id, isMoved } of asks) {
  if (isMoved) continue;
  let seen = { arrows: 0, frames: 0, loading: 0, onSpot: 0, wrong: [] };

  for (const scale of [ 0.3, 0.7, 1.6 ]) {
    ab('open', `${ page }/ask/${ id.replace('ask-', '') }`);
    ab('wait', '[data-ring]');
    await rest(700);
    startReading();
    await zoomTo(scale);
    await drag();
    const one = stopReading();
    seen = {
      arrows:  seen.arrows + one.arrows,
      frames:  seen.frames + one.frames,
      loading: seen.loading + one.loading,
      onSpot:  seen.onSpot + one.onSpot,
      wrong:   [ ...seen.wrong, ...one.wrong.map((wrong) => [ scale, ...wrong ]) ],
    };
  }
  check(
    `${ id }: the line is on its spot in ${ seen.onSpot } frames and points to it from the edge in ${ seen.arrows }, never loose`,
    seen.wrong.length === 0 && seen.onSpot > 30 && seen.arrows > 0,
    seen.frames,
    seen.wrong.length,
    seen.wrong.slice(0, 3),
  );
  if (shots) ab('screenshot', join(shots, `${ id }.png`));
}
// a comment on an element the designer then takes away: its line goes with it, and nothing else has to move
spawnSync(
  'node',
  [
    'cli/vellum.ts',
    'comments',
    job,
    'open',
    '--as',
    'clio',
    'Main',
    'Jessica',
    'right?',
  ],
  { cwd: app },
);
const { boards: folder } = JSON.parse(
  readFileSync(join(job, 'asks.json'), 'utf8'),
);
const main = join(job, folder, 'Main.dc.html');
const html = readFileSync(main, 'utf8');
const { comments } = await view();
const { address, number } = comments.at(-1);
const isTied = () =>
  js(() => !document.querySelector('[data-leader]').hasAttribute('hidden'));
ab('open', `${ page }/comment/${ number }`);
ab('wait', '[data-ring]');
await rest(900);
const wasTied = isTied();
writeFileSync(
  main,
  html
    .replace(` data-vellum="${ address.number }"`, '')
    .replaceAll('Jessica', 'Nobody'),
);
const isLeft = await until(isTied, (is) => !is);
const isSaid = js(() =>
  document.querySelector('aside').innerText.includes('moved'),
);
writeFileSync(main, html);
check(
  'a spot taken off its board takes its line along',
  wasTied && !isLeft && isSaid,
  wasTied,
  isLeft,
  isSaid,
);

// what one move of the view costs, all boards on screen
ab('open', page);
await rest(800);
js(() => document.querySelector('[data-ask] a').click());
await rest(1200);
await zoomTo(0.06);
const cost = js(() => {
  const start = performance.now();

  for (let turn = 0; turn < 100; turn += 1)
    window.dispatchEvent(new Event('vellum:moved'));

  return (performance.now() - start) / 100;
});
const boards = js(() => document.querySelectorAll('[data-board]').length);
check(
  `a move of the view draws the line in ${ cost.toFixed(1) } ms with ${ boards } boards`,
  cost < 4,
  cost,
);
tally('line');
