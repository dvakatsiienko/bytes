// the voice admin's handler: the built page, the daemon's control socket as an api, and the week summed from the
// daemon's read records. it keeps the last week it summed and nothing else: the daemon owns the settings. server.ts
// hands it this mac's paths and listens
import { execFile } from 'node:child_process';
import { existsSync, readFileSync, realpathSync } from 'node:fs';
import { readFile, stat } from 'node:fs/promises';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { createConnection } from 'node:net';
import { extname, join, normalize, resolve } from 'node:path';

import settings from './contract/config.schema.json' with { type: 'json' };
import type wire from './contract/wire.schema.json';
import { isWorktree } from './ports.ts';
import { lastPartOf, type Week, weekOf } from './stats.ts';

const TYPES: Record<string, string> = {
  '.css':   'text/css',
  '.html':  'text/html; charset=utf-8',
  '.js':    'text/javascript',
  '.png':   'image/png',
  '.svg':   'image/svg+xml',
  '.woff2': 'font/woff2',
};

// the languages a chain may name, each a page of its own
const PAGES = new Set<string>(settings.properties.chain.propertyNames.enum);

const NO_ANSWER = { error: 'x-speak closed the line before it answered' };

// a status and the voices are their own answer; any other op says ok or why not
function answerOf(line: string, op: Op): Record<string, unknown> {
  try {
    const reply = JSON.parse(line);
    const says =
      op === 'status' || op === 'voices'
        ? Object.keys(reply).length > 0
        : reply.ok;

    return says || reply.error ? reply : NO_ANSWER;
  } catch {
    return NO_ANSWER;
  }
}

function askDaemon(socketPath: string, request: { op: Op }) {
  return new Promise<Record<string, unknown>>((answer) => {
    const socket = createConnection(socketPath);
    let reply = '';
    socket.setEncoding('utf8');
    socket.setTimeout(3000, () =>
      socket.destroy(new Error('the daemon did not answer in 3 s')),
    );
    socket.on('connect', () => socket.write(`${ JSON.stringify(request) }\n`));
    socket.on('data', (chunk) => {
      reply += chunk;
    });
    socket.on('end', () => answer(answerOf(reply, request.op)));
    socket.on('error', (error) =>
      answer({ error: `x-speak is not reachable — ${ error.message }` }),
    );
  });
}

async function body(request: IncomingMessage) {
  let text = '';
  request.setEncoding('utf8');

  for await (const chunk of request) text += chunk;

  // json has no infinity: a number past a double's range would travel on as null, and null takes a key out
  return JSON.parse(text || '{}', (_, value) => {
    if (
      value === Number.POSITIVE_INFINITY ||
      value === Number.NEGATIVE_INFINITY
    )
      throw new Error('a number is out of range');

    return value;
  });
}

function send(
  response: ServerResponse,
  status: number,
  payload: unknown,
  type = 'application/json',
) {
  response.writeHead(status, { 'content-type': type });
  response.end(type === 'application/json' ? JSON.stringify(payload) : payload);
}

// the page folder only: a path that normalises outside it is a 404, never a read
function sendStatic(response: ServerResponse, dist: string, url: string) {
  const path = decodeURIComponent(url.split('?')[ 0 ] ?? '');
  // `/` and a language's own path (`/uk`) are the one page, which draws that language
  const isPage = path === '/' || PAGES.has(path.slice(1));
  const file = normalize(join(dist, isPage ? 'index.html' : path));
  if (!(file.startsWith(`${ dist }/`) && existsSync(file)))
    return send(response, 404, { error: 'not found' });
  send(
    response,
    200,
    readFileSync(file),
    TYPES[ extname(file) ] ?? 'application/octet-stream',
  );
}

// a bundle id is letters, digits, dots and dashes: nothing else reaches the spotlight query
const BUNDLE_ID = /^[\w.-]+$/u;

// the name macOS gives an app, from the .app spotlight finds for its bundle id; never asks the app itself, which
// could launch it
const appNameOf = (bundleId: string) =>
  new Promise<string>((done) => {
    if (!BUNDLE_ID.test(bundleId)) {
      done(lastPartOf(bundleId));

      return;
    }
    execFile(
      'mdfind',
      [ `kMDItemCFBundleIdentifier == "${ bundleId }"` ],
      // a stalled index names it by its id, never holds the week
      { timeout: 2000 },
      (_, out) => {
        const app = String(out ?? '')
          .split('\n')
          .find((path) => path.endsWith('.app'));
        done(app?.split('/').at(-1)?.slice(0, -4) || lastPartOf(bundleId));
      },
    );
  });

// the records file, or none yet: a mac before its first read shows a flat week
const recordsOf = (path: string) =>
  readFile(path, 'utf8').catch((error: NodeJS.ErrnoException) => {
    if (error.code === 'ENOENT') return '';
    throw error;
  });

// another page can point its own name at this mac, and the browser then calls it same-origin: the name gives it away
const OWN_HOST = /^(?:127\.0\.0\.1|localhost|\[::1\])(?::\d+)?$/u;

export const createAdmin = ({
  canSave,
  dist,
  nameOf = appNameOf,
  records,
  socket,
  start,
}: Admin) => {
  const daemon = (op: Op, request: object = {}) =>
    askDaemon(socket, { ...request, op });
  const ask = (op: Op) => async (request: IncomingMessage) =>
    daemon(op, await body(request));
  const own = (op: Op) => async (request: IncomingMessage) =>
    canSave ? ask(op)(request) : { error: WORKTREE };
  // asked once an id while the server runs
  const names = new Map<string, Promise<string>>();
  const named = (bundleId: string) => {
    const name = names.get(bundleId) ?? nameOf(bundleId);
    names.set(bundleId, name);

    return name;
  };
  // the page asks every few seconds: the week is summed again only when the records or the local day changed
  let summed: { key: string; week: Week } | undefined;
  const stats = async () => {
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    const now = Date.now();
    const file = await stat(records).catch(() => undefined);
    const day = new Date(now).toLocaleDateString('en', { timeZone: zone });
    const key = `${ file?.size }:${ file?.mtimeMs }:${ zone }:${ day }`;
    if (summed?.key === key) return summed.week;
    const week = await weekOf(await recordsOf(records), {
      nameOf: named,
      now,
      zone,
    });
    if (week.skipped)
      console.log(`stats: skipped ${ week.skipped } lines that do not parse`);
    summed = { key, week };

    return week;
  };

  const routes: Record<string, (request: IncomingMessage) => Promise<unknown>> =
    {
      'GET /api/config':     async () => daemon('config'),
      'GET /api/stats':      stats,
      'GET /api/status':     async () => daemon('status'),
      'GET /api/voices':     async () => daemon('voices'),
      'POST /api/pause':     ask('pause'),
      'POST /api/preview':   ask('preview'),
      'POST /api/restart':   own('restart'),
      // the daemon is down, so no op reaches it: launchd starts it. only the main checkout's server can
      'POST /api/start':     async () => (start ? start() : { error: NO_START }),
      'POST /api/stop':      ask('stop'),
      'POST /api/wave':      ask('wave'),
      'PUT /api/config':     own('save'),
      'PUT /api/favourites': own('heart'),
      // a worktree page never writes a key through the live daemon
      'PUT /api/key':        own('set-key'),
    };

  return async (request: IncomingMessage, response: ServerResponse) => {
    if (!OWN_HOST.test(request.headers.host ?? ''))
      return send(response, 403, { error: 'this server answers on localhost' });
    // a page's own write names this server as its origin; a curl or the daemon's own callers name none
    const { host, origin } = request.headers;
    if (request.method !== 'GET' && origin && origin !== `http://${ host }`)
      return send(response, 403, { error: 'this server takes its own page' });
    // a write must say it is json: a browser sends that header cross-origin only after a preflight, which this
    // server never answers, so no other page can drive the daemon or save the config
    if (
      request.method !== 'GET' &&
      !request.headers[ 'content-type' ]?.startsWith('application/json')
    )
      return send(response, 415, { error: 'send application/json' });
    try {
      const route = routes[ `${ request.method } ${ request.url }` ];
      if (route) return send(response, 200, await route(request));
      if (request.method === 'GET' && !request.url?.startsWith('/api/'))
        return sendStatic(response, dist, request.url ?? '/');
      send(response, 404, { error: 'not found' });
    } catch (error) {
      // a parse error can quote the body, and a key's body is never sent back
      send(response, 400, {
        error: request.url === '/api/key' ? BAD_KEY : (error as Error).message,
      });
    }
  };
};

const BAD_KEY = 'a key is sent as json: an engine and its key';

const NO_START =
  'a worktree never starts the live daemon — start x-speak from the main admin, or `bun run --filter speak daemon:relaunch`';

const WORKTREE =
  'a worktree neither saves the live settings nor restarts the live daemon — start its server with a socket of its own';

// a link to the live socket is the live socket
const canonical = (path: string) =>
  existsSync(path) ? realpathSync.native(path) : resolve(path);

// where this server's page and its daemon are. a worktree's server reaches the live daemon to play, never to save
export const adminPaths = ({
  app,
  home,
  own,
  ownRecords,
}: AdminPlace): AdminPaths => {
  const live = join(home, '.local/share/x-speak/control.sock');
  const socket = own ?? live;

  return {
    canSave:  !isWorktree(app) || canonical(socket) !== canonical(live),
    canStart: !isWorktree(app),
    dist:     join(app, 'dist'),
    // a fake daemon's week sits beside its socket: a server on one never reads the live records
    records:
      ownRecords ??
      (own
        ? `${ own }.reads.jsonl`
        : join(home, '.local/share/x-speak/reads.jsonl')),
    socket,
  };
};

interface Admin extends Omit<AdminPaths, 'canStart'> {
  // the name macOS gives an app by its bundle id; spotlight's by default
  nameOf?: (bundleId: string) => Promise<string>;
  // starts the live daemon through launchd; none on a server that may not
  start?:  (() => Promise<object>) | undefined;
}

// an op the daemon's socket takes
type Op = keyof typeof wire.$defs.request;

interface AdminPlace {
  app:         string;
  home:        string;
  // a socket of this server's own, a fake daemon's
  own?:        string | undefined;
  // a records file of its own, the fake daemon's week
  ownRecords?: string | undefined;
}

export interface AdminPaths {
  canSave:  boolean;
  // the live daemon's launchd job is this checkout's to start: never a worktree's
  canStart: boolean;
  dist:     string;
  // the daemon's read records, one json line a read
  records:  string;
  socket:   string;
}
