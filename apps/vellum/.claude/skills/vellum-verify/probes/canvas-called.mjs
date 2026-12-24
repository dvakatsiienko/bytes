/**
 * He tells the agents what he drew: `node canvas-called.mjs <port>`. Two of them wait by the command; he draws, takes one back,
 * rewords another and throws one away, all by the mouse and keys, an agent edits meanwhile, and he presses «call an agent», then
 * again with nothing new. In its own temp folder. Exit 1 on a miss.
 */
import { spawn } from 'node:child_process';
import { join } from 'node:path';

import { middle, openHandRoom } from './hand-room.mjs';

const port = Number(process.argv[ 2 ]);
if (!port) {
  console.error('canvas-called: <port>');
  process.exit(2);
}
const room = await openHandRoom(
  port,
  'called',
  'box old: an old one\nbox other: another one',
);
const { check, edit, env, filed, hand, id, open, rest, settled } = room;
const COMMAND = 4;
const tap = async (key, modifiers = 0) => {
  await hand.key('keyDown', key, modifiers);
  await hand.key('keyUp', key, modifiers);
  await hand.frame();
};
const waiters = [ 'clio', 'codie' ].map((name) => {
  const child = spawn(
    'node',
    [
      join(import.meta.dirname, '../../../../cli/vellum.ts'),
      'canvas',
      'map',
      'wait',
      '--as',
      name,
    ],
    { env },
  );
  const heard = { child, says: '' };

  for (const stream of [ child.stdout, child.stderr ])
    stream.on('data', (data) => {
      heard.says += data;
    });

  return heard;
});
const button = () =>
  hand.js(() => {
    const one = [ ...document.querySelectorAll('aside button') ].find(
      ({ innerText }) => innerText.trim() === 'call an agent',
    );

    return (
      one && {
        isOff: one.disabled || one.ariaDisabled === 'true',
        says:  one.closest('aside').innerText,
      }
    );
  });
const press = (words) =>
  hand.js(
    (text) =>
      [ ...document.querySelectorAll('button') ]
        .find(({ innerText }) => innerText.trim().startsWith(text))
        ?.click(),
    words,
  );
const until = async (isSo) => {
  for (let tries = 0; tries < 60 && !(await isSo()); tries += 1)
    await rest(100);
};
const draw = async (key, from, to, words) => {
  await tap(key);
  await hand.drag(from, to);
  await hand.type(words);
  await tap('Escape');
  await settled();
};

try {
  await open();
  await press('list');
  await until(async () => (await button()) !== undefined);
  const before = await button();
  // the list takes the right of the window
  await draw('r', [ 200, 600 ], [ 360, 680 ], 'a list');
  await draw('o', [ 450, 600 ], [ 610, 700 ], 'a mistake');
  await tap('z', COMMAND);
  await settled();
  await draw('t', [ 700, 640 ], [ 860, 680 ], 'a thought');
  await tap('Backspace');
  await settled();
  const { parts } = await room.look();
  const at = middle(parts[ id('an old one') ]);
  await hand.down(at);
  await hand.up();
  await hand.down(at, 2);
  await hand.up(2);
  await hand.frame();
  await hand.type(', reworded');
  await tap('Escape');
  await edit({
    does: 'change',
    part: id('another one'),
    set:  { text: 'by an agent' },
  });
  await settled();
  const now = Object.entries(await filed());
  const list = now.find(([ , { text }]) => text === 'a list')?.[ 0 ];
  const ready = await button();
  await press('call an agent');
  await until(() => waiters.every(({ says }) => says.includes('a list')));
  const heard = waiters.map(({ says }) => says);
  const times = (text, words) => text.split(words).length - 1;
  check(
    'each of two that wait hears once of the part he drew and of the one he reworded, by id and words, and of nothing else',
    list !== undefined &&
      heard.every(
        (says) =>
          times(says, '"a list"') === 1 &&
          times(says, '"an old one, reworded"') === 1 &&
          says.includes(`${ list }~`) &&
          says.includes(`${ id('an old one') }~`) &&
          ![ 'a mistake', 'a thought', 'by an agent' ].some((words) =>
            says.includes(words),
          ),
      ),
    { heard, now },
  );
  await until(async () => (await button()).isOff);
  await rest(300);
  const after = await button();
  await press('call an agent');
  await rest(1500);
  check(
    'with nothing new the button is dim, before and after, and the line beside it says when an agent was called',
    before.isOff &&
      !ready.isOff &&
      after.isOff &&
      /called at \d\d:\d\d|read by an agent/u.test(after.says) &&
      waiters.every(({ says }, index) => says === heard[ index ]),
    { after, before, ready },
  );
} finally {
  for (const { child } of waiters) child.kill();
  await room.close();
}
room.tally('canvas-called');
