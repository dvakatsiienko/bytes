/**
 * An agent's edit while dima has the part in his hand: `node canvas-held.mjs <port> waits|long`. `waits`: the real command rewords,
 * moves and deletes the part he drags and rewords another, before and after he lets go; a second tab; a server that starts
 * anew in the middle; a tab that is closed. `long`: he holds on for 70 s. In its own temp folder. Exit 1 on a miss.
 */
import { spawn } from 'node:child_process';

import { app } from './drive.mjs';
import { holdOf, openHandRoom } from './hand-room.mjs';

const port = Number(process.argv[ 2 ]);
const part = process.argv[ 3 ];
if (!port || ![ 'long', 'waits' ].includes(part)) {
  console.error('canvas-held: <port> waits|long');
  process.exit(2);
}
const room = await openHandRoom(port, `held-${ part }`);
const { ab, check, edit, env, filed, hand, id, look, open, rest, settled } =
  room;

/** the command as an agent runs it: what it said and when, and how it ended */
const cli = (...words) => {
  const start = Date.now();
  const run = { said: '' };
  const child = spawn(
    process.execPath,
    [ 'cli/vellum.ts', 'canvas', 'map', ...words ],
    { cwd: app, env },
  );

  for (const stream of [ child.stdout, child.stderr ])
    stream.on('data', (text) => {
      run.said += text;
      if (run.said.includes('dima has')) run.waitedAt ??= Date.now() - start;
    });
  run.ends = new Promise((resolve) => {
    child.on('close', (code) => {
      run.code = code;
      run.took = Date.now() - start;
      resolve(run);
    });
  });

  return run;
};
const box = id('where you are now');
const circle = id('it goes well');
const marked = async (one) =>
  new RegExp(`${ one }~\\w+`, 'u').exec((await cli().ends).said)[ 0 ];
/** he takes the box and keeps it in his hand */
const take = async (page) => {
  const from = holdOf.low(page.parts[ box ]);
  await hand.down(from);
  await hand.go([ from[ 0 ] + 90, from[ 1 ] + 40 ]);
};

try {
  let now = await open();

  if (part === 'waits') {
    const old = await marked(box);
    await edit({ does: 'change', part: box, set: { text: 'said since' } });
    const mark = await marked(box);
    now = await settled();
    const was = await filed();
    await take(now);
    const [ words, move, gone, late, other ] = [
      [ 'change', mark, 'new words', '--as', 'clio' ],
      [ 'move', mark, '0,900', '--as', 'clio' ],
      [ 'delete', mark, '--as', 'clio' ],
      [ 'change', old, 'over it', '--as', 'codie' ],
      [ 'change', circle, 'at once', '--as', 'clio' ],
    ].map((asked) => cli(...asked));
    await other.ends;
    await rest(1500);
    const mid = await filed();
    const shown = await look();
    const waiting = [ words, move, gone, late ];
    check(
      'while he drags a box, other words for another part land at once; those for the box, a move and a delete say within 1 s that they wait for dima, and nothing about the box',
      other.code === 0 &&
        other.took < 1500 &&
        mid[ circle ].text === 'at once' &&
        waiting.every(
          ({ code, said, waitedAt }) =>
            code === undefined &&
            waitedAt < 1000 &&
            said.includes(`dima has ${ box }`) &&
            !said.includes('said since'),
        ) &&
        JSON.stringify(mid[ box ]) === JSON.stringify(was[ box ]) &&
        shown.isHeld,
      waiting,
      other,
      mid[ box ],
    );
    await hand.up();
    await Promise.all(waiting.map(({ ends }) => ends));
    now = await settled();
    const is = await filed();
    check(
      'he lets go: his place stands with the new words, the move, the delete and the words by an old mark are refused by name',
      words.code === 0 &&
        is[ box ].text === 'new words' &&
        is[ box ].at.join() !== was[ box ].at.join() &&
        is[ box ].at.join() !== '0,900' &&
        [ move, gone, late ].every(
          ({ code, said }) =>
            code === 1 && said.includes(`${ box } was changed since`),
        ) &&
        /said since|new words/u.test(late.said),
      waiting,
      is[ box ],
    );

    // a second tab of his, by its own key
    await take(now);
    await rest(300);
    const second = await hand.js(
      async (held) =>
        (
          await fetch('/api/canvases/map/hold', {
            body:    JSON.stringify({ key: 'another', page: 'other', part: held }),
            headers: { 'content-type': 'application/json' },
            method:  'POST',
          })
        ).json(),
      box,
    );
    await hand.key('keyDown', 'Escape');
    await hand.up();
    await rest(300);
    const free = await cli('change', box, 'put back', '--as', 'clio').ends;
    check(
      'a second page of his does not get it; put back by Esc it is free at once',
      second.isYours === false &&
        free.code === 0 &&
        free.waitedAt === undefined,
      second,
      free,
    );

    // the first tab finds another one there
    now = await settled();
    const place = (await filed())[ box ].at.join();
    await hand.js(
      (held) =>
        fetch('/api/canvases/map/hold', {
          body:    JSON.stringify({ key: 'other-tab', page: 'other', part: held }),
          headers: { 'content-type': 'application/json' },
          method:  'POST',
        }).then(() => 1),
      box,
    );
    await take(now);
    await rest(400);
    const taken = await look();
    const says = await hand.js(() => document.body.innerText);
    await hand.up();
    await settled();
    check(
      'a part another window of his holds is back in its place, and the page says why',
      !taken.isHeld &&
        says.includes('another window of yours holds it') &&
        (await filed())[ box ].at.join() === place,
      taken.isHeld,
    );
    await hand.js(
      (held) =>
        fetch('/api/canvases/map/hold', {
          body: JSON.stringify({
            isOver: true,
            key:    'other-tab',
            page:   'other',
            part:   held,
          }),
          headers: { 'content-type': 'application/json' },
          method:  'POST',
        }).then(() => 1),
      box,
    );

    now = await open();
    await take(now);
    await rest(300);
    const through = cli('change', box, 'through it', '--as', 'clio');
    await rest(1200);
    await room.kill();
    await rest(700);
    await room.serve();
    await rest(2500);
    const stillWaits = through.code === undefined;
    const kept = (await filed())[ box ].text;
    await hand.up();
    await through.ends;
    now = await settled();
    check(
      'a server that starts anew in the middle of a drag: the same edit waits on, and lands once he lets go',
      stillWaits &&
        kept === 'put back' &&
        through.code === 0 &&
        (await filed())[ box ].text === 'through it',
      through,
      kept,
    );

    const before = (await filed())[ box ];
    await take(now);
    await rest(300);
    const after = cli('change', box, 'he is gone', '--as', 'clio');
    await rest(1000);
    const closedAt = Date.now();
    ab('close');
    await after.ends;
    const last = (await filed())[ box ];
    check(
      'his tab is closed in the middle of a drag: the edit lands within 20 s, and the part stands where the file had it',
      after.waitedAt !== undefined &&
        after.code === 0 &&
        Date.now() - closedAt < 20_000 &&
        last.text === 'he is gone' &&
        last.at.join() === before.at.join(),
      after,
      last,
    );
  }

  if (part === 'long') {
    await take(now);
    await rest(300);
    const before = JSON.stringify(await filed());
    const asked = cli('change', box, 'too late', '--as', 'clio');
    await asked.ends;
    await rest(Math.max(0, 70_000 - asked.took));
    const isHeld = (await look()).isHeld;
    const mid = JSON.stringify(await filed());
    await hand.up();
    await settled();
    check(
      'he holds on for 70 s: the command ends after 60 with nothing done, and none of it comes later',
      asked.code === 4 &&
        asked.took > 58_000 &&
        asked.took < 64_000 &&
        asked.said.includes('nothing was saved') &&
        isHeld &&
        mid === before &&
        (await filed())[ box ].text === 'where you are now',
      asked,
      isHeld,
    );
  }
} finally {
  await room.close();
}
room.tally(`canvas-held ${ part }`);
