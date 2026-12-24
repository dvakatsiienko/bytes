import { expect, it, vi } from 'vitest';

import { newSay } from './say.ts';

/** what a Monitor hands on: what lands within 200 ms is one event, ten in a row, then one every 2 s */
const newMonitor = () => {
  const events: string[] = [];
  let last = -Infinity;
  let room = 10;

  return {
    events,
    hear: async (text: string) => {
      const now = performance.now();
      if (now - last < 200) events.push(`${ events.pop() }\n${ text }`);
      else {
        room = Math.min(10, room + (now - last) / 2000) - 1;
        if (room >= 0) events.push(text);
        else room += 1;
      }
      last = now;
    },
  };
};

it('says three long sends in a row so that a Monitor hands on each part by itself', async () => {
  vi.useFakeTimers();
  const { events, hear } = newMonitor();
  const say = newSay(hear);
  const sends = [ 'a', 'b', 'c' ].map((send) =>
    Array.from({ length: 8 }, (_, index) => `${ send }${ index }`),
  );
  const said = (async () => {
    for (const parts of sends) await say(parts);
  })();
  await vi.advanceTimersByTimeAsync(5000);
  // one alone waits for nothing
  expect(events.slice(0, 8)).toEqual(sends[ 0 ]);
  await vi.advanceTimersByTimeAsync(60_000);
  await said;
  expect(events).toEqual(sends.flat());
  vi.useRealTimers();
});
