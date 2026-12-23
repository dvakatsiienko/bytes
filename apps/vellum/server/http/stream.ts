import type { ServerResponse } from 'node:http';

/** keeps the answer open: a line each time something changes. The browser connects again by itself */
export const openStream = (
  listeners: Set<ServerResponse>,
  res: ServerResponse,
) => {
  res.writeHead(200, {
    'cache-control': 'no-store',
    'content-type':  'text/event-stream',
  });
  res.write(`retry: 500\n${ CHANGED }`);
  listeners.add(res);
  // a stream with nothing to say for five minutes is cut by node's own fetch, and the page would say that nobody listens
  const pulse = setInterval(() => res.write(':\n\n'), PULSE_MS);
  res.on('close', () => {
    clearInterval(pulse);
    listeners.delete(res);
  });
};

export const tellAll = (listeners: ReadonlySet<ServerResponse>) => {
  for (const listener of listeners) listener.write(CHANGED);
};

/** whether a `wait` runs; one finds a server that came back within 2 s, so nobody is said to be away before that */
export const whoListens = (
  waits: ReadonlySet<ServerResponse> | undefined,
  started: number,
) => {
  if (waits && waits.size > 0) return 'yes';

  return Date.now() - started < SETTLE_MS ? 'unknown' : 'no';
};
export const SETTLE_MS = 5000;

const PULSE_MS = 60_000;

const CHANGED = 'data: changed\n\n';
