// agents.mjs all <port> <job> <pid> <session> — the agents' side when the server goes away under it, on a job and on a drawing, and a
// long print with an error behind it. The command itself, through a door that drops one call. No browser.
import { spawn, spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdirSync, mkdtempSync } from 'node:fs';
import { createServer, request } from 'node:http';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';

import { serveCanvas } from './canvas-server.mjs';
import { app, drive } from './drive.mjs';

const [ part, port, job, pid, session ] = process.argv.slice(2);
if (!(part && port && job && pid && session)) {
  console.error('agents: all <port> <job> <pid> <session>');
  process.exit(2);
}
const { check, rest, tally, until } = drive(port, job, session);
const root = mkdtempSync(join(tmpdir(), 'vellum-agents-'));
mkdirSync(join(root, 'repo'));
const env = {
  ...process.env,
  PORT:         port,
  VELLUM_DATA:  join(root, 'data'),
  VELLUM_JOBS:  dirname(job),
  VELLUM_REPOS: join(root, 'repo'),
};
const isUp = () =>
  fetch(`http://localhost:${ port }/api/health`).then(
    () => true,
    () => false,
  );
process.kill(Number(pid));
await until(isUp, (is) => !is);
const server = await serveCanvas(env);

/** the server's door: it drops the first call of a name, as a server does that dies before it heard it */
let dropped = '';
const drops = [];
const door = createServer((asked, answer) => {
  if (dropped !== '' && asked.url.endsWith(dropped)) {
    drops.push(asked.url);
    dropped = '';
    asked.socket.destroy();

    return;
  }
  const on = request(
    {
      headers: asked.headers,
      host:    'localhost',
      method:  asked.method,
      path:    asked.url,
      port,
    },
    (said) => {
      answer.writeHead(said.statusCode, said.headers);
      said.pipe(answer);
    },
  );
  on.on('error', () => answer.destroy());
  answer.on('close', () => on.destroy());
  asked.pipe(on);
});
const own = Number(port) + 3;
await new Promise((resolve) => {
  door.listen(own, 'localhost', resolve);
});
const through = { ...env, VELLUM_URL: `http://localhost:${ own }` };
const straight = { ...env, VELLUM_URL: `http://localhost:${ port }` };
const vellum = (args, input) =>
  spawnSync('node', [ 'cli/vellum.ts', ...args ], {
    cwd:       app,
    encoding:  'utf8',
    env:       straight,
    input,
    maxBuffer: 1e8,
  });
const waiters = [];
const wait = (args) => {
  const child = spawn('node', [ 'cli/vellum.ts', ...args ], {
    cwd: app,
    env: through,
  });
  const one = { child, err: '', out: '' };

  for (const [ name, stream ] of [
    [ 'out', child.stdout ],
    [ 'err', child.stderr ],
  ])
    stream.on('data', (chunk) => {
      one[ name ] += chunk;
    });
  waiters.push(child);

  return one;
};
process.once('exit', () => {
  for (const child of [ ...waiters, server ]) child.kill('SIGKILL');
});
const post = async (path, body) =>
  (
    await fetch(`http://localhost:${ port }/api/${ path }`, {
      body:    JSON.stringify(body),
      headers: { 'content-type': 'application/json' },
      method:  'POST',
    })
  ).json();

vellum([ 'canvas', 'map', 'draw', 'repo', 'layout/samples/two-sections.parts' ]);
const jobAt = `jobs/${ basename(job) }`;
const sources = {
  'a drawing': {
    call: '/printed',
    say:  async (text) => {
      const write = {
        id:   randomUUID(),
        kind: 'open',
        spot: { at: [ 0, 0 ] },
        text,
      };
      await post('canvases/map/comments', { by: 'dima', writes: [ write ] });
      await post('canvases/map/send', { key: randomUUID() });
    },
    wait: [ 'canvas', 'map', 'wait', '--as', 'clio' ],
  },
  'a job': {
    call: '/delivered',
    say:  (note) =>
      post(`${ jobAt }/answer`, {
        id:      'ask-1',
        isReady: true,
        key:     randomUUID(),
        note,
        pick:    0,
        sendNow: true,
      }),
    wait: [ 'wait', job ],
  },
};

const runs = Object.entries(sources).map(
  async ([ name, { call, say, wait: args }]) => {
    const one = wait(args);
    await until(
      () => one.err,
      (text) => text.includes('waiting'),
    );
    await rest(700);

    return { args, call, name, one, say };
  },
);

for (const { args, call, name, one, say } of await Promise.all(runs)) {
  dropped = call;
  await say('his first word');
  await until(
    () => one.out,
    (text) => text.includes('his first word'),
  );
  // the call that was dropped is made again
  await rest(1500);
  const isDropped = drops.some((url) => url.endsWith(call));
  await say('his second word');
  await until(
    () => one.out,
    (text) => text.includes('his second word'),
  );
  await rest(700);
  const isAlive = one.child.exitCode === null;
  one.child.kill();
  const next = wait(args);
  await until(
    () => next.err,
    (text) => text.includes('waiting'),
  );
  await rest(1500);
  next.child.kill();
  check(
    `${ name }: a print the server heard nothing of is marked once it is back, and a new wait prints nothing of it`,
    isDropped &&
      isAlive &&
      one.out.split('his first word').length === 2 &&
      one.out.split('his second word').length === 2 &&
      !/his (?:first|second) word/u.test(next.out),
    { drops, isAlive },
    one,
    next.out,
  );
}

// 100 kB and more, and a number that is not there: through a pipe that is read late
const words = 'a long word of his '.repeat(200);
await post(`${ jobAt }/comments`, {
  by:     'clio',
  writes: Array.from({ length: 30 }, () => ({
    board: 'Main.dc.html',
    id:    randomUUID(),
    kind:  'open at pin',
    pin:   'ask-1',
    text:  words,
  })),
});
const numbers = Array.from({ length: 30 }, (_, index) => String(index + 1));
const { stderr, stdout } = spawnSync(
  'bash',
  [
    '-c',
    '{ node cli/vellum.ts comments "$0" --as crow "$@"; echo "exit $?" >&2; } | { sleep 1; cat; }',
    job,
    ...numbers,
    '999',
  ],
  { cwd: app, encoding: 'utf8', env: straight, maxBuffer: 1e8 },
);
check(
  'a long list with a wrong number behind it goes out whole, then the error and its exit code',
  stdout.split(words.trim()).length === 31 &&
    stdout.length > 100_000 &&
    stderr.includes('there is no comment #999') &&
    stderr.includes('exit 1'),
  stdout.length,
  stdout.split(words.trim()).length,
  stderr,
);
door.closeAllConnections();
door.close();
console.log(`pid=${ server.pid }`);
tally('agents');
