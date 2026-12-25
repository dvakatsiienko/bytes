/**
 * The canvas command against a real server: `node canvas-cli.mjs <port>`. A
 * canvas of 12 parts, one edit of each kind and how much is typed for it; 20
 * commands at once with the server killed under them, three times; a server
 * that dies with the edit in the log; 20 commands with no server up. All in its own temp folder. Exit 1 on a miss.
 */
import { execFile } from 'node:child_process';
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { createServer, request } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { readCanvas } from '../../../../server/canvas/canvas-file.ts';
import { serveCanvas } from './canvas-server.mjs';

const app = join(import.meta.dirname, '../../../..');
const port = Number(process.argv[ 2 ]);
if (!port) {
  console.error('canvas-cli: <port>');
  process.exit(2);
}
const root = mkdtempSync(join(tmpdir(), 'vellum-canvas-cli-'));

for (const dir of [ 'frame', 'bytes', 'jobs' ]) mkdirSync(join(root, dir));
const file = join(root, 'frame/vellum/map.canvas.json');
const url = `http://localhost:${ port }`;
const { VELLUM_URL: _others, ...inherited } = process.env;
const env = {
  ...inherited,
  PORT:         String(port),
  VELLUM_DATA:  join(root, 'data'),
  VELLUM_JOBS:  join(root, 'jobs'),
  VELLUM_REPOS: `${ join(root, 'frame') }:${ join(root, 'bytes') }`,
};

let misses = 0;
let checks = 0;
const check = (what, isGood, ...saw) => {
  checks += 1;
  if (!isGood) misses += 1;
  console.log(
    isGood
      ? `✅ ${ what }`
      : `🐞 ${ what } — ${ JSON.stringify(saw).slice(0, 1500) }`,
  );
};
const rest = (ms) =>
  new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
const serve = () => serveCanvas(env);
const kill = (child) =>
  new Promise((resolve) => {
    child.on('exit', resolve);
    child.kill('SIGKILL');
  });
/** a server a command started is no child of this script; its health said its pid */
const processOf = (pid) => ({
  kill: () => process.kill(pid, 'SIGKILL'),
  on:   (_event, resolve) => {
    const timer = setInterval(() => {
      try {
        process.kill(pid, 0);
      } catch {
        clearInterval(timer);
        resolve();
      }
    }, 20);
  },
});
/** `to` null: the server of its own port, which it starts when none is up */
const vellum = (args, to = url) =>
  new Promise((resolve) => {
    execFile(
      process.execPath,
      [ 'cli/vellum.ts', ...args ],
      { cwd: app, env: { ...env, ...(to && { VELLUM_URL: to }) } },
      (error, out, err) =>
        resolve({ code: error?.code ?? 0, err: err.trim(), out: out.trim() }),
    );
  });
const parts = () => {
  const read = readCanvas(readFileSync(file, 'utf8'));

  return read.is === 'good' ? [ ...read.canvas ] : [];
};
const editIn = (out) => / edit (?<id>[a-z0-9]+)/u.exec(out)?.groups?.id;

let server = await serve();
try {
  await vellum([ 'canvas', 'map', 'new', 'frame' ]);

  for (let n = 0; n < 12; n += 1)
    await vellum([
      'canvas',
      'map',
      'add',
      'box',
      `${ (n % 4) * 304 },${ Math.floor(n / 4) * 136 }`,
      `part ${ n }`,
    ]);

  const typed = [
    [
      [ 'canvas', 'map', 'add', 'box', '1216,136', '--size', '240,72' ],
      'the new one',
    ],
    [[ 'canvas', 'map', 'change', 'b12', '--look', 'pill' ], 'other words' ],
    [[ 'canvas', 'map', 'move', 'b12', '1216,272' ]],
    [
      [ 'canvas', 'map', 'add', 'arrow', 'b1', 'b2', '--line', 'dashed' ],
      'sends',
    ],
    [[ 'canvas', 'map', 'delete', 'b3' ]],
  ];
  const said = [];

  for (const [ args, words ] of typed)
    said.push(await vellum(words === undefined ? args : [ ...args, words ]));
  const longest = Math.max(...typed.map(([ args ]) => args.join(' ').length));
  check(
    `five kinds of edit, one command each, at most ${ longest } characters typed, one line back with both ids`,
    longest <= 60 &&
      said.every(
        ({ code, out }) =>
          code === 0 && /^[a-z]\d+(?:~[0-9a-z]+)? .*edit [a-z0-9]+$/u.test(out),
      ) &&
      parts().length === 13,
    said,
  );

  // many commands at once, and the server gone in the middle of them
  const gone = [];

  for (const after of [ 3, 8, 14 ]) {
    const running = Array.from({ length: 20 }, (_, n) => {
      const words = `at once ${ after } ${ n }`;
      const args = [ 'canvas', 'map', 'add', 'box', `${ n },${ after }`, words ];

      return vellum(args).then((one) => ({ ...one, args, words }));
    });
    // once so many of them are in
    const until = parts().length + after;

    while (parts().length < until) await rest(1);
    await kill(server);
    const all = await Promise.all(running);
    server = await serve();
    // before anything is sent again: what a start alone makes of it
    await vellum([ 'canvas', 'map' ]);
    const count = (words) =>
      parts().filter(([ , { text }]) => text === words).length;
    const isRight = all.every(({ out, words }) =>
      out.startsWith('unknown')
        ? count(words) <= 1
        : count(words) === (out ? 1 : 0),
    );
    const unknown = all.filter(({ out }) => out.startsWith('unknown'));
    const again = await Promise.all(
      unknown.map(({ args, out }) =>
        vellum([ ...args.slice(0, -1), '--edit', editIn(out), args.at(-1) ]),
      ),
    );
    gone.push({
      isRight:
        isRight &&
        again.every(({ code }) => code === 0) &&
        unknown.every(({ words }) => count(words) === 1),
      refused: all.filter(({ out }) => out === '').length,
      saved:
        all.length -
        unknown.length -
        all.filter(({ out }) => out === '').length,
      unknown: unknown.length,
    });
  }
  check(
    `20 commands at once, the server killed under them, three times: a saved one is in once, one never sent is not, an unknown one is in once after the same command: ${ gone.map(({ refused, saved, unknown }) => `${ saved } saved, ${ unknown } unknown, ${ refused } never sent`).join('; ') }`,
    gone.every(
      ({ isRight, saved, unknown }) => isRight && saved > 0 && unknown > 0,
    ),
    gone,
  );

  // the server takes the edit and its answer never comes
  const deaf = createServer((req, res) => {
    const onward = request(
      `${ url }${ req.url }`,
      {
        headers: { ...req.headers, host: `localhost:${ port }` },
        method:  req.method,
      },
      (answer) => {
        if (req.url.endsWith('/edit')) return req.socket.destroy();
        res.writeHead(answer.statusCode, answer.headers);
        answer.pipe(res);
      },
    );
    req.pipe(onward);
  }).listen(0, 'localhost');
  await rest(50);
  const lost = [ 'canvas', 'map', 'add', 'text', '0,900', 'said once' ];
  const first = await vellum(lost, `http://localhost:${ deaf.address().port }`);
  const second = await vellum([ ...lost, '--edit', editIn(first.out) ?? 'none' ]);
  deaf.close();
  check(
    'a line that drops: «unknown» with the edit’s id, exit 3, and the same command with it adds nothing',
    first.out.startsWith('unknown, edit ') &&
      first.code === 3 &&
      second.code === 0 &&
      parts().filter(([ , { text }]) => text === 'said once').length === 1,
    first,
    second,
  );

  // two agents on one part, a mark, an undo of each one's own, and a merge that left the file broken
  const as = (who, ...args) => vellum([ 'canvas', 'map', ...args, '--as', who ]);
  const seenAt = ({ out }, id) =>
    new RegExp(`^${ id }~[0-9a-z]+`, 'mu').exec(out)?.[ 0 ] ?? 'none';
  const listed = seenAt(await vellum([ 'canvas', 'map' ]), 'b1');
  const old = parts().find(([ id ]) => id === 'b1')[ 1 ].text;
  const wordsNow = () => parts().find(([ id ]) => id === 'b1')[ 1 ].text;
  await as('clio', 'change', listed, 'clio was here');
  const unseen = await as('codie', 'change', listed, 'codie too');
  const bare = await as('codie', 'change', 'b1', 'codie too');
  const next = /b1~[0-9a-z]+/u.exec(bare.err)?.[ 0 ] ?? 'none';
  const landed = await as('codie', 'change', next, 'codie saw it');
  const stopped = await as('clio', 'undo');
  const taken = await as('codie', 'undo');
  const wordsBack = wordsNow();
  const again = await as('codie', 'redo');
  check(
    'an id with its mark: the second agent is refused with today’s words and the mark to send next, and each takes back its own',
    listed !== 'none' &&
      [ unseen, bare ].every(
        ({ code, err }) =>
          code === 1 &&
          err.includes('by clio') &&
          err.includes('"clio was here"'),
      ) &&
      landed.code === 0 &&
      stopped.code === 1 &&
      stopped.err.includes('b1 was changed since') &&
      taken.code === 0 &&
      wordsBack === 'clio was here' &&
      again.code === 0 &&
      wordsNow() === 'codie saw it',
    [ listed, old, unseen, bare, landed, stopped, taken, wordsBack, again ],
  );
  const whole = readFileSync(file, 'utf8');
  writeFileSync(file, `<<<<<<< HEAD\n${ whole }`);
  const given = as('clio', 'add', 'text', '0,1200', 'after the merge');
  const never = as('clio', 'add', 'text', '0,1300', 'never', '--edit', 'nevr2');
  await rest(3000);
  writeFileSync(file, whole);
  const mended = await Promise.all([ given, never ]);
  writeFileSync(file, '');
  const began = Date.now();
  const notNow = await as('clio', 'delete', 'b1', '--edit', 'late22');
  const waited = Date.now() - began;
  writeFileSync(file, whole);
  await vellum([ 'canvas', 'map' ]);
  const isKept = wordsNow() === 'codie saw it';
  check(
    `a file a merge left broken: the edit lands once it is mended, in once; one that stays so is «not now» after ${ (waited / 1000).toFixed(1) } s, exit 4, and nothing of it lands later`,
    mended.every(
      ({ code, err }) => code === 0 && err.includes('trying again'),
    ) &&
      notNow.code === 4 &&
      notNow.out.startsWith('not now, edit late22') &&
      waited > 9000 &&
      waited < 14_000 &&
      isKept,
    mended,
    notNow,
    waited,
  );
  // both landed on the mended file, and that one is put back
  writeFileSync(file, whole);

  // what a verb can't use is said and nothing is sent
  const before = readFileSync(file, 'utf8');
  const useless = [
    [ 'change', 'b1', '--in', 's1' ],
    [ 'change', 'b1' ],
    [ 'move', 'b1', '--size', '300,80' ],
    [ 'add', 'box', '0,0', 'two', '--line', 'dashed' ],
    [ 'delete', 'b1', 'b2' ],
  ];
  const told = [];

  for (const args of useless)
    told.push(await vellum([ 'canvas', 'map', ...args ]));
  check(
    'a flag or a word a verb has no use for: refused by name, the file the same',
    told.every(({ code, out }) => code !== 0 && out === '') &&
      readFileSync(file, 'utf8') === before,
    told,
  );

  // what the line of a refusal offers is taken by an add as by a change
  await vellum([ 'canvas', 'bare', 'new', 'frame' ]);
  const none = [ '--colour', 'none' ];
  const adds = [
    [ 'box', 'one', ...none, '--letters', 'none', '--look', 'none' ],
    [ 'box', 'two' ],
    [ 'arrow', 'b1', 'b2', ...none, '--line', 'none' ],
  ];
  const plain = [];

  for (const args of adds)
    plain.push(await vellum([ 'canvas', 'bare', 'add', ...args ]));
  const nones = readFileSync(
    join(root, 'frame/vellum/bare.canvas.json'),
    'utf8',
  );
  check(
    'an add with `none` for a colour, the letters, a look or a line has none of them',
    plain.every(({ code }) => code === 0) &&
      !/colour|letters|look|line|none/u.test(nones),
    { nones, plain },
  );

  // git renames a drawing with a comment on it, and the agent is told by the command alone what to do
  const drawing = join(root, 'frame/vellum/before.canvas.json');
  const drawn = [
    await vellum([ 'canvas', 'before', 'new', 'frame' ]),
    await vellum([ 'canvas', 'before', 'add', 'box', 'one' ]),
    await vellum([
      'canvas',
      'before',
      'comments',
      'open',
      '--as',
      'clio',
      'b1',
      'why',
    ]),
  ];
  mkdirSync(join(root, 'bytes/vellum'), { recursive: true });
  renameSync(drawing, join(root, 'bytes/vellum/after.canvas.json'));
  const seen = await vellum([ 'canvas', 'after' ]);
  const [ , call = '' ] =
    /renamed or moved: .*?canvas (?<call>.+)/u.exec(seen.out) ?? [];
  const joined = await vellum([ 'canvas', ...call.split(' ') ]);
  const after = await vellum([ 'canvas', 'after', 'comments', '--as', 'clio' ]);
  check(
    'a drawing renamed by git: the command says which one has its comments and no file, and the call it prints brings them',
    seen.out.includes('before in frame has 1 comment and no file any more') &&
      call === 'after join before' &&
      joined.code === 0 &&
      after.out.includes('#1 on b1') &&
      !after.out.includes('no file any more'),
    { drawn, joined, seen, after },
  );

  // with no server up each command starts one: the port lets one in, and the others touch nothing
  const starts = [];

  for (let time = 0; time < 3; time += 1) {
    await kill(server);
    const all = await Promise.all(
      Array.from({ length: 20 }, (_, n) =>
        vellum(
          [ 'canvas', 'map', 'add', 'box', `${ n },${ time }`, `start ${ time }` ],
          null,
        ),
      ),
    );
    const { pid } = await fetch(`${ url }/api/health`).then((one) => one.json());
    server = processOf(pid);
    starts.push(
      `${ all.filter(({ code }) => code === 0).length } saved, ${ parts().filter(([ , { text }]) => text === `start ${ time }`).length } in the file`,
    );
  }
  check(
    `20 commands at once with no server up, three times: ${ starts.join('; ') }`,
    starts.every((one) => one === '20 saved, 20 in the file'),
    starts,
  );
} finally {
  await kill(server);
  rmSync(root, { recursive: true });
}
console.log(`canvas: ${ checks - misses } ✅ · ${ misses } 🐞`);
process.exit(misses === 0 ? 0 : 1);
