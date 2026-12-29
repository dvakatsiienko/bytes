import { join } from 'node:path';

import { isMovedAsk } from '../../wire/index.ts';
import type { AskState } from '../../wire/index.ts';
import type { Ask, Asks } from './asks-file.ts';
import type { DesignLog } from './design-log.ts';
import { standOf, stateOf, threadOf } from './log.ts';
import type { Log, ThreadsOfAsks } from './log.ts';
import { pinsOf, readCanvas, readScreen, screensDirOf } from './screens.ts';

/** where each ask stands, read by the page's view and by every write alike */

/** its round is over and that round's file is gone, so what was said about it is gone too */
export const isRoundGone = (ask: Ask, asks: Asks, log: DesignLog) =>
  ask.round !== undefined &&
  ask.round < asks.round &&
  !log.rounds.has(ask.round);

export const askStateOf = (ask: Ask, asks: Asks, log: DesignLog): AskState => {
  const thread = threadOf(log, ask, asks.round);

  return !thread && isRoundGone(ask, asks, log)
    ? 'cleared'
    : stateOf(log, thread);
};

/** the asks whose replies were cleared away: neither open nor answered, and nobody waits for them */
export const clearedAsks = (asks: Asks, log: DesignLog) =>
  asks.asks.filter((ask) => askStateOf(ask, asks, log) === 'cleared');

/**
 * Moved: the pin is gone from its screen's current file, or the screen has no
 * file. An applied ask loses its pin on purpose, so it is moved only once he
 * opened it again and its screen has no file: a tick there is refused. One of a
 * cleared round is never moved. A moved ask is locked until the designer marks the
 * element again; it holds no round back, and no send takes it.
 */
export const movedOf = (
  asks: Asks,
  log: DesignLog,
  pinsByFile: ReadonlyMap<string, readonly string[]>,
) =>
  new Set(
    asks.asks
      .filter((ask) => {
        if (isRoundGone(ask, asks, log)) return false;
        const pins = pinsByFile.get(ask.screen);
        const thread = threadOf(log, ask, asks.round);
        // from before the log
        if (ask.applied && !thread?.applied) return false;

        return isMovedAsk({
          hasFile:    pins !== undefined,
          hasPin:     pins?.includes(ask.id) ?? false,
          stand:      thread ? standOf(log, thread) : 'with him',
          wasApplied: thread?.applied !== undefined,
        });
      })
      .map((ask) => ask.id),
  );

/** the threads of today's asks, and the moved ones among them, which no handover takes */
export const threadsOfAsks = (
  asks: Asks,
  log: Log,
  moved: ReadonlySet<string>,
): ThreadsOfAsks => {
  const threadsOf = (some: readonly Ask[]) =>
    new Set(some.flatMap((ask) => threadOf(log, ask, asks.round) ?? []));

  return {
    current: threadsOf(asks.asks),
    locked:  threadsOf(asks.asks.filter((ask) => moved.has(ask.id))),
  };
};

/** every live ask is answered; a moved or a cleared one neither holds the round back nor joins it */
export const isRoundAnswered = (
  asks: Asks,
  log: DesignLog,
  moved: ReadonlySet<string>,
) => {
  const live = asks.asks.filter(
    (ask) => !moved.has(ask.id) && askStateOf(ask, asks, log) !== 'cleared',
  );

  return (
    live.length > 0 &&
    live.every((ask) => askStateOf(ask, asks, log) !== 'open')
  );
};

/**
 * The same from the files on disk, for the write paths. A screen being saved has
 * no file for a moment, and `readScreen` waits that out.
 */
export const movedOnDisk = async (
  designDir: string,
  asks: Asks,
  log: DesignLog,
) => {
  const { boards: screens } = await readCanvas(
    designDir,
    screensDirOf(designDir, asks),
  );
  const files = [ ...new Set(asks.asks.map((ask) => ask.screen)) ].filter(
    (file) => Object.hasOwn(screens, file),
  );
  const entries = await Promise.all(
    files.map(async (file) => {
      const html = await readScreen(
        designDir,
        join(screensDirOf(designDir, asks), file),
      ).catch(() => undefined);

      return html === undefined ? [] : [ [ file, pinsOf(html) ] as const ];
    }),
  );

  return movedOf(asks, log, new Map(entries.flat()));
};
