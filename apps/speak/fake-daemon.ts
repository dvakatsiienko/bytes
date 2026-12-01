// a fake x-speak on a socket of its own, so a worktree's admin page shows one board's state and never touches the live
// daemon. its base is the live daemon's own status, voices and config, copied 1 Dec; each fixture changes only what
// its board shows.
// usage: node fake-daemon.ts <fixture> <socket>, then `bun run admin <socket>` beside it. the daemon down is no
// fixture: start the admin on a socket path nothing listens on
import { existsSync, unlinkSync, writeFileSync } from 'node:fs';
import { type Server, createServer } from 'node:net';

import base from './fake-daemon.json' with { type: 'json' };

// one json line in, one json line out, as the daemon's control socket does; a string answer goes out as raw bytes
export const fakeDaemon = (
  answer: (line: Request) => object | string,
): Server =>
  createServer((connection) => {
    connection.once('data', (sent) => {
      const reply = answer(JSON.parse(sent.toString()));
      connection.end(
        typeof reply === 'string' ? reply : `${JSON.stringify(reply)}\n`,
      );
    });
  });

const FIXTURES = {
  'a benched lead': {
    health: {
      kokoro: {
        note: 'kokoro answered slower than its wait',
        state: 'benched',
        until: inMinutes(14),
      },
    },
  },
  'a chain of one': { chain: { en: ['kokoro'] } },
  'a rejected save': { refusesSave: 'gain 5.2 is out of its range 0–4' },
  'all live': {},
  'no key': { health: { speechify: { state: 'no key' } } },
  'the speechify card': { chain: { en: ['speechify', 'kokoro', 'system'] } },
} satisfies Record<string, Fixture>;

const answerOf = (fixture: Fixture) => {
  let config: Record<string, unknown> = {
    ...base.config,
    chain: { ...base.config.chain, ...fixture.chain },
  };
  let version = 1;
  return (request: Request): object => {
    switch (request.op) {
      case 'status':
        return {
          ...base.status,
          engines: { ...base.status.engines, ...fixture.health },
        };
      case 'voices':
        return base.voices;
      case 'config':
        return { config, ok: true, version: `${version}`, was: `${version}` };
      case 'save': {
        if (fixture.refusesSave) return { error: fixture.refusesSave };
        if (request.version !== `${version}`)
          return { error: 'the settings changed since they were read' };
        config = merged(config, request.patch ?? {});
        version += 1;
        return {
          config,
          ok: true,
          version: `${version}`,
          was: `${version - 1}`,
        };
      }
      // a ♥ saves at once, as the daemon's does: the voice joins or leaves the engine's favourites
      case 'heart': {
        const engines = (config.engines ?? {}) as Record<
          string,
          EngineFavourites
        >;
        const { engine = '', on, voice = '' } = request;
        if (!(engine && voice))
          return {
            error: 'a heart needs an engine it knows, a voice, and on or off',
          };
        const had = engines[engine]?.favourites ?? [];
        const kept = had.filter((id) => id !== voice);
        // a heart that changes nothing keeps the version, as the daemon's does
        if (had.includes(voice) === Boolean(on))
          return { config, ok: true, version: `${version}`, was: `${version}` };
        config = {
          ...config,
          engines: {
            ...engines,
            [engine]: {
              ...engines[engine],
              favourites: on ? [...kept, voice] : kept,
            },
          },
        };
        version += 1;
        return {
          config,
          ok: true,
          version: `${version}`,
          was: `${version - 1}`,
        };
      }
      default:
        return { ok: true };
    }
  };
};

/* Helpers */
function inMinutes(minutes: number) {
  return new Date(Date.now() + minutes * 60_000).toISOString();
}

// the daemon's save: a key with null comes out, an object merges, anything else replaces
function merged(
  into: Record<string, unknown>,
  patch: object,
): Record<string, unknown> {
  const result: Record<string, unknown> = { ...into };
  for (const [key, value] of Object.entries(patch)) {
    if (value === null) delete result[key];
    else if (
      typeof value === 'object' &&
      !Array.isArray(value) &&
      typeof result[key] === 'object'
    )
      result[key] = merged(result[key] as Record<string, unknown>, value);
    else result[key] = value;
  }
  return result;
}

/* Types */
interface Fixture {
  chain?: Record<string, string[]>;
  health?: Record<string, { note?: string; state: string; until?: string }>;
  refusesSave?: string;
}
interface EngineFavourites {
  favourites?: string[];
}
export interface Request {
  engine?: string;
  on?: boolean;
  op: string;
  patch?: object;
  version?: string;
  voice?: string;
}

if (import.meta.main) {
  const [name, socket] = process.argv.slice(2);
  const fixture = FIXTURES[name as keyof typeof FIXTURES];
  if (!(fixture && socket)) {
    console.error(
      `usage: node fake-daemon.ts <fixture> <socket>; fixtures: ${Object.keys(FIXTURES).join(', ')}`,
    );
    process.exit(2);
  }
  if (existsSync(socket)) unlinkSync(socket);
  // its pid beside the socket: the teardown kills the pid this file names, never one matched by name
  writeFileSync(`${socket}.pid`, `${process.pid}\n`);
  fakeDaemon(answerOf(fixture)).listen(socket, () =>
    console.log(`🎭 fake x-speak «${name}» on ${socket}, pid ${process.pid}`),
  );
}
