// still.mjs all <port> <job> <pid> <session> — the view in every frame: a refresh opens in place. One `✅` or `🐞` line a check.
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';

import { app, drive } from './drive.mjs';

const [ part, port, job, pid, session ] = process.argv.slice(2);
if (!(part && port && job && pid && session)) {
  console.error('still: all <port> <job> <pid> <session>');
  process.exit(2);
}
const { ab, check, js, page, rest, tally } = drive(port, job, session);

const moves = () => js(() => window.moves);
const isRung = () => js(() => !!document.querySelector('[data-ring]'));
/** its boards run and have told where the element is */
const opened = async (path) => {
  ab('open', `${ page }${ path }`);
  ab('wait', '[data-ring]');
  await rest(1200);
};
const refreshed = async () => {
  const before = (await moves()).at(-1);
  ab('reload');
  ab('wait', '[data-ring]');
  await rest(1200);
  const after = await moves();

  return {
    after,
    before,
    isStill:
      isRung() &&
      after.length === 1 &&
      after[ 0 ].every((one, index) => Math.abs(one - before[ index ]) < 0.1),
  };
};

ab(
  '--init-script',
  join(import.meta.dirname, 'moves.js'),
  'open',
  'about:blank',
);
ab('set', 'viewport', '1440', '900');
spawnSync(
  'node',
  [
    'cli/vellum.ts',
    'comments',
    job,
    'open',
    '--as',
    'clio',
    'admin-900',
    'save',
    'is this right?',
  ],
  { cwd: app },
);

await opened('/ask/2');
let seen = await refreshed();
check('a refresh on an ask draws its first frame in place', seen.isStill, seen);

ab('mouse', 'move', '500', '400');
ab('mouse', 'wheel', '300', '200');
await rest(300);
seen = await refreshed();
check('a view he panned to is there again', seen.isStill, seen);

await opened('/comment/1');
seen = await refreshed();
check('so it is on a comment', seen.isStill, seen);

ab('open', page);
ab('wait', '[data-ring]');
const [ first ] = await moves();
check(
  'a job’s bare link begins at its first ask, not at all the boards',
  first[ 0 ] > 0.3,
  first,
);

ab('close');
tally('still');
