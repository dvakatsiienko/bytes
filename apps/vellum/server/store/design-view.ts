import { readdir, stat } from 'node:fs/promises';
import { basename, join } from 'node:path';

import type { Answer, DecisionView, DesignView } from '../../wire/index.ts';
import { pinFor, screenNameOf, SENDS_TOLD } from '../../wire/index.ts';
import { inDesigns } from '../inside.ts';
import { changesOf } from '../numbers/index.ts';
import {
  decisionStateOf,
  movedOf,
  threadsOfDecisions,
} from './decision-state.ts';
import {
  decisionsFilesOf,
  leftFileOf,
  readDecisions,
} from './decisions-file.ts';
import type { Decision } from './decisions-file.ts';
import { commentViews } from './design-comments.ts';
import { readDesignLog } from './design-log.ts';
import { inTurn } from './in-turn.ts';
import { repliesDir } from './log-file.ts';
import {
  foldThread,
  notesIn,
  standingOf,
  threadOf,
  waitingThreads,
} from './log.ts';
import type { Log, Thread } from './log.ts';
import {
  pinsOf,
  readCanvas,
  readScreen,
  revisionOf,
  screensDirOf,
} from './screens.ts';

/** the design with no write half done in it: an answer and the handover it makes are two */
export const readDesignAfterWrites = async (designDir: string) => {
  await inTurn(async () => {});

  return readDesign(designDir);
};

/** the whole design as the page shows it; throws a readable error on a shape a person must fix */
export const readDesign = async (
  designDir: string,
): Promise<Omit<DesignView, 'screenFiles'>> => {
  const decisions = await readDecisions(designDir);
  const log = await readDesignLog(designDir);
  const screensDir = screensDirOf(designDir, decisions);
  const canvas = await readCanvas(designDir, screensDir);

  const read = await Promise.all(
    Object.entries(canvas.boards).map(async ([ file, box ]) => {
      const html = await readScreen(designDir, join(screensDir, file)).catch(
        (error: NodeJS.ErrnoException) => {
          if (error.code === 'ENOENT') return undefined;
          throw error;
        },
      );

      return html === undefined
        ? undefined
        : {
            ...box,
            file,
            html,
            name:  screenNameOf(file),
            pins:  pinsOf(html),
            rev:   revisionOf(html),
            title: box.title ?? file,
          };
    }),
  );
  // one that has no file is left out, and what is about it says so
  const screens = read.filter((screen) => screen !== undefined);

  const moved = movedOf(
    decisions,
    log,
    new Map(screens.map((screen) => [ screen.file, screen.pins ])),
  );
  const pinOf = (decision: Decision) =>
    pinFor(
      screens.find(({ file }) => file === decision.screen)?.pins ?? [],
      decision.id,
    );
  const decisionViews = decisions.decisions.map((decision): DecisionView => {
    const thread = threadOf(log, decision, decisions.round);
    const held = thread && foldThread(log, thread);

    return {
      ...decision,
      answer:  thread && answerOf(log, thread, decision),
      applied: thread?.applied && { in: thread.applied.in },
      heard:   held?.heard,
      isMoved: moved.has(decision.id),
      pin:     pinOf(decision),
      said:    thread?.replies.map(({ id }) => id),
      stand:   held?.stand ?? 'with him',
      state:   decisionStateOf(decision, decisions, log),
      told:    held?.told,
    };
  });
  const threads = threadsOfDecisions(decisions, log, moved);
  const waiting = waitingThreads(log, threads);
  const current = new Map(
    decisions.decisions.map((decision) => [
      threadOf(log, decision, decisions.round),
      decision.id,
    ]),
  );
  const changes = await changesOf(
    designDir,
    decisions.round,
    new Map(screens.map(({ file, html }) => [ file, html ])),
  );
  const { broken, comments, unsent } = await commentViews(
    designDir,
    new Map(screens.map(({ file, html }) => [ file, html ])),
  );

  return {
    decisions: decisionViews,
    leftFile:  leftFileOf(designDir),
    screens:   screens.map(({ html: _html, pins: _pins, ...screen }) => ({
      ...screen,
      change: changes.get(screen.file),
    })),
    brokenComments: broken,
    brokenReplies:  log.broken,
    comments,
    movedAt:        await lastChangeOf(designDir, [
      ...decisionsFilesOf(designDir),
      join(screensDir, 'canvas.json'),
      ...screens.map(({ file }) => join(screensDir, file)),
      ...(await readdir(join(designDir, repliesDir)).catch(() => [])).map(
        (file) => join(designDir, repliesDir, file),
      ),
    ]),
    name:  basename(designDir),
    round: decisions.round,
    sends: log.handovers.map(({ handover }) => handover).slice(-SENDS_TOLD),
    sent:  log.handovers.map(({ at, by, id, round, versions }) => ({
      at,
      by,
      isChange:  Object.values(versions ?? {}).some((version) => version > 1),
      isPrinted: log.delivered.has(id),
      printedAt: log.delivered.get(id)?.[ 0 ]?.at,
      round,
    })),
    stuck: waitingThreads(log, { ...threads, locked: new Set() }).flatMap(
      (thread) =>
        threads.locked.has(thread) ? (current.get(thread) ?? []) : [],
    ),
    title:            canvas.title ?? basename(designDir),
    unsent:           waiting.flatMap((thread) => current.get(thread) ?? []),
    unsentComments:   unsent,
    unsentFromBefore: waiting.filter((thread) => !current.has(thread)).length,
  };
};

/** a file that went away since it was listed counts for nothing */
const lastChangeOf = async (designDir: string, paths: readonly string[]) => {
  const times = await Promise.all(
    paths.map(async (path) => {
      try {
        return (await stat(inDesigns(designDir, path))).mtimeMs;
      } catch {
        return 0;
      }
    }),
  );

  return new Date(Math.max(...times)).toISOString();
};

const answerOf = (log: Log, thread: Thread, decision: Decision): Answer => {
  const { pick, youDecide } = standingOf(thread.replies);
  const index = pick === null ? -1 : decision.options.indexOf(pick);

  return {
    notes: notesIn(thread.replies).map(({ at, id, note }) => ({
      at,
      id,
      isSent: log.sentReplies.has(id),
      text:   note,
    })),
    pick:   index === -1 ? null : index,
    picked: pick,
    youDecide,
  };
};
