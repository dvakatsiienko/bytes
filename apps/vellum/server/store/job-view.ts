import { basename, join } from 'node:path';

import type { Answer, AskView, JobView } from '../../wire/index.ts';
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
import { commentViews } from './job-comments.ts';
import { readJobLog } from './job-log.ts';
import { stagedOf, standingOf, threadOf, waitingThreads } from './log.ts';
import type { Thread } from './log.ts';

const boardSuffix = /\.dc\.html$/u;

/** the whole job as the page shows it; throws a readable error on a shape a person must fix */
export const readJob = async (jobDir: string): Promise<JobView> => {
  const asks = await readAsks(jobDir);
  const log = await readJobLog(jobDir);
  const boardsDir = boardsDirOf(jobDir, asks);
  const canvas = await readCanvas(boardsDir);

  const boards = await Promise.all(
    Object.entries(canvas.boards).map(async ([ file, box ]) => {
      const html = await readBoard(join(boardsDir, file));

      return {
        ...box,
        file,
        html,
        name:  file.replace(boardSuffix, ''),
        pins:  pinsOf(html),
        rev:   revisionOf(html),
        title: box.title ?? file,
      };
    }),
  );

  const moved = movedOf(
    asks,
    log,
    new Map(boards.map((board) => [ board.file, board.pins ])),
  );
  const askViews = asks.asks.map((ask): AskView => {
    const board = boards.find((candidate) => candidate.file === ask.board);
    if (!board)
      throw new Error(
        `${ ask.id } names board ${ ask.board }, which canvas.json lacks`,
      );
    const thread = threadOf(log, ask, asks.round);

    return {
      ...ask,
      answer:   thread && answerOf(thread, ask),
      applied:  thread?.applied && { in: thread.applied.in },
      isMoved:  moved.has(ask.id),
      isStaged: thread !== undefined && stagedOf(log, thread).length > 0,
      state:    askStateOf(ask, asks, log),
    };
  });
  const waiting = waitingThreads(log, threadsOfAsks(asks, log, moved));
  const current = new Map(
    asks.asks.map((ask) => [ threadOf(log, ask, asks.round), ask.id ]),
  );
  const { broken, comments, unsent } = await commentViews(
    jobDir,
    new Map(boards.map(({ file, html }) => [ file, html ])),
  );

  return {
    asks:           askViews,
    boards:         boards.map(({ html: _html, pins: _pins, ...board }) => board),
    brokenComments: broken,
    comments,
    name:           basename(jobDir),
    round:          asks.round,
    sent:           log.handovers.map(({ at, by, id, round }) => ({
      at,
      by,
      isPrinted: log.delivered.has(id),
      round,
    })),
    title:            canvas.title ?? basename(jobDir),
    unsent:           waiting.flatMap((thread) => current.get(thread) ?? []),
    unsentComments:   unsent,
    unsentFromBefore: waiting.filter((thread) => !current.has(thread)).length,
    unsentMoved:      askViews.filter((ask) => ask.isMoved && ask.isStaged).length,
  };
};

const answerOf = (thread: Thread, ask: Ask): Answer => {
  const { pick, youDecide } = standingOf(thread.replies);
  const index = pick === null ? -1 : ask.options.indexOf(pick);

  return {
    notes: thread.replies.flatMap((reply) =>
      reply.kind === 'answer' && reply.note !== ''
        ? [{ at: reply.at, id: reply.id, text: reply.note }]
        : [],
    ),
    pick:   index === -1 ? null : index,
    picked: pick,
    youDecide,
  };
};
