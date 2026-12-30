import { join } from 'node:path';

import { isMovedDecision, isSameDecision } from '../../wire/index.ts';
import type { DecisionState } from '../../wire/index.ts';
import type { Decision, Decisions } from './decisions-file.ts';
import type { DesignLog } from './design-log.ts';
import { standOf, stateOf, threadOf } from './log.ts';
import type { Log, ThreadsOfDecisions } from './log.ts';
import { pinsOf, readCanvas, readScreen, screensDirOf } from './screens.ts';

/** where each decision stands, read by the page's view and by every write alike */

/** its round is over and that round's file is gone, so what was said about it is gone too */
export const isRoundGone = (
  decision: Decision,
  decisions: Decisions,
  log: DesignLog,
) =>
  decision.round !== undefined &&
  decision.round < decisions.round &&
  !log.rounds.has(decision.round);

export const decisionStateOf = (
  decision: Decision,
  decisions: Decisions,
  log: DesignLog,
): DecisionState => {
  const thread = threadOf(log, decision, decisions.round);

  return !thread && isRoundGone(decision, decisions, log)
    ? 'cleared'
    : stateOf(log, thread);
};

/** the decisions whose replies were cleared away: neither open nor answered, and nobody waits for them */
export const clearedDecisions = (decisions: Decisions, log: DesignLog) =>
  decisions.decisions.filter(
    (decision) => decisionStateOf(decision, decisions, log) === 'cleared',
  );

/**
 * Moved: the pin is gone from its screen's current file, or the screen has no
 * file. An applied decision loses its pin on purpose, so it is moved only once he
 * opened it again and its screen has no file: a tick there is refused. One of a
 * cleared round is never moved. A moved decision is locked until the designer marks the
 * element again; it holds no round back, and no send takes it.
 */
export const movedOf = (
  decisions: Decisions,
  log: DesignLog,
  pinsByFile: ReadonlyMap<string, readonly string[]>,
) =>
  new Set(
    decisions.decisions
      .filter((decision) => {
        if (isRoundGone(decision, decisions, log)) return false;
        const pins = pinsByFile.get(decision.screen);
        const thread = threadOf(log, decision, decisions.round);
        // from before the log
        if (decision.applied && !thread?.applied) return false;

        return isMovedDecision({
          hasFile: pins !== undefined,
          hasPin:
            pins?.some((pin) => isSameDecision(pin, decision.id)) ?? false,
          stand:      thread ? standOf(log, thread) : 'with him',
          wasApplied: thread?.applied !== undefined,
        });
      })
      .map((decision) => decision.id),
  );

/** the threads of today's decisions, and the moved ones among them, which no handover takes */
export const threadsOfDecisions = (
  decisions: Decisions,
  log: Log,
  moved: ReadonlySet<string>,
): ThreadsOfDecisions => {
  const threadsOf = (some: readonly Decision[]) =>
    new Set(
      some.flatMap(
        (decision) => threadOf(log, decision, decisions.round) ?? [],
      ),
    );

  return {
    current: threadsOf(decisions.decisions),
    locked:  threadsOf(
      decisions.decisions.filter((decision) => moved.has(decision.id)),
    ),
  };
};

/** the same from the files on disk, for the write paths */
export const movedOnDisk = async (
  designDir: string,
  decisions: Decisions,
  log: DesignLog,
) => movedOf(decisions, log, await pinsOnDisk(designDir, decisions));

/** the pins of each screen a decision is on. A screen being saved has no file for a moment, and `readScreen` waits that out */
export const pinsOnDisk = async (
  designDir: string,
  decisions: Decisions,
): Promise<ReadonlyMap<string, readonly string[]>> => {
  const { boards: screens } = await readCanvas(
    designDir,
    screensDirOf(designDir, decisions),
  );
  const files = [
    ...new Set(decisions.decisions.map((decision) => decision.screen)),
  ].filter((file) => Object.hasOwn(screens, file));
  const entries = await Promise.all(
    files.map(async (file) => {
      const html = await readScreen(
        designDir,
        join(screensDirOf(designDir, decisions), file),
      ).catch(() => undefined);

      return html === undefined ? [] : [ [ file, pinsOf(html) ] as const ];
    }),
  );

  return new Map(entries.flat());
};
