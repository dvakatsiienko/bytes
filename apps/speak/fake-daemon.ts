// a fake x-speak on a socket of its own, so a worktree's admin page shows one board's state and never touches the live
// daemon. its base is the live daemon's own status, voices and config, copied 1 Dec; each fixture changes only what
// its board shows.
// usage: node fake-daemon.ts <fixture> <socket>, then `bun run admin <socket>` beside it: the fake also plants a week of
// read records at `<socket>.reads.jsonl`, which that admin reads, so its stats show a fixture week, never the live ones. the
// daemon down is no fixture: start the admin on a socket path nothing listens on
import {
  existsSync,
  lstatSync,
  realpathSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { createServer, type Server } from 'node:net';
import { homedir } from 'node:os';
import { join } from 'node:path';

import base from './fake-daemon.json' with { type: 'json' };

// the bundle ids of the week's reads, the board's four and two that fold into «other», by weight
const WEEK_APPS = [
  [ 'com.anthropic.claudefordesktop', 46 ],
  [ 'com.google.Chrome', 24 ],
  [ 'com.todesktop.230313mzl4w4u92', 14 ],
  [ 'com.tinyspeck.slackmacgap', 9 ],
  [ 'com.apple.Notes', 4 ],
  [ 'com.apple.Terminal', 3 ],
] as const;

const MILLISECONDS = /\.\d+Z$/u;

// about forty reads a day over the last seven days, numbers only, the same week for the same moment
export const fixtureWeek = (now: number) => {
  let seed = 7;
  const next = () => {
    seed = (seed * 48_271) % 2_147_483_647;

    return seed / 2_147_483_647;
  };
  const appOf = (roll: number) => {
    let sum = 0;

    for (const [ app, weight ] of WEEK_APPS) {
      sum += weight;
      if (roll * 100 < sum) return app;
    }

    return null;
  };
  const lines = Array.from({ length: 7 }, (_, day) =>
    Array.from({ length: 30 + Math.floor(next() * 25) }, () => {
      const words = Math.floor(20 + next() * 160);
      const paths = Math.floor(next() * 3);

      return {
        // the socket's read now and then: no app
        app:          next() < 0.02 ? null : appOf(next()),
        charsCut:     paths ? { longIds: 36, paths: paths * 30 } : {},
        engines:      [ next() < 0.1 ? 'system' : 'kokoro' ],
        outcome:      next() < 0.5 ? 'finished' : 'overtaken',
        schema:       1,
        secondsHeard: Math.round((words / 2.6) * 10) / 10,
        time:         new Date(now - day * 86_400_000 - next() * 15 * 3_600_000)
          .toISOString()
          .replace(MILLISECONDS, 'Z'),
        timesCut:   paths ? { longIds: 1, paths } : {},
        wordsHeard: words,
      };
    }),
  ).flat();

  return lines
    .toSorted((a, b) => a.time.localeCompare(b.time))
    .map((line) => JSON.stringify(line))
    .join('\n');
};

// one json line in, one json line out, as the daemon's control socket does; a string answer goes out as raw bytes
export const fakeDaemon = (
  answer: (line: Request) => object | string,
): Server =>
  createServer((connection) => {
    connection.once('data', (sent) => {
      const reply = answer(JSON.parse(sent.toString()));
      connection.end(
        typeof reply === 'string' ? reply : `${ JSON.stringify(reply) }\n`,
      );
    });
  });

// each fixture is one board of the sealed comp (~/projects/studio/designs/speak/takes/merge/project/admin-*.dc.html):
// its chain, its states and its words, over the english chain «Main» draws
const FIXTURES = {
  'a benched lead': {
    health: {
      elevenlabs: {
        note:  '62 of 10,000 credits left',
        state: 'no quota',
        until: inMinutes(13 * 24 * 60),
      },
      fish: {
        note:  'the chain skips it',
        state: 'benched',
        until: inMinutes(38),
      },
    },
  },
  'a restarting kokoro': { health: { kokoro: { state: 'benched' } } },
  'a broken kokoro':     {
    health: { kokoro: { note: "can't read right now", state: 'benched' } },
  },
  'a chain of one':  { chain: { ru: [ 'system' ] } },
  'a rejected save': {
    refusesSave: 'config.json: speed 5.2 is out of range (0.5–3)',
  },
  'all live':           {},
  'no key':             { health: { fish: { state: 'no key' } } },
  'the speechify card': {
    chain: { en: [ 'elevenlabs', 'kokoro', 'speechify', 'fish', 'system' ] },
  },
} satisfies Record<string, Fixture>;

// one board's daemon, as admin.test.ts drives it
export const boardOf = (name: keyof typeof FIXTURES) =>
  answerOf(FIXTURES[ name ]);

const answerOf = (fixture: Fixture) => {
  let config: Record<string, unknown> = {
    ...base.config,
    chain: { ...base.config.chain, en: MAIN_CHAIN, ...fixture.chain },
  };
  let version = 1;
  let read = 0;
  let playing: number | undefined;
  let playingSince = 0;
  // the engines a key was set for: live from the next status, as the daemon's are; the key itself is never kept
  const keyed = new Set<string>();

  return (request: Request): object => {
    switch (request.op) {
      case 'status':
        return {
          ...base.status,
          engines: {
            ...base.status.engines,
            ...fixture.health,
            ...Object.fromEntries(
              [ ...keyed ].map((id) => [ id, { state: 'live' }]),
            ),
          },
          ...(playing === undefined
            ? {}
            : { heard: heardOf(playingSince), read: playing, speaking: true }),
        };
      case 'voices':
        return base.voices;
      case 'config':
        return { config, ok: true, version: `${ version }`, was: `${ version }` };
      case 'save': {
        if (fixture.refusesSave) return { error: fixture.refusesSave };
        if (request.version !== `${ version }`)
          return {
            error: 'the settings changed since this page read them',
            stale: true,
          };
        config = merged(config, request.patch ?? {});
        version += 1;

        return {
          config,
          ok:      true,
          version: `${ version }`,
          was:     `${ version - 1 }`,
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
        const had = engines[ engine ]?.favourites ?? [];
        const kept = had.filter((id) => id !== voice);
        // a heart that changes nothing keeps the version, as the daemon's does
        if (had.includes(voice) === Boolean(on))
          return { config, ok: true, version: `${ version }`, was: `${ version }` };
        config = {
          ...config,
          engines: {
            ...engines,
            [ engine ]: {
              ...engines[ engine ],
              favourites: on ? [ ...kept, voice ] : kept,
            },
          },
        };
        version += 1;

        return {
          config,
          ok:      true,
          version: `${ version }`,
          was:     `${ version - 1 }`,
        };
      }
      case 'set-key':
        if (!(
          request.engine &&
          typeof request.key === 'string' &&
          request.key.trim()
        ))
          return { error: 'set-key needs engine and key' };
        keyed.add(request.engine);

        return { ok: true };
      // the read a preview began, which `status` would name while it plays
      case 'preview':
        if (!request.text?.trim()) return { error: 'preview: nothing to say' };
        read += 1;
        playing = read;
        playingSince = Date.now();

        return { ok: true, read };
      case 'stop':
        playing = undefined;

        return { ok: true };
      default:
        return { ok: true };
    }
  };
};

// a preview's sound runs 8 s, then holds at its end until stop
const heardOf = (since: number) =>
  Math.min(1, Math.round((Date.now() - since) / 80) / 100);

const MAIN_CHAIN = [ 'elevenlabs', 'kokoro', 'fish', 'system' ];

function inMinutes(minutes: number) {
  return new Date(Date.now() + minutes * 60_000).toISOString();
}

// the daemon's save: a key with null comes out, an object merges, anything else replaces
function merged(
  into: Record<string, unknown>,
  patch: object,
): Record<string, unknown> {
  const result: Record<string, unknown> = { ...into };

  for (const [ key, value ] of Object.entries(patch)) {
    if (value === null) delete result[ key ];
    else if (
      typeof value === 'object' &&
      !Array.isArray(value) &&
      typeof result[ key ] === 'object'
    )
      result[ key ] = merged(result[ key ] as Record<string, unknown>, value);
    else result[ key ] = value;
  }

  return result;
}

interface Fixture {
  chain?:       Record<string, string[]>;
  health?:      Record<string, { note?: string; state: string; until?: string }>;
  refusesSave?: string;
}

interface EngineFavourites {
  favourites?: string[];
}
export interface Request {
  engine?:  string;
  key?:     string;
  on?:      boolean;
  op:       string;
  patch?:   object;
  text?:    string;
  version?: string;
  voice?:   string;
}

if (import.meta.main) {
  const [ name, socket ] = process.argv.slice(2);
  const fixture = FIXTURES[ name as keyof typeof FIXTURES ];
  if (!(fixture && socket)) {
    console.error(
      `usage: node fake-daemon.ts <fixture> <socket>; fixtures: ${ Object.keys(FIXTURES).join(', ') }`,
    );
    process.exit(2);
  }
  // only a socket of its own is taken over: never the live daemon's, never a file that is no socket
  const live = join(homedir(), '.local/share/x-speak/control.sock');
  if (existsSync(socket)) {
    if (
      realpathSync(socket) === (existsSync(live) ? realpathSync(live) : live)
    ) {
      console.error(`fake-daemon: ${ socket } is the live daemon's socket`);
      process.exit(2);
    }
    if (!lstatSync(socket).isSocket()) {
      console.error(`fake-daemon: ${ socket } is no socket`);
      process.exit(2);
    }
    unlinkSync(socket);
  }
  // its pid beside the socket: the teardown kills the pid this file names, never one matched by name
  writeFileSync(`${ socket }.pid`, `${ process.pid }\n`);
  writeFileSync(`${ socket }.reads.jsonl`, `${ fixtureWeek(Date.now()) }\n`, {
    mode: 0o600,
  });
  fakeDaemon(answerOf(fixture)).listen(socket, () =>
    console.log(`🎭 fake x-speak «${ name }» on ${ socket }, pid ${ process.pid }`),
  );
}
