/**
 * He tells the agents what he drew: `node canvas-called.mjs <port>`. Two of them wait by the command; he draws, takes one back,
 * rewords another and throws one away, all by the mouse and keys, an agent edits meanwhile, and he presses «wake an agent», then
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
      ({ innerText }) => innerText.trim() === 'wake an agent',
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
  if (key === 't') {
    await hand.type(words);
    await tap('Escape');
    await settled();
  } else await room.sayOnNew(words);
};

try {
  await open();
  await press('list');
  await until(async () => (await button()) !== undefined);
  const before = await button();
  // the list takes the right of the window
  await draw('r', [ 200, 600 ], [ 360, 680 ], 'a list');
  await draw('o', [ 450, 600 ], [ 610, 700 ], 'a mistake');
  // the words, then the circle
  await tap('z', COMMAND);
  await settled();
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
  await press('wake an agent');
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
  await press('wake an agent');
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

  // he ticks what an agent asks: the words that say where it is have the button beside them
  await room.call('/map/comments', {
    by:     'clio',
    writes: [
      {
        asks: { pick: 'keep it' },
        id:   'asks-1',
        kind: 'open',
        spot: { part: id('an old one') },
        text: 'keep the old one?',
      },
    ],
  });
  await open('/comment/1');
  await until(() =>
    hand.js(() => document.querySelector('[data-resolve]') !== null),
  );
  await rest(500);
  const inComment = () =>
    hand.js(() => {
      const one = document.querySelector('[data-comment="1"]');
      const wake = [ ...one.querySelectorAll('button') ].find(
        ({ innerText }) => innerText.trim() === 'wake an agent',
      );

      return {
        isOff:    wake?.disabled,
        isThere:  wake !== undefined,
        standing: one.querySelector('[data-standing]')?.innerText,
        whole:    one.innerText,
      };
    });
  const asked = await inComment();

  // both were woken already, and their answer to that is their own: they are gone, so nobody reads the tick by itself
  for (const { child } of waiters) child.kill();
  await rest(300);
  await tap('Enter');
  await until(async () => (await inComment()).isThere);
  const ticked = await inComment();
  await hand.js(() =>
    [ ...document.querySelectorAll('[data-comment="1"] button') ]
      .find(({ innerText }) => innerText.trim() === 'wake an agent')
      .click(),
  );
  await until(async () => (await inComment()).isOff);
  const woken = await inComment();
  check(
    'a tick on a drawing says «ticked, not read yet», with «wake an agent» beside it, which rests once pressed',
    !asked.isThere &&
      ticked.standing === 'ticked, not read yet' &&
      !ticked.isOff &&
      !/ready|call an agent/u.test(ticked.whole) &&
      woken.isOff,
    asked,
    ticked,
    woken,
  );
} finally {
  for (const { child } of waiters) child.kill();
  await room.close();
}
room.tally('canvas-called');
