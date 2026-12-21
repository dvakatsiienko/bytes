// the page's one door to the admin server; the settings' shape is contract/config.schema.json's

import type { Week } from '../stats.ts';

export const LANGS = [
  [ 'en', 'english' ],
  [ 'uk', 'українська' ],
  [ 'ru', 'русский' ],
] as const;

// how an engine stands; contract/wire.schema.json holds the list
export const STATES = [ 'live', 'benched', 'no key', 'no quota' ] as const;

// a chain may name an engine newer than the catalogue this page read
export const entryOf = (engines: EngineEntry[], id: Engine): EngineEntry =>
  engines.find((entry) => entry.id === id) ?? {
    id,
    label:     id,
    languages: [],
    voices:    [],
  };

export const voiceOf = (config: Config, engine: Engine, lang: Lang) => {
  const voice = config.engines[ engine ]?.voice ?? {};

  return voice[ lang ] ?? voice[ '*' ] ?? '';
};

// every request ends in an answer or a reason, never in a dropped rejection
const call = async <T extends object>(
  method: string,
  path: string,
  payload?: unknown,
): Promise<Answer<T>> => {
  try {
    const response = await fetch(path, {
      ...(payload === undefined ? {} : { body: JSON.stringify(payload) }),
      headers: { 'content-type': 'application/json' },
      method,
    });
    const answer = await response.json();
    if (response.ok || answer.error) return answer;

    return { error: `the admin server answered ${ response.status }` };
  } catch (error) {
    return {
      error: `the admin server is not answering — ${ (error as Error).message }`,
    };
  }
};

// a query with no answer has no data: the reason is its error
const read = async <T extends object>(path: string): Promise<T> => {
  const answer = await call<T>('GET', path);
  if (answer.error !== undefined) throw new Error(answer.error);

  return answer as T;
};

export const api = {
  config: () => read<Settings>('/api/config'),
  heart:  (engine: Engine, voice: string, isOn: boolean) =>
    call<Saved>('PUT', '/api/favourites', {
      engine,
      on: isOn,
      voice,
    } satisfies Heart),
  pause:   () => call('POST', '/api/pause'),
  preview: (payload: Preview) => call<Started>('POST', '/api/preview', payload),
  // the daemon restarts itself through launchd; a worktree's admin refuses
  restart: () => call('POST', '/api/restart'),
  save:    (patch: Patch, version: string) =>
    call<Saved>('PUT', '/api/config', { patch, version } satisfies Save),
  setKey: (engine: Engine, key: string) =>
    call('PUT', '/api/key', { engine, key } satisfies SetKey),
  // the daemon is down: launchd starts it, from the main admin only
  start:  () => call('POST', '/api/start'),
  // the last seven days, summed by the admin from the read records; never the daemon
  stats:  () => read<Week>('/api/stats'),
  status: () => read<Status>('/api/status'),
  stop:   () => call('POST', '/api/stop'),
  voices: async () => {
    const { engines } = await read<Catalogue>('/api/voices');
    if (!engines)
      throw new Error(
        'x-speak or its admin server is older than this page: it names no engines',
      );

    return engines;
  },
  wave: (payload: Wave) => call('POST', '/api/wave', payload),
};

export type { Day, Week } from '../stats.ts';

export type Lang = (typeof LANGS)[ number ][ 0 ];
// an id of the daemon's catalogue
export type Engine = string;

// an engine as the daemon's catalogue names it
export interface EngineEntry {
  id:        Engine;
  label:     string;
  languages: Lang[];
  voices:    Voice[];
}

// no language: it speaks every one its engine does
export interface Voice {
  id:    string;
  lang?: Lang;
  name:  string;
}

// a daemon from before the catalogue names none
interface Catalogue {
  engines?: EngineEntry[];
}

export interface EngineSettings {
  // voice ids dima hearted; the daemon ignores them, the admin sorts them to the top
  favourites?: string[] | undefined;
  gain?:       number | undefined;
  model?:      string;
  speed?:      number | undefined;
  voice?:      Partial<Record<Lang | '*', string>>;
}

export interface Config {
  chain:         Partial<Record<Lang, Engine[]>>;
  // the cleaner's rules turned off by name; the page draws none of it yet
  cleaner?:      { rules?: Record<string, boolean> };
  engines:       Partial<Record<Engine, EngineSettings>>;
  firstAudioMs:  number;
  meterFlowMs?:  number;
  meterGlideMs?: number;
  // the master volume, in percent
  volume?:       number;
  waveform?:     Waveform;
}

// how every wave is drawn, in the settings' order; contract/config.schema.json holds the list
export const WAVEFORMS = [
  'bars',
  'thin',
  'wide',
  'dots',
  'curve',
  'blocks',
] as const;
export type Waveform = (typeof WAVEFORMS)[ number ];

// the settings file and the mark of its bytes; a save names the mark it edits
export interface Settings {
  config:  Config;
  version: string;
}

// a save's answer also names the file it went over
export interface Saved extends Settings {
  was: string;
}

// the changed keys alone; null takes a key out
export type Patch = { [key: string]: unknown };

export type Answer<T extends object = object> =
  | (T & { error?: undefined })
  | Refusal;

// stale: the settings file moved on since this page read it
export interface Refusal {
  error:  string;
  stale?: boolean;
}

export type State = (typeof STATES)[ number ];

export interface Health {
  // the provider's own words on a quota refusal
  note?:  string;
  state:  State;
  until?: string;
}

export interface Status {
  accessibility?: boolean;
  engines?:       Partial<Record<Engine, Health>>;
  // how far the read that plays is, 0 to 1
  heard?:         number;
  paused?:        boolean;
  // the read that plays, if one does
  read?:          number;
  speaking?:      boolean;
}

// a preview's answer: the read it began
export interface Started {
  read: number;
}

export interface Preview {
  engine:   Engine;
  settings: EngineSettings;
  text:     string;
}

export interface Heart {
  engine: Engine;
  on:     boolean;
  voice:  string;
}

export interface Save {
  patch:   Patch;
  version: string;
}

// a cloud engine's key, for the keychain; no answer ever carries it back
export interface SetKey {
  engine: Engine;
  key:    string;
}

// the pill's infinite waveform: on with the draft's glide and flow, off to hand the meter back
export interface Wave {
  flow?:  number | undefined;
  glide?: number | undefined;
  on:     boolean;
}
