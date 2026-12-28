import type { Engine, EngineEntry, Health, State } from '@/api.ts';

// a card's name: the engine's id when the daemon's label only dresses it up («Kokoro (local)» → kokoro), else the label
export const nameOf = (entry: EngineEntry) =>
  entry.label.toLowerCase().startsWith(entry.id) ? entry.id : entry.label;

// the fact line beside a live card's name: what the engine costs or where it runs. the daemon names none, so the page
// keeps them; an engine it does not know shows none
export const factOf = (engine: Engine) => FACTS[ engine ];

const FACTS: Partial<Record<Engine, string>> = {
  elevenlabs: '10k credits a month',
  kokoro:     'local, unlimited',
  speechify:  '500k characters a month',
  system:     'on this mac',
};

// why a voice can't be previewed now, in the words its lock says; undefined when it can
export const previewLockOf = (isDown: boolean, health?: Health) => {
  if (isDown) return "x-speak isn't running";

  return health && LOCKS[ health.state ];
};

const LOCKS: Partial<Record<State, string>> = {
  benched:    'resting: nothing to preview',
  'no key':   'no api key: nothing to preview',
  'no quota': 'out of quota: nothing to preview',
};

// how far a resting engine is through its wait: out of quota, elevenlabs waits for its monthly refill and every
// other engine the daemon's hour; a bench is at most that hour too (`bench` in daemon/core/chain.swift)
export const restOf = (engine: Engine, health: Health, now: Date) => {
  if (!health.until) return;
  const until = new Date(health.until);
  const left = until.getTime() - now.getTime();
  const window = windowOf(engine, health.state);

  return {
    back:
      left > DAY
        ? `back ${ until.toLocaleDateString('en-US', { day: 'numeric', month: 'short' }).toLowerCase() }`
        : `back at ${ until.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) }`,
    done: Math.min(1, Math.max(0, 1 - left / window)),
    in:   `in ${ spanOf(Math.max(0, left)) }`,
  };
};

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

// the state never says how long a wait was, and a guess from the time left jumps back at its end: only a provider
// that names a refill date waits a month (elevenlabs' balance probe), and a minute's bench reads all but full
function windowOf(engine: Engine, state: Health[ 'state' ]) {
  return state === 'no quota' && engine === 'elevenlabs' ? 30 * DAY : HOUR;
}

function spanOf(ms: number) {
  if (ms >= DAY) {
    const days = Math.round(ms / DAY);

    return `${ days } ${ days === 1 ? 'day' : 'days' }`;
  }
  if (ms >= HOUR) return `${ Math.round(ms / HOUR) } h`;

  return `${ Math.max(1, Math.round(ms / MINUTE)) } min`;
}
