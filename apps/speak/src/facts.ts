import type { Engine, EngineEntry, Health } from '@/api.ts';

// a card's name: the engine's id when the daemon's label only dresses it up («Kokoro (local)» → kokoro), else the label
export const nameOf = (entry: EngineEntry) =>
  entry.label.toLowerCase().startsWith(entry.id) ? entry.id : entry.label;

// the fact line beside a live card's name: what the engine costs or where it runs. the daemon names none, so the page
// keeps them; an engine it does not know shows none
export const factOf = (engine: Engine) => FACTS[engine];

const FACTS: Partial<Record<Engine, string>> = {
  elevenlabs: '10k credits a month',
  kokoro: 'local, unlimited',
  speechify: '500k characters a month',
  system: 'on this mac',
};

// how far a resting engine is through its wait: no quota waits for the monthly refill; a bench is at most the daemon's
// hour (`bench` in daemon/core/chain.swift)
export const restOf = (health: Health, now: Date) => {
  if (!health.until) return;
  const until = new Date(health.until);
  const left = until.getTime() - now.getTime();
  const window = windowOf(health.state);
  return {
    back:
      left > DAY
        ? `back ${until.toLocaleDateString('en-US', { day: 'numeric', month: 'short' }).toLowerCase()}`
        : `back at ${until.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}`,
    done: Math.min(1, Math.max(0, 1 - left / window)),
    in: `in ${spanOf(Math.max(0, left))}`,
  };
};

/* Helpers */
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

// the state never says how long a bench was, and a guess from the time left jumps back at its last minute: a bench
// counts as the longer hour, so a minute's bench reads all but full
function windowOf(state: Health['state']) {
  return state === 'no quota' ? 30 * DAY : HOUR;
}

function spanOf(ms: number) {
  if (ms >= DAY) {
    const days = Math.round(ms / DAY);
    return `${days} ${days === 1 ? 'day' : 'days'}`;
  }
  if (ms >= HOUR) return `${Math.round(ms / HOUR)} h`;
  return `${Math.max(1, Math.round(ms / MINUTE))} min`;
}
