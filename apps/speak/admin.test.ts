import {
  appendFileSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  symlinkSync,
  utimesSync,
  writeFileSync,
} from 'node:fs';
import { createServer, request, type Server } from 'node:http';
import type { AddressInfo, Server as SocketServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { adminPaths, createAdmin } from './admin.ts';
import wire from './contract/wire.schema.json';
import { boardOf, fakeDaemon as fakeSocket } from './fake-daemon.ts';
import { adminUrl } from './ports.ts';
import type { Week } from './stats.ts';

const SETTINGS = {
  chain:        { en: [ 'kokoro' ] },
  engines:      { kokoro: { speed: 2 } },
  firstAudioMs: 900,
};
const JSON_TYPE = { 'content-type': 'application/json' };

let home: string;
let admin: Server;
let fakeDaemon: SocketServer;
let asked: unknown[];
let replies: Record<string, unknown>;
// the daemon's line as bytes, when it is not a whole reply
let rawReply: string | undefined;
// one board's whole daemon, in place of the replies above
let board: ReturnType<typeof boardOf> | undefined;
// the bundle ids the server asked macOS to name
let named: string[];

beforeEach(async () => {
  home = mkdtempSync(join(tmpdir(), 'x-speak-admin-'));
  const dist = join(home, 'dist');
  const socket = join(home, 'control.sock');
  mkdirSync(join(dist, 'assets'), { recursive: true });
  mkdirSync(join(home, 'dist-secret'));
  writeFileSync(join(dist, 'index.html'), '<p>the page</p>');
  writeFileSync(join(dist, 'icon.png'), 'png');
  writeFileSync(join(home, 'dist-secret/index.html'), 'secret');
  writeFileSync(join(home, 'package.json'), 'secret');
  asked = [];
  replies = {};
  rawReply = undefined;
  board = undefined;
  fakeDaemon = fakeSocket((line) => {
    asked.push(line);
    if (board) return board(line);
    const isKnown = line.op in wire.$defs.request;
    const reply = isKnown
      ? (replies[ line.op ] ?? { ok: true })
      : { error: `unknown op ${ line.op }` };

    return rawReply ?? reply;
  });
  await new Promise<void>((resolve) => {
    fakeDaemon.listen(socket, resolve);
  });
  named = [];
  admin = createServer(
    createAdmin({
      canSave: true,
      dist,
      nameOf:  (id) => {
        named.push(id);

        return Promise.resolve(`named ${ id }`);
      },
      records: join(home, 'reads.jsonl'),
      socket,
    }),
  );
  await new Promise<void>((resolve) => {
    admin.listen(0, '127.0.0.1', resolve);
  });
});

afterEach(async () => {
  await new Promise((resolve) => {
    admin.close(resolve);
  });
  await new Promise((resolve) => {
    fakeDaemon.close(resolve);
  });
  rmSync(home, { recursive: true });
});

describe('the write guard', () => {
  it.each([
    [ 'POST', '/api/stop', {}],
    [ 'POST', '/api/stop', { 'content-type': 'text/plain' }],
    [
      'POST',
      '/api/preview',
      { 'content-type': 'application/x-www-form-urlencoded' },
    ],
    [ 'PUT', '/api/config', { 'content-type': 'text/plain' }],
    [ 'PUT', '/api/favourites', {}],
    [ 'DELETE', '/api/config', {}],
  ])(
    '%s %s with %j answers 415 and reaches nothing',
    async (method, path, headers) => {
      const answer = await ask(
        method,
        path,
        headers,
        '{"engine":"kokoro","favourites":["x"]}',
      );

      expect(answer).toEqual({
        body:   { error: 'send application/json' },
        status: 415,
        type:   'application/json',
      });
      expect(asked).toEqual([]);
    },
  );

  it.each([
    'application/json',
    'application/json; charset=utf-8',
    'application/jsonp',
  ])('a write as %s passes', async (type) => {
    const headers = { 'content-type': type };

    expect((await ask('POST', '/api/stop', headers)).status).toBe(200);
    expect(
      (await ask('PUT', '/api/config', headers, JSON.stringify(SETTINGS)))
        .status,
    ).toBe(200);
  });

  it('a GET needs no type', async () => {
    expect((await ask('GET', '/api/status')).status).toBe(200);
  });
});

describe('the origin', () => {
  it('its own page writes', async () => {
    const headers = {
      ...JSON_TYPE,
      host:   'localhost:7387',
      origin: 'http://localhost:7387',
    };
    expect((await ask('POST', '/api/stop', headers)).status).toBe(200);
    expect(asked).toEqual([{ op: 'stop' }]);
  });

  it.each([
    'https://evil.example',
    'http://localhost:3000',
    'http://localhost',
    'http://127.0.0.1:7387',
    'https://localhost:7387',
    'http://localhost:7387.evil.example',
    'null',
  ])('a write from «%s» reaches nothing', async (origin) => {
    const answer = await ask('POST', '/api/restart', {
      ...JSON_TYPE,
      host: 'localhost:7387',
      origin,
    });
    expect(answer.status).toBe(403);
    expect(asked).toEqual([]);
  });

  it('a foreign page reads nothing it could not before', async () => {
    const headers = { host: 'localhost:7387', origin: 'https://evil.example' };
    expect((await ask('GET', '/api/status', headers)).status).toBe(200);
  });
});

describe('the host', () => {
  it.each([ '127.0.0.1', '127.0.0.1:7386', 'localhost:7387', '[::1]:7386' ])(
    '%s is this server',
    async (host) => {
      expect((await ask('GET', '/api/status', { host })).status).toBe(200);
    },
  );

  // another page's own name, pointed at this mac: the browser calls it same-origin, so no header stops it
  it.each([
    'evil.example',
    'evil.example:7386',
    'localhost.evil.example',
    '127.0.0.1.evil.example:7386',
  ])('«%s» reaches nothing', async (host) => {
    const answer = await ask('POST', '/api/stop', { ...JSON_TYPE, host });

    expect(answer.status).toBe(403);
    expect(asked).toEqual([]);
  });
});

describe('the page folder', () => {
  it('serves the page and a file by its type', async () => {
    expect(await ask('GET', '/')).toEqual({
      body:   '<p>the page</p>',
      status: 200,
      type:   'text/html; charset=utf-8',
    });
    expect((await ask('GET', '/?v=2')).body).toBe('<p>the page</p>');
    expect((await ask('GET', '/uk')).body).toBe('<p>the page</p>');
    expect((await ask('GET', '/de')).status).toBe(404);
    expect(await ask('GET', '/icon.png?v=2')).toEqual({
      body:   'png',
      status: 200,
      type:   'image/png',
    });
  });

  it.each([
    '/../package.json',
    '/%2e%2e/package.json',
    '/..%2fpackage.json',
    '/assets/../../package.json',
    '/../dist-secret/index.html',
    '/missing.js',
    '/..',
  ])('%s is not found', async (path) => {
    expect(await ask('GET', path)).toEqual({
      body:   { error: 'not found' },
      status: 404,
      type:   'application/json',
    });
  });

  it('a folder and a broken encoding are refused, not read', async () => {
    expect((await ask('GET', '/assets')).status).toBe(400);
    expect((await ask('GET', '/%')).status).toBe(400);
  });
});

describe('the routes over a daemon', () => {
  it.each([
    [ 'POST', '/api/pause', '', { op: 'pause' }],
    [ 'POST', '/api/stop', '', { op: 'stop' }],
    [ 'POST', '/api/wave', '{"on":true,"op":"stop"}', { on: true, op: 'wave' }],
    [
      'POST',
      '/api/preview',
      '{"engine":"kokoro","op":"stop","text":"hi"}',
      { engine: 'kokoro', op: 'preview', text: 'hi' },
    ],
  ])('%s %s asks the daemon', async (method, path, sent, want) => {
    const answer = await ask(method, path, JSON_TYPE, sent);

    expect(answer.body).toEqual({ ok: true });
    expect(asked).toEqual([ want ]);
  });

  it('status is the daemon’s own', async () => {
    replies.status = { speaking: true };

    expect((await ask('GET', '/api/status')).body).toEqual({ speaking: true });
  });

  it('voices are the daemon’s own', async () => {
    replies.voices = { engines: [{ id: 'speechify' }] };

    expect((await ask('GET', '/api/voices')).body).toEqual({
      engines: [{ id: 'speechify' }],
    });
  });

  it('config is the daemon’s, with its version', async () => {
    replies.config = { config: { firstAudioMs: 900 }, ok: true, version: 'v' };

    expect((await ask('GET', '/api/config')).body).toEqual(replies.config);
  });

  it('a save asks the daemon for the changed keys over their version', async () => {
    const answer = await ask(
      'PUT',
      '/api/config',
      JSON_TYPE,
      '{"patch":{"firstAudioMs":700},"version":"v"}',
    );

    expect(answer.body).toEqual({ ok: true });
    expect(asked).toEqual([
      { op: 'save', patch: { firstAudioMs: 700 }, version: 'v' },
    ]);
  });

  it('a heart asks for one voice', async () => {
    await ask(
      'PUT',
      '/api/favourites',
      JSON_TYPE,
      '{"engine":"kokoro","on":true,"voice":"af_sky"}',
    );

    expect(asked).toEqual([
      { engine: 'kokoro', on: true, op: 'heart', voice: 'af_sky' },
    ]);
  });

  it('a key goes to the daemon as set-key', async () => {
    await ask('PUT', '/api/key', JSON_TYPE, '{"engine":"fish","key":"k-123"}');

    expect(asked).toEqual([{ engine: 'fish', key: 'k-123', op: 'set-key' }]);
  });

  it.each([
    [ 'not json', 'sk-secret-123' ],
    [ 'broken json', '{"engine":"fish","key":"sk-secret-123"' ],
  ])('a key body that is %s is a 400 holding none of it', async (_, sent) => {
    const answer = await ask('PUT', '/api/key', JSON_TYPE, sent);

    expect(answer.status).toBe(400);
    expect(JSON.stringify(answer.body)).not.toContain('secret');
    expect(asked).toEqual([]);
  });

  it('a save cannot name another op', async () => {
    await ask('PUT', '/api/config', JSON_TYPE, '{"op":"block-main"}');

    expect(asked).toEqual([{ op: 'save' }]);
  });

  it.each([
    [ 'H1: a save the daemon refuses', '{"firstAudioMs":0}' ],
    [ 'H1: an empty-body save', '' ],
    [ 'H4: a save over settings that moved on', JSON.stringify(SETTINGS) ],
  ])('%s says why', async (_, sent) => {
    replies.save = { error: 'refused' };

    const answer = await ask('PUT', '/api/config', JSON_TYPE, sent);

    expect(answer.body).toEqual({ error: 'refused' });
  });

  it('a save the daemon refuses leaves its settings as they were', async () => {
    board = boardOf('a rejected save');
    const before = await ask('GET', '/api/config');

    const answer = await ask(
      'PUT',
      '/api/config',
      JSON_TYPE,
      '{"patch":{"engines":{"fish":{"speed":5.2}}},"version":"1"}',
    );

    expect(answer.body).toEqual({
      error: 'config.json: speed 5.2 is out of range (0.5–3)',
    });
    expect((await ask('GET', '/api/config')).body).toEqual(before.body);
  });

  it.each([
    [ 'M19: cut short', '{"speaking":tr' ],
    [ 'M19: empty', '' ],
    [ 'M19: an empty object', '{}\n' ],
    [ 'M19: not an object', '7\n' ],
  ])('a reply %s is an error the server survives', async (_, line) => {
    rawReply = line;
    const error = { error: 'x-speak closed the line before it answered' };

    expect((await ask('GET', '/api/status')).body).toEqual(error);
    expect((await ask('PUT', '/api/config', JSON_TYPE, '{}')).body).toEqual(
      error,
    );
  });

  it('a letter split over two chunks arrives whole', async () => {
    const line = Buffer.from('{"error":"її"}\n');
    fakeDaemon.removeAllListeners('connection');
    fakeDaemon.on('connection', (connection) => {
      connection.once('data', () => {
        connection.write(line.subarray(0, 11));
        setTimeout(() => connection.end(line.subarray(11)), 20);
      });
    });

    expect((await ask('POST', '/api/stop', JSON_TYPE)).body).toEqual({
      error: 'її',
    });
  });

  it('M19: an answer that says neither ok nor error is no success', async () => {
    replies.save = { speaking: false };

    expect((await ask('PUT', '/api/config', JSON_TYPE, '{}')).body).toEqual({
      error: 'x-speak closed the line before it answered',
    });
  });

  it.each([ '1e400', '-1e400' ])(
    'a number past a double’s range (%s) reaches nothing',
    async (number) => {
      const answer = await ask(
        'PUT',
        '/api/config',
        JSON_TYPE,
        `{"patch":{"meterGlideMs":${ number }},"version":"v"}`,
      );

      expect(answer.status).toBe(400);
      expect(asked).toEqual([]);
    },
  );

  it('a body that is not json is a 400', async () => {
    expect((await ask('POST', '/api/preview', JSON_TYPE, 'hi')).status).toBe(
      400,
    );
  });

  it.each([ '/api/nothing', '/api/config?x=1' ])(
    'GET %s is not found',
    async (path) => {
      expect((await ask('GET', path)).status).toBe(404);
    },
  );
});

describe('the week', () => {
  // the line the daemon writes for a text holding a path, a uuid, a markdown file link, a commit hash and a pid
  const cutRead = {
    app:          'com.example.notes',
    charsCut:     { fileLinks: 20, gitHashes: 16, longIds: 36, paths: 34, pids: 5 },
    engines:      [ 'kokoro' ],
    outcome:      'stopped',
    schema:       1,
    secondsHeard: 4,
    time:         new Date().toISOString(),
    timesCut:     { fileLinks: 1, gitHashes: 2, longIds: 1, paths: 1, pids: 1 },
    wordsHeard:   9,
  };

  it('shows a read’s cut by kind on its day, from the records file', async () => {
    writeFileSync(join(home, 'reads.jsonl'), `${ JSON.stringify(cutRead) }\n`);
    const { status, ...reply } = await ask('GET', '/api/stats');
    const body = reply.body as Week;
    const today = body.days.find((day) => day.isToday);

    expect(status).toBe(200);
    expect(body.cut).toEqual({
      fileLinks: { chars: 20, times: 1 },
      gitHashes: { chars: 16, times: 2 },
      longIds:   { chars: 36, times: 1 },
      paths:     { chars: 34, times: 1 },
      pids:      { chars: 5, times: 1 },
    });
    expect(today?.reads).toBe(1);
    expect(body.apps).toEqual([{ name: 'named com.example.notes', reads: 1 }]);
  });

  it('a read recorded between two asks shows in the second', async () => {
    writeFileSync(join(home, 'reads.jsonl'), `${ JSON.stringify(cutRead) }\n`);
    await ask('GET', '/api/stats');
    appendFileSync(join(home, 'reads.jsonl'), `${ JSON.stringify(cutRead) }\n`);
    const today = ((await ask('GET', '/api/stats')).body as Week).days.find(
      (day) => day.isToday,
    );

    expect(today?.reads).toBe(2);
  });

  it('a records file of the same size and time is not summed again', async () => {
    const path = join(home, 'reads.jsonl');
    // whole seconds: a time set back by hand keeps no finer part
    const time = Math.floor(Date.now() / 1000);
    writeFileSync(path, `${ JSON.stringify(cutRead) }\n`);
    utimesSync(path, time, time);
    const first = (await ask('GET', '/api/stats')).body;
    // the same length, a read from a month ago: only a fresh sum would drop it from the week
    writeFileSync(
      path,
      `${ JSON.stringify({ ...cutRead, time: new Date(Date.now() - 40 * 86_400_000).toISOString() }) }\n`,
    );
    utimesSync(path, time, time);

    expect((await ask('GET', '/api/stats')).body).toEqual(first);
  });

  it('asks macOS for an app’s name once while it runs', async () => {
    writeFileSync(join(home, 'reads.jsonl'), `${ JSON.stringify(cutRead) }\n`);
    await ask('GET', '/api/stats');
    // a second read: with the file as it was, the second ask gets the kept week and asks no name at all
    appendFileSync(join(home, 'reads.jsonl'), `${ JSON.stringify(cutRead) }\n`);
    await ask('GET', '/api/stats');

    expect(named).toEqual([ 'com.example.notes' ]);
  });

  it('with no records file answers seven empty days and zeros', async () => {
    const { status, ...reply } = await ask('GET', '/api/stats');
    const body = reply.body as Week;

    expect(status).toBe(200);
    expect(body.days).toHaveLength(7);
    expect(body.days.every((day) => day.minutes === 0 && day.reads === 0)).toBe(
      true,
    );
    expect(body).toMatchObject({
      apps:    [],
      minutes: 0,
      reads:   0,
    });
  });

  it('asks the daemon nothing', async () => {
    await ask('GET', '/api/stats');

    expect(asked).toEqual([]);
  });
});

describe('a worktree’s server', () => {
  it('plays but never saves', async () => {
    await new Promise((resolve) => {
      admin.close(resolve);
    });
    admin = createServer(
      createAdmin({
        canSave: false,
        dist:    join(home, 'dist'),
        records: join(home, 'reads.jsonl'),
        socket:  join(home, 'control.sock'),
      }),
    );
    await new Promise<void>((resolve) => {
      admin.listen(0, '127.0.0.1', resolve);
    });

    const refused = {
      error:
        'a worktree neither saves the live settings nor restarts the live daemon — start its server with a socket of its own',
    };
    expect((await ask('PUT', '/api/config', JSON_TYPE, '{}')).body).toEqual(
      refused,
    );
    expect((await ask('PUT', '/api/favourites', JSON_TYPE, '{}')).body).toEqual(
      refused,
    );
    expect(
      (await ask('PUT', '/api/key', JSON_TYPE, '{"engine":"fish","key":"k"}'))
        .body,
    ).toEqual(refused);
    expect((await ask('POST', '/api/restart', JSON_TYPE)).body).toEqual(
      refused,
    );
    expect(asked).toEqual([]);
    expect((await ask('POST', '/api/stop', JSON_TYPE)).body).toEqual({
      ok: true,
    });
  });

  it('never starts the live daemon', async () => {
    const answer = await ask('POST', '/api/start', JSON_TYPE);

    expect(answer.body).toEqual({
      error:
        'a worktree never starts the live daemon — start x-speak from the main admin, or `bun run --filter speak daemon:relaunch`',
    });
  });

  it('given a link to the live socket never saves', () => {
    const app = join(home, 'repo/apps/speak');
    const state = join(home, '.local/share/x-speak');
    const own = join(home, 'own.sock');
    mkdirSync(app, { recursive: true });
    mkdirSync(state, { recursive: true });
    writeFileSync(join(home, 'repo/.git'), 'gitdir: x');
    writeFileSync(join(state, 'control.sock'), '');
    symlinkSync(join(state, 'control.sock'), own);

    expect(adminPaths({ app, home, own }).canSave).toBe(false);
  });

  it.each([
    [ 'the main checkout', 'folder', undefined, true, true ],
    [ 'a worktree', 'file', undefined, false, false ],
    [
      'a worktree with a socket of its own',
      'file',
      '/tmp/own.sock',
      true,
      false,
    ],
    [
      'a worktree given the live socket',
      'file',
      '/h/.local/share/x-speak/control.sock',
      false,
      false,
    ],
    [
      'a worktree given the live socket in other words',
      'file',
      '/h/.local/share/../share/x-speak/control.sock',
      false,
      false,
    ],
    [ 'no repo at all', 'none', undefined, true, true ],
  ])(
    '%s: %s, socket %s → saves %s, starts %s',
    (_, git, own, canSave, canStart) => {
      const app = join(home, 'repo/apps/speak');
      mkdirSync(app, { recursive: true });
      if (git === 'folder') mkdirSync(join(home, 'repo/.git'));
      if (git === 'file') writeFileSync(join(home, 'repo/.git'), 'gitdir: x');

      expect(adminPaths({ app, home: '/h', own })).toEqual({
        canSave,
        canStart,
        dist:    join(app, 'dist'),
        records: own
          ? `${ own }.reads.jsonl`
          : '/h/.local/share/x-speak/reads.jsonl',
        socket: own ?? '/h/.local/share/x-speak/control.sock',
      });
    },
  );
});

describe('the main admin', () => {
  it('starts the daemon through launchd, and says why when it could not', async () => {
    const starts = [{ ok: true }, { error: 'launchd did not start it' }];
    await new Promise((resolve) => {
      admin.close(resolve);
    });
    admin = createServer(
      createAdmin({
        canSave: true,
        dist:    join(home, 'dist'),
        records: join(home, 'reads.jsonl'),
        socket:  join(home, 'control.sock'),
        start:   async () => starts.shift() ?? {},
      }),
    );
    await new Promise<void>((resolve) => {
      admin.listen(0, '127.0.0.1', resolve);
    });

    const first = await ask('POST', '/api/start', JSON_TYPE);
    const second = await ask('POST', '/api/start', JSON_TYPE);

    expect([ first.body, second.body ]).toEqual([
      { ok: true },
      { error: 'launchd did not start it' },
    ]);
  });
});

describe('the dev page’s admin', () => {
  it.each([
    [ 'the main checkout', 'folder', 7386 ],
    [ 'a seeded worktree', 'file', 7396 ],
  ])('%s has its own', (_, git, port) => {
    const app = join(home, 'repo/apps/speak');
    mkdirSync(app, { recursive: true });
    if (git === 'folder') mkdirSync(join(home, 'repo/.git'));
    else writeFileSync(join(home, 'repo/.git'), 'gitdir: x');

    expect(adminUrl(app, port)).toBe(`http://127.0.0.1:${ port }`);
  });

  it('an unseeded worktree never takes the live one', () => {
    const app = join(home, 'repo/apps/speak');
    mkdirSync(app, { recursive: true });
    writeFileSync(join(home, 'repo/.git'), 'gitdir: x');

    expect(() => adminUrl(app, 7386)).toThrow('bun run worktree:seed');
  });
});

describe('the routes with no daemon', () => {
  beforeEach(async () => {
    await new Promise((resolve) => {
      fakeDaemon.close(resolve);
    });
  });
  afterEach(async () => {
    await new Promise<void>((resolve) => {
      fakeDaemon.listen(join(home, 'control.sock'), resolve);
    });
  });

  it('status says it is not reachable', async () => {
    const { body, status } = await ask('GET', '/api/status');

    expect(status).toBe(200);
    expect((body as { error: string }).error).toContain(
      'x-speak is not reachable — ',
    );
  });

  it('M3: a save says it is not reachable', async () => {
    const { body } = await ask('PUT', '/api/config', JSON_TYPE, '{}');

    expect((body as { error: string }).error).toContain('not reachable');
  });

  it('voices say it is not reachable', async () => {
    const { body } = await ask('GET', '/api/voices');

    expect((body as { error: string }).error).toContain('not reachable');
  });
});

// node's own client sends a path as it is; fetch would resolve the dots first
function ask(
  method: string,
  path: string,
  headers: Record<string, string> = {},
  sent = '',
) {
  return new Promise<Answer>((resolve, reject) => {
    const call = request(
      { headers, method, path, port: (admin.address() as AddressInfo).port },
      (response) => {
        let text = '';
        response.on('data', (chunk) => {
          text += chunk;
        });
        response.on('end', () => {
          const type = response.headers[ 'content-type' ];
          resolve({
            body:   type === 'application/json' ? JSON.parse(text) : text,
            status: response.statusCode,
            type,
          });
        });
      },
    );
    call.on('error', reject);
    call.end(sent);
  });
}

interface Answer {
  body:   unknown;
  status: number | undefined;
  type:   string | undefined;
}
