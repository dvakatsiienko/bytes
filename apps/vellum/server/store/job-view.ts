import { readdir, stat } from 'node:fs/promises';
import { basename, join } from 'node:path';

import type { Answer, AskView, JobView } from '../../wire/index.ts';
import { boardNameOf, SENDS_TOLD } from '../../wire/index.ts';
import { inJobs } from '../inside.ts';
import { changesOf } from '../numbers/index.ts';
import { askStateOf, movedOf, threadsOfAsks } from './ask-state.ts';
import { readAsks } from './asks-file.ts';
import type { Ask } from './asks-file.ts';
import {
  boardsDirOf,
  pinsOf,
  readBoard,
  readCanvas,
  revisionOf,
} from './boards.ts';
import { inTurn } from './in-turn.ts';
import { commentViews } from './job-comments.ts';
import { readJobLog } from './job-log.ts';
import { repliesDir } from './log-file.ts';
import {
  lastSentOf,
  notesIn,
  standingOf,
  standOf,
  threadOf,
  toldOf,
  waitingThreads,
} from './log.ts';
import type { Log, Thread } from './log.ts';

/** the job with no write half done in it: an answer and the handover it makes are two */
export const readJobAfterWrites = async (jobDir: string) => {
  await inTurn(async () => {});

  return readJob(jobDir);
};

/** the whole job as the page shows it; throws a readable error on a shape a person must fix */
export const readJob = async (
  jobDir: string,
): Promise<Omit<JobView, 'boardFiles'>> => {
  const asks = await readAsks(jobDir);
  const log = await readJobLog(jobDir);
  const boardsDir = boardsDirOf(jobDir, asks);
  const canvas = await readCanvas(jobDir, boardsDir);

  const read = await Promise.all(
    Object.entries(canvas.boards).map(async ([ file, box ]) => {
      const html = await readBoard(jobDir, join(boardsDir, file)).catch(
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
            name:  boardNameOf(file),
            pins:  pinsOf(html),
            rev:   revisionOf(html),
            title: box.title ?? file,
          };
    }),
  );
  // one that has no file is left out, and what is about it says so
  const boards = read.filter((board) => board !== undefined);

  const moved = movedOf(
    asks,
    log,
    new Map(boards.map((board) => [ board.file, board.pins ])),
  );
  const askViews = asks.asks.map((ask): AskView => {
    const thread = threadOf(log, ask, asks.round);

    return {
      ...ask,
      answer:  thread && answerOf(log, thread, ask),
      applied: thread?.applied && { in: thread.applied.in },
      isMoved: moved.has(ask.id),
      said:    thread?.replies.map(({ id }) => id),
      stand:   thread ? standOf(log, thread) : 'with him',
      state:   askStateOf(ask, asks, log),
      told:    thread && toldOf(log, thread),
    };
  });
  const threads = threadsOfAsks(asks, log, moved);
  const waiting = waitingThreads(log, threads);
  const current = new Map(
    asks.asks.map((ask) => [ threadOf(log, ask, asks.round), ask.id ]),
  );
  const changes = await changesOf(
    jobDir,
    asks.round,
    new Map(boards.map(({ file, html }) => [ file, html ])),
  );
  const { broken, comments, unsent } = await commentViews(
    jobDir,
    new Map(boards.map(({ file, html }) => [ file, html ])),
  );

  return {
    asks:   askViews,
    boards: boards.map(({ html: _html, pins: _pins, ...board }) => ({
      ...board,
      change: changes.get(board.file),
    })),
    brokenComments: broken,
    brokenReplies:  log.broken,
    comments,
    movedAt:        await lastChangeOf(jobDir, [
      join(jobDir, 'asks.json'),
      join(boardsDir, 'canvas.json'),
      ...boards.map(({ file }) => join(boardsDir, file)),
      ...(await readdir(join(jobDir, repliesDir)).catch(() => [])).map((file) =>
        join(jobDir, repliesDir, file),
      ),
    ]),
    name:  basename(jobDir),
    round: asks.round,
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
    title:            canvas.title ?? basename(jobDir),
    unsent:           waiting.flatMap((thread) => current.get(thread) ?? []),
    unsentComments:   unsent,
    unsentFromBefore: waiting.filter((thread) => !current.has(thread)).length,
  };
};

/** a file that went away since it was listed counts for nothing */
const lastChangeOf = async (jobDir: string, paths: readonly string[]) => {
  const times = await Promise.all(
    paths.map(async (path) => {
      try {
        return (await stat(inJobs(jobDir, path))).mtimeMs;
      } catch {
        return 0;
      }
    }),
  );

  return new Date(Math.max(...times)).toISOString();
};

const answerOf = (log: Log, thread: Thread, ask: Ask): Answer => {
  const { pick, youDecide } = standingOf(thread.replies);
  const index = pick === null ? -1 : ask.options.indexOf(pick);
  const sent = lastSentOf(log, thread);
  // -1 for one the designer took away since
  const sentIndex = ask.options.findIndex((option) => option === sent?.pick);

  return {
    notes: notesIn(thread.replies).map(({ at, id, note }) => ({
      at,
      id,
      isSent: log.sentReplies.has(id),
      text:   note,
    })),
    pick:     index === -1 ? null : index,
    picked:   pick,
    // his note alone lights the same key
    sentPick: sent?.pick === null ? 'you decide' : sent && sentIndex,
    youDecide,
  };
};
