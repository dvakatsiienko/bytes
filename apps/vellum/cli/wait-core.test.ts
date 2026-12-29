import { expect, it, vi } from 'vitest';

import { lookerOf } from './wait-core.ts';
import type { Block, WaitSource } from './wait-core.ts';

/** one send that waits, as a design or a blueprint tells of it: new until it is printed or marked */
const newWait = (block: Partial<Block> = {}) => {
  const out: string[] = [];
  const marked: string[] = [];
  const stopped: string[] = [];
  const source = {
    begin: vi.fn(async () => {}),
    mark:  vi.fn(async (id: string) => {
      marked.push(id);
    }),
    read: vi.fn(async (printed: ReadonlySet<string>) => ({
      blocks: [ 'a', 'b' ].flatMap((id) =>
        printed.has(id) || marked.includes(id)
          ? []
          : [{ fresh: [ id ], items: [ `words of ${ id }` ], ...block }],
      ),
    })),
  };
  const say = vi.fn(async (parts: readonly string[]) => {
    out.push(...parts);
  });
  const look = lookerOf({ ...source, follow: vi.fn() } satisfies WaitSource, {
    isRunning: ({ pid }) => pid === 7,
    retryMs:   1,
    say,
    stop:      (why) => stopped.push(why),
    warn:      () => {},
  });

  return { look, marked, out, say, source, stopped };
};
const WORDS = 'words of a\nwords of b';
const done = (wait: ReturnType<typeof newWait>) =>
  vi.waitFor(() => expect(wait.marked.toSorted()).toEqual([ 'a', 'b' ]));

it('marks nothing that did not get out, and prints it with the next look', async () => {
  const wait = newWait();
  wait.say.mockRejectedValueOnce(new Error('a closed pipe'));
  wait.look();
  await done(wait);
  expect(wait.out).toEqual([ WORDS ]);
  expect(wait.source.mark.mock.invocationCallOrder[ 0 ]).toBeGreaterThan(
    wait.say.mock.invocationCallOrder[ 1 ] ?? Infinity,
  );
});

it('marks later what it printed while the server went away, and prints it once', async () => {
  const wait = newWait();
  wait.source.mark.mockRejectedValueOnce(new Error('the server went away'));
  wait.look();
  await done(wait);
  expect(wait.out).toEqual([ WORDS ]);
});

it('prints and marks a send behind one whose mark is refused for good', async () => {
  const wait = newWait();
  const { read } = wait.source;
  const all = read.getMockImplementation();
  // one at a time, as a blueprint gives them
  read.mockImplementation(async (printed) => ({
    blocks: ((await all?.(printed))?.blocks ?? []).slice(0, 1),
  }));
  wait.source.mark.mockImplementation(async (id) => {
    if (id === 'a') throw new Error('no such send');
    wait.marked.push(id);
  });
  wait.look();
  await vi.waitFor(() => expect(wait.marked).toEqual([ 'b' ]));
  expect(wait.out).toEqual([ 'words of a', 'words of b' ]);
  // and it asks less and less
  await new Promise((resolve) => {
    setTimeout(resolve, 60);
  });
  expect(wait.source.mark.mock.calls.length).toBeLessThan(12);
});

it('goes on after an answer that was cut in its middle', async () => {
  const wait = newWait();
  wait.source.read.mockRejectedValueOnce(new Error('the server went away'));
  wait.look();
  await done(wait);
  expect([ wait.out, wait.stopped ]).toEqual([[ WORDS ], []]);
});

it('says «repeat» of what a wait that is gone began to print, and not of what one that runs began', async () => {
  const at = '2026-12-24T00:00:00.000Z';
  const gone = newWait({ begun: [{ at, pid: 6 }] });
  gone.look();
  await done(gone);
  expect(gone.out[ 0 ]?.match(/may be a repeat/gu)).toHaveLength(2);
  // the next one can only say so when this one told that it began
  expect(gone.source.begin.mock.invocationCallOrder[ 1 ]).toBeLessThan(
    gone.say.mock.invocationCallOrder[ 0 ] ?? 0,
  );
  const runs = newWait({ begun: [{ at, pid: 7 }] });
  runs.look();
  await done(runs);
  expect(runs.out).toEqual([ WORDS ]);
});
