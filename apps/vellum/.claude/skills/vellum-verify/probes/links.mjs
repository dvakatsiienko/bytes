// links.mjs all <port> <job> <pid> <session> — the links an agent gets for dima, and a page that is older than the one the
// server hands out, one `✅` or `🐞` line a check. The newer build is faked in the browser, so other runs keep their page.
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { app, drive } from './drive.mjs';

const [ part, port, job, pid, session ] = process.argv.slice(2);
if (!(part && port && job && pid && session)) {
  console.error('links: all <port> <job> <pid> <session>');
  process.exit(2);
}
const { ab, check, js, key, page, rest, tally, type, until, view } = drive(
  port,
  job,
  session,
);
const vellum = (input, ...args) => {
  const { status, stderr, stdout } = spawnSync(
    'node',
    [ 'cli/vellum.ts', ...args ],
    { cwd: app, encoding: 'utf8', input },
  );

  return { code: status, err: stderr, out: stdout };
};
const comment = (by, words) =>
  vellum('', 'comments', job, 'open', '--as', by, 'Main', 'ask-1', words).out;

const opened = comment('clio', 'which font?');
const asks = vellum('', 'round', job);
comment('designer', 'is it too wide?');
const one = vellum('', 'round', job);
const none = vellum('', 'round', job);
comment('designer', 'and this?');
const said = vellum(
  '#2 reply or too high?\n',
  'comments',
  job,
  'answer',
  '--as',
  'designer',
).out;
const two = vellum('', 'round', job);
check(
  "an agent's comment and answer print their link; `round` tells of the asks once, then of the designer's comments no link told of, one link for all, and is refused with nothing new",
  // a hint about `--ask` may stand under it
  opened.split('\n')[ 0 ].endsWith(`${ page }/comment/1`) &&
    asks.out.trim().endsWith(`2 asks → ${ page }/ask/1`) &&
    one.out.trim().endsWith(`1 comment → ${ page }/comment/2`) &&
    none.code === 1 &&
    said.trimEnd().endsWith(`${ page }/comment/2`) &&
    two.out.trim().endsWith(`2 comments → ${ page }/comments`),
  opened,
  asks,
  one,
  none,
  said,
  two,
);

const path = join(job, 'asks.json');
writeFileSync(
  path,
  JSON.stringify({
    ...JSON.parse(readFileSync(path, 'utf8')),
    asks:  [],
    round: 2,
  }),
);
comment('designer', 'a new round, no asks');
const alone = vellum('', 'round', job);
check(
  'a round with a comment and no asks goes out',
  alone.code === 0 &&
    alone.out.includes(`round 2: 1 comment → ${ page }/comment/4`),
  alone,
);

// a newer page on the server
const health = await (
  await fetch(`http://localhost:${ port }/api/health`)
).json();
const built = readFileSync(join(app, 'dist/.code'), 'utf8');
const isTold = () =>
  js(() => document.body.innerText.includes('a new version is here'));
const pretend = () =>
  js(() => {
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
const isOld = () => js(() => window.isOldPage === true);
ab('close');
ab('set', 'viewport', '1440', '900');
ab('open', `${ page }/comment/2`);
ab('wait', '[data-line]');
await rest(500);
const early = isTold();
pretend();
ab('focus', '[data-line]');
type('half a word');

for (let tries = 0; tries < 60 && !isTold(); tries += 1) await rest(250);
await rest(4500);
const kept = [
  isTold(),
  isOld(),
  js(() => document.querySelector('[data-line]').value),
];
key('Escape');
await until(view, ({ comments }) => comments[ 1 ].words.length === 3);

for (let tries = 0; tries < 40 && isOld(); tries += 1) await rest(250);
const loaded = !isOld();
ab('wait', 'aside');
await rest(500);
pretend();
await rest(15_000);
check(
  'a newer page on the server: with words in a line the page says so and keeps them; with the line left it loads by itself, and never twice for one build',
  health.page === built &&
    !early &&
    kept.join() === 'true,true,half a word' &&
    loaded &&
    isOld() &&
    isTold(),
  [ health.page, built ],
  early,
  kept,
  loaded,
  [ isOld(), isTold() ],
);
ab('close');
tally('links');
