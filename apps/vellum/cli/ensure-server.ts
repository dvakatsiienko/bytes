import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, openSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

import {
  appDir,
  designsRootOf,
  isWorktree,
  pageCode,
  portOf,
  serverCode,
} from '../server/place.ts';
import type { Health } from '../wire/index.ts';

/**
 * The server this command talks to: the one of the checkout its file sits in,
 * or the one `VELLUM_URL` names. When it is down it is started; with
 * `VELLUM_URL` set nothing is, since that server is somebody else's.
 */

export const origin = process.env.VELLUM_URL ?? `http://localhost:${ portOf() }`;

/** the server's health, once it answers; a server that runs is never restarted, only named when its code is old */
export const ensureServer = async (): Promise<Health> => {
  const isOurs = process.env.VELLUM_URL === undefined;
  // before the port is asked: a tree with no offset of its own shares the main checkout's
  if (isOurs && !designsRootOf())
    throw new Error(
      'a worktree never touches the real designs: set VELLUM_DESIGNS to a folder of copies',
    );
  const running = await askHealth();
  if (running) {
    if (isOurs) {
      buildPage();
      warnOld(running);
    }

    return running;
  }
  if (!isOurs) throw new Error(`no server answers at ${ origin } (VELLUM_URL)`);

  return start();
};

/**
 * The source a build was tried for: once a command, and again under a `wait`
 * that runs for days when a merge brought a new page.
 */
let builtFor = '';

const start = async () => {
  buildPage();
  const logs = join(homedir(), '.local/state/vellum');
  mkdirSync(logs, { recursive: true });
  const logFile = join(logs, `server-${ portOf() }.log`);
  const log = openSync(logFile, 'w');
  // its own session, so it outlives this command and the terminal it ran in
  const child = spawn(process.execPath, [ join(appDir, 'server/main.ts') ], {
    cwd:      appDir,
    detached: true,
    stdio:    [ 'ignore', log, log ],
  });
  child.unref();
  let until = Date.now() + START_MS;
  // it said why in its log. One that found another server on its way ended too, and that one answers in a moment
  child.once('exit', () => (until = Math.min(until, Date.now() + OTHER_MS)));

  // two commands can start one at once: the port lets one server in, and both commands find that one
  while (Date.now() < until) {
    const health = await askHealth();
    if (health) {
      if (health.pid === child.pid)
        console.error(
          `vellum: started the server at ${ origin }, log ${ logFile }`,
        );

      return health;
    }
    await new Promise((resolve) => {
      setTimeout(resolve, 100);
    });
  }
  throw new Error(
    `the server did not start: ${ readFileSync(logFile, 'utf8').trim() || logFile }`,
  );
};

const START_MS = 10_000;
const OTHER_MS = 2000;

const askHealth = async () => {
  const response = await fetch(`${ origin }/api/health`, {
    signal: AbortSignal.timeout(2000),
  }).catch(() => undefined);
  if (!response) return undefined;
  const health: unknown = await response.json().catch(() => undefined);
  if (
    typeof health === 'object' &&
    health !== null &&
    'app' in health &&
    health.app === 'vellum'
  )
    return health as Health;
  throw new Error(`${ origin } is another program, not vellum`);
};

let warned = '';
const warnOld = (health: Health) => {
  if (health.code === serverCode() || health.code === warned) return;
  warned = health.code;
  console.error(
    `vellum: the server at ${ origin } (pid ${ health.pid }, since ${ health.started }) runs older code than this checkout; it needs a restart`,
  );
};

/**
 * The page dima opens is the one this checkout holds; a server that runs hands
 * out a new one at once. One that does not build keeps the page before it: the
 * designer's command does not wait for a half-done edit of the kit.
 */
const buildPage = () => {
  const code = pageCode();
  if (builtFor === code) return;
  builtFor = code;
  const stamp = join(appDir, 'dist/.code');
  if (existsSync(stamp) && readFileSync(stamp, 'utf8') === code) return;
  const built = spawnSync(process.execPath, [ 'scripts/page-build.ts' ], {
    cwd:      appDir,
    encoding: 'utf8',
  });
  if (built.status === 0) return;
  const message = `the page does not build: ${ built.stderr.trim() }`;
  if (!existsSync(join(appDir, 'dist/index.html'))) throw new Error(message);
  console.error(`vellum: dima sees an older page, ${ message }`);
};

/** a worktree's command says first what it works on, so a copy is never taken for a real round */
export const sayPlace = async () => {
  if (!isWorktree()) return;
  const designs = process.env.VELLUM_URL
    ? (await askHealth().catch(() => undefined))?.designs
    : designsRootOf();
  console.error(
    `vellum: a worktree — server ${ origin }, designs in ${ designs ?? 'no folder it knows of' }`,
  );
};
