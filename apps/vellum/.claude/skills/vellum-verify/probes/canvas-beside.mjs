/**
 * What he says on an empty spot holds to the part it stood nearest to: `node canvas-beside.mjs <port>`. He drags that part, an agent
 * moves it while he still writes, tidies all, deletes it, and an undo brings it back. In its own temp folder. Exit 1 on a miss.
 */
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';

import { middle, near, openHandRoom } from './hand-room.mjs';

const port = Number(process.argv[ 2 ]);
if (!port) {
  console.error('canvas-beside: <port>');
  process.exit(2);
}
const room = await openHandRoom(port, 'beside');
const { call, check, env, filed, hand, id, open, rest, settled } = room;
const tap = async (key, more) => {
  await hand.key('keyDown', key, 0, more);
  await hand.key('keyUp', key);
  await hand.frame();
};
const seen = () =>
  hand.js(() => {
    const rect = (one) => {
      if (!one) return null;
      const { height, width, x, y } = one.getBoundingClientRect();

      return [ x, y, width, height ];
    };

    return {
      line: rect(
        document.querySelector('[data-line*="/open/"]')?.closest('.slab'),
      ),
      marks: Object.fromEntries(
        [ ...document.querySelectorAll('[data-bubble]') ].map((mark) => [
          mark.dataset.bubble,
          rect(mark),
        ]),
      ),
      says: document.querySelector('[data-adrift]')?.innerText ?? null,
    };
  });
/** he had it last: the agent reads it and goes on by the mark it is told */
const edit = async (one) => {
  const told = JSON.stringify(await room.edit(one));
  const { saw } = /now it is \w+~(?<saw>\w+)/u.exec(told)?.groups ?? {};
  if (saw) await room.edit({ ...one, saw });
};
const said = async () => (await call('/map')).comments;
const you = id('where you are now');
/** the tip of the mark, from the left bottom corner of the part it is under */
const gapOf = ([ x, y, , h ], part) => [ x - part[ 0 ], y + h - part[ 1 ] - part[ 3 ] ];
const gapNow = async (number) => {
  const { parts } = await settled();

  return gapOf((await seen()).marks[ number ], parts[ you ]);
};
const pressUnder = async (right) => {
  const at = (await settled()).parts[ you ];
  await tap('c');
  await hand.down([ at[ 0 ] + right, at[ 1 ] + at[ 3 ] + 24 ]);
  await hand.up();
  await rest(300);
};

try {
  await open();
  await pressUnder(20);
  await hand.type('what stands here');
  await tap('Enter', { text: '\r' });
  await tap('Escape');
  await tap('Escape');
  await settled();
  const first = await gapNow(1);
  const at = (await settled()).parts[ you ];
  await hand.drag(middle(at), [
    at[ 0 ] + at[ 2 ] / 2 - 150,
    at[ 1 ] + at[ 3 ] / 2 + 130,
  ]);
  const dragged = (await settled()).parts[ you ];
  const after = await gapNow(1);
  check(
    'he drags the part it stood nearest to: the mark goes along, as far from it as before',
    !near(at, dragged, 40) && near(first, [ 20, 24 ]) && near(first, after),
    { after, at, dragged, first },
  );

  await pressUnder(90);
  const before = await seen();
  const { at: from } = (await filed())[ you ];
  await edit({ at: [ from[ 0 ], from[ 1 ] + 80 ], does: 'move', part: you });
  await rest(600);
  const meanwhile = await seen();
  await hand.type('written while it went');
  await tap('Enter', { text: '\r' });
  await tap('Escape');
  await tap('Escape');
  const landed = await gapNow(2);
  check(
    'an agent moves that part while he writes: his line goes along, and the comment lands beside the part',
    before.line !== null &&
      meanwhile.line !== null &&
      !near(before.line, meanwhile.line, 40) &&
      near(landed, [ 90, 24 ]),
    { before, landed, meanwhile },
  );

  // it may stand elsewhere and be of another size after it
  await edit({ does: 'change', part: you, set: { pin: null } });
  const untidy = (await filed())[ you ].at;
  await edit({ does: 'tidy' });
  const tidy = await gapNow(1);
  check(
    'a tidy takes it along too',
    untidy.join() !== (await filed())[ you ].at.join() && near(tidy, first),
    { first, tidy, untidy },
  );

  await hand.js(() => {
    history.pushState({ isLed: true }, '', '/canvas/map/comment/1');
    window.dispatchEvent(new PopStateEvent('popstate'));
  });
  await settled();
  const { marks: stood } = await seen();
  await edit({ does: 'delete', part: you });
  await rest(600);
  const gone = await seen();
  const read = execFileSync(
    'node',
    [
      join(import.meta.dirname, '../../../../cli/vellum.ts'),
      'canvas',
      'map',
      'comments',
      '--as',
      'clio',
    ],
    { encoding: 'utf8', env },
  );
  const [ kept ] = await said();
  check(
    'the part is deleted: the mark stays where it was, and he and an agent read that the drawing changed, and what is gone',
    near(stood[ 1 ].slice(0, 2), gone.marks[ 1 ].slice(0, 2)) &&
      gone.says === 'the drawing changed since: «where you are now» is gone' &&
      kept.place.is === 'here' &&
      read.includes(
        `the drawing changed since: it stood nearest to ${ you }, «where you are now», which is gone`,
      ),
    { gone, kept, read, stood },
  );
  await edit({ does: 'undo' });
  await rest(500);
  const back = await seen();
  const named = (await said()).map(({ address }) => address.name);
  check(
    'an undo brings the part back: nothing is said any more, and the agent reads which part it is by',
    back.says === null &&
      near(await gapNow(1), first) &&
      named.every((name) =>
        name.includes(`nearest to ${ you }: where you are now`),
      ),
    { back, named },
  );
} finally {
  await room.close();
}
room.tally('canvas-beside');
