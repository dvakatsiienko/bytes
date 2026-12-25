/**
 * A small sheet he puts together, and an agent reads: `node canvas-sheet.mjs <port>`. A section with a list on its left and a form on its
 * right is made larger, one part goes out and one goes in, by the mouse, then by keys; the command tells the same sheet by ids and
 * words each time. In its own temp folder. Exit 1 on a miss.
 */
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';

import { holdOf, openHandRoom } from './hand-room.mjs';

const port = Number(process.argv[ 2 ]);
if (!port) {
  console.error('canvas-sheet: <port>');
  process.exit(2);
}
const room = await openHandRoom(
  port,
  'sheet',
  `box save: a button to save
box help: a word of help
next
section page: the page
  box list: a list of orders
  box form: a form to change one`,
);
const { check, env, filed, hand, hisEdits, id, look, open, settled } = room;
const [ ALT, SHIFT ] = [ 1, 8 ];
const [ save, help, page, list, form ] = [
  'a button to save',
  'a word of help',
  'the page',
  'a list of orders',
  'a form to change one',
].map(id);
const read = () =>
  execFileSync(
    'node',
    [ join(import.meta.dirname, '../../../../cli/vellum.ts'), 'canvas', 'map' ],
    { encoding: 'utf8', env },
  );
/** the lines the command prints of the parts in the page, by id */
const told = () => {
  const lines = read().split('\n');

  return Object.fromEntries(
    [ save, help, page, list, form ].map((one) => [
      one,
      lines.find((line) => new RegExp(`^\\s*${ one }\\b`, 'u').test(line)) ?? '',
    ]),
  );
};
const WORDS = {
  [ form ]: 'a form to change one',
  [ help ]: 'a word of help',
  [ list ]: 'a list of orders',
  [ page ]: 'the page',
  [ save ]: 'a button to save',
};
const press = async (key, times, modifiers = ALT) => {
  for (let step = 0; step < times; step += 1)
    await hand.key('keyDown', key, modifiers, { autoRepeat: step > 0 });
  await hand.key('keyUp', key, modifiers);

  return settled();
};
const drag = async (from, to) => {
  await hand.drag(from, to);

  return settled();
};
/** what stands in the page, in the file and as the command tells it; the list left of the form */
const holds = async (inside, size) => {
  const file = await filed();
  const lines = told();
  const isIn = Object.keys(file).filter((one) => file[ one ].in === page);

  return {
    good:
      isIn.toSorted().join() === inside.toSorted().join() &&
      Object.entries(WORDS).every(([ one, words ]) =>
        lines[ one ].includes(words),
      ) &&
      [ save, help, list, form ].every(
        (one) =>
          new RegExp(`\\bin ${ page }\\b`, 'u').test(lines[ one ]) ===
          inside.includes(one),
      ) &&
      (!inside.includes(list) || file[ list ].at[ 0 ] < file[ form ].at[ 0 ]) &&
      file[ page ].size.every((length, axis) => length > size[ axis ]),
    isIn,
    lines,
    size: file[ page ].size,
  };
};

try {
  // by the mouse
  {
    const count = hisEdits();
    const { size } = (await filed())[ page ];
    await open(`/${ page }`);
    const se = await hand.js(() => {
      const { height, width, x, y } = document
        .querySelector('[data-handle=se]')
        .getBoundingClientRect();

      return [ x + width / 2, y + height / 2 ];
    });
    await drag(se, [ se[ 0 ] + 120, se[ 1 ] + 140 ]);
    let now = await open();
    await drag(holdOf.low(now.parts[ list ]), [ 1250, 200 ]);
    now = await look();
    const [ x, y, , h ] = now.parts[ page ];
    await drag(holdOf.low(now.parts[ save ]), [ x + 120, y + h - 30 ]);
    const is = await holds([ form, save ], size);
    check(
      'by the mouse the page is made larger, the list goes out and the button in, an edit each; an agent reads the same sheet by ids and words',
      is.good && hisEdits() - count === 3,
      is,
      hisEdits() - count,
    );
  }

  // by keys: the list comes back on the left, the button goes, and the page gets larger once more
  {
    const file = await filed();
    const { size } = file[ page ];
    const now = await open();
    const [ x, y ] = now.parts[ page ];
    // over the page, so he has a way to go
    await drag(holdOf.low(now.parts[ list ]), [ x + 90, y - 40 ]);
    const count = hisEdits();
    await open(`/${ list }`);
    await press('ArrowDown', 45);
    await open(`/${ save }`);
    await press('ArrowDown', 60);
    await open(`/${ page }`);
    await press('ArrowRight', 10, ALT + SHIFT);
    await press('ArrowDown', 10, ALT + SHIFT);
    const is = await holds([ form, list ], size);
    check(
      'by keys the list comes back at the left, the button goes out and the page is larger again, an edit each; the agent reads that too',
      is.good && hisEdits() - count === 4,
      is,
      hisEdits() - count,
    );
  }
} finally {
  await room.close();
}
room.tally('canvas-sheet');
