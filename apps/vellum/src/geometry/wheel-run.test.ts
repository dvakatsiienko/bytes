import { expect, it } from 'vitest';

import { wheelRun } from './wheel-run.ts';
import type { WheelRun } from './wheel-run.ts';

/** a coast as macOS sends it: a step every 17 ms, now and then one or two frames with none, 39 ms at most in eleven recorded swipes */
const coast = (from: number, steps: number) =>
  Array.from({ length: steps }, (_, step) => step).reduce<number[]>(
    (times, step) => [
      ...times,
      step === 0 ? from : (times.at(-1) ?? 0) + (step % 9 === 0 ? 39 : 17),
    ],
    [],
  );

/** the events that move the view, with a trip that begins at `trip` */
const taken = (times: readonly number[], trip: number) => {
  let run: WheelRun | undefined;

  return times.filter((at) => {
    run = wheelRun(run, at);

    return at < trip || run.began >= trip;
  });
};

it('leaves a trip alone while a scroll from before it coasts on', () => {
  const times = coast(1000, 90);
  expect(taken(times, 1400)).toEqual(times.filter((at) => at < 1400));
});

it('takes a scroll begun after the trip, in the middle of it and right behind a coast', () => {
  const old = coast(1000, 40);
  const end = old.at(-1) ?? 0;
  const own = coast(end + 120, 30);
  expect(taken([ ...old, ...own ], end - 200)).toEqual([
    ...old.filter((at) => at < end - 200),
    ...own,
  ]);
  expect(taken(own, end + 100)).toEqual(own);
});
