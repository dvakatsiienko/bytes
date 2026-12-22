// line.mjs all <port> <job> <pid> <session> [shots dir] — the line from the panel to the open ask's spot, read in every frame
// while a real mouse drags the boards about, at three zooms. One `✅` or `🐞` line an ask.
import { join } from 'node:path';

import { drive } from './drive.mjs';

const [ part, port, job, pid, session, shots ] = process.argv.slice(2);
if (!(part && port && job && pid && session)) {
  console.error('line: all <port> <job> <pid> <session> [shots dir]');
  process.exit(2);
}
const { ab, check, js, page, rest, tally, view } = drive(port, job, session);

/** reads the line once a frame, as it was painted, until `stopReading` */
const startReading = () =>
  js(() => {
    const seen = { arrows: 0, frames: 0, onSpot: 0, wrong: [] };
    // after the frame is painted: what draws in it may come later than this asks
    const next = () => {
      window.lineReader = requestAnimationFrame(() => setTimeout(read));
    };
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
      const starts = [ clear, quiet ].map((one) =>
        Number(/^M\S+ (\S+?)L/.exec(one.getAttribute('d'))?.[ 1 ]),
      );
      if (!starts.some((start) => Math.abs(start - lampY) <= 1))
        seen.wrong.push([ 'out of the lamp', lampY, starts ]);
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
const zoomTo = (scale) =>
  js((wanted) => {
    const surface = document.querySelector('.react-transform-wrapper');
    const zoom = () =>
      Number(
        document
          .querySelector('.react-transform-component > div')
          .style.getPropertyValue('--zoom'),
      );
    const ring = document.querySelector('[data-ring]')?.getBoundingClientRect();
    const at = ring
      ? [ ring.x + ring.width / 2, ring.y + ring.height / 2 ]
      : [ 500, 450 ];

    for (
      let turn = 0;
      turn < 60 && Math.abs(Math.log2(wanted / zoom())) > 0.02;
      turn += 1
    )
      surface.dispatchEvent(
        new WheelEvent('wheel', {
          bubbles:    true,
          cancelable: true,
          clientX:    at[ 0 ],
          clientY:    at[ 1 ],
          ctrlKey:    true,
          deltaY:     Math.max(
            -100,
            Math.min(100, -100 * Math.log2(wanted / zoom())),
          ),
        }),
      );

    return zoom();
  }, scale);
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
  // a glide of the page's own, and a panel scrolled away under the line
  const map = js(() => {
    const box = document.querySelector('.loupe-map').getBoundingClientRect();

    return [ box.x + box.width / 2, box.y + box.height / 2 ];
  });
  ab('mouse', 'move', ...map.map(String));
  ab('mouse', 'down');
  ab('mouse', 'up');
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
  const zooms = [];
  let seen = { arrows: 0, frames: 0, onSpot: 0, wrong: [] };

  for (const scale of [ 0.3, 0.7, 1.6 ]) {
    ab('open', `${ page }/ask/${ id.replace('ask-', '') }`);
    ab('wait', '[data-ring]');
    await rest(700);
    startReading();
    zooms.push(zoomTo(scale));
    await drag();
    const one = stopReading();
    seen = {
      arrows: seen.arrows + one.arrows,
      frames: seen.frames + one.frames,
      onSpot: seen.onSpot + one.onSpot,
      wrong:  [ ...seen.wrong, ...one.wrong.map((wrong) => [ scale, ...wrong ]) ],
    };
  }
  check(
    `${ id }: the line is on its spot in ${ seen.onSpot } frames and points to it from the edge in ${ seen.arrows }, never loose`,
    seen.wrong.length === 0 && seen.onSpot > 30 && seen.arrows > 0,
    zooms,
    seen.frames,
    seen.wrong.length,
    seen.wrong.slice(0, 3),
  );
  if (shots) ab('screenshot', join(shots, `${ id }.png`));
}
tally('line');
