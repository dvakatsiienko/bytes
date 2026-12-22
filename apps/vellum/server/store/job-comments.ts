import { join } from 'node:path';

import type {
  CommentsRead,
  CommentView,
  CommentWrite,
  HandedOver,
  Written,
} from '../../wire/index.ts';
import {
  claimComments,
  DESIGNER,
  DIMA,
  readComments,
  readHandover,
  readLog,
  sendComments,
  unsentOf,
  viewOf,
  writeComments,
} from '../comments/index.ts';
import type { Comment } from '../comments/index.ts';
import { findInFile } from '../numbers/index.ts';
import { readAsks } from './asks-file.ts';
import { boardsDirOf, readBoard, readCanvas } from './boards.ts';
import { inTurn } from './in-turn.ts';
import { InputError } from './json-file.ts';
import { repliesDir } from './log-file.ts';

/** a job's comments: one file beside its rounds, since an open comment outlives a round and no clear takes it */
const commentsPath = (jobDir: string) =>
  join(jobDir, repliesDir, 'comments.jsonl');

/** what dima or an agent says in one call; a comment can only be opened on a board of this job */
export const writeJobComments = (
  jobDir: string,
  author: string,
  writes: readonly CommentWrite[],
): Promise<Written[]> =>
  inTurn(jobDir, async () => {
    const opened = writes.flatMap((write) =>
      write.kind === 'open' ? [ write.board ] : [],
    );
    if (opened.length > 0) {
      const { boards } = await readCanvas(await boardsOf(jobDir));
      const stranger = opened.find((board) => !Object.hasOwn(boards, board));
      if (stranger !== undefined)
        throw new InputError(`this job has no board ${ stranger }`);
    }

    return writeComments(commentsPath(jobDir), author, writes);
  });

export const claimJobComments = (jobDir: string, author: string) =>
  asAgent(jobDir, author, () => claimComments(commentsPath(jobDir), author));

export const readJobComments = (
  jobDir: string,
  author: string,
  numbers?: readonly number[],
) =>
  asAgent(jobDir, author, () =>
    readComments(commentsPath(jobDir), author, numbers),
  );

/** the comments a handover took, for the `wait` that prints it: whole, as they stand now, and read with that */
export const readHandedOver = async (
  jobDir: string,
  handover: string,
): Promise<HandedOver> => {
  // the round's line wakes a `wait` before the comments' line is down: ask only once that handover is over
  const sent = await inTurn(jobDir, () =>
    readHandover(commentsPath(jobDir), handover),
  );
  const { comments } = await (sent && sent.comments.length > 0
    ? readJobComments(jobDir, DESIGNER, sent.comments)
    : { comments: [] });
  const done = new Set(sent?.done);
  const resolved =
    done.size > 0
      ? [ ...(await readLog(commentsPath(jobDir))).comments.values() ].filter(
          ({ number, state }) => done.has(number) && state === 'resolved',
        )
      : [];

  return {
    comments,
    resolved: resolved.map(({ number, words }) => ({
      by:      words.at(-1)?.by ?? '',
      comment: number,
    })),
  };
};

/** inside the turn of the handover itself */
export const sendJobComments = (jobDir: string, handover: string) =>
  sendComments(commentsPath(jobDir), handover);

export const countUnsentComments = async (jobDir: string) =>
  unsentOf((await readLog(commentsPath(jobDir))).comments).length;

const asAgent = async (
  jobDir: string,
  author: string,
  read: () => Promise<{
    broken:   readonly string[];
    comments: readonly Comment[];
    lapsed?:  CommentsRead[ 'lapsed' ];
  }>,
): Promise<CommentsRead> => {
  if (author === DIMA)
    throw new InputError("that is an agent's call: say which agent you are");
  const { broken, comments, lapsed = [] } = await inTurn(jobDir, read);
  const dir = await boardsOf(jobDir);
  const files = [ ...new Set(comments.map(({ board }) => board)) ];
  const boards = await Promise.all(
    files.map(async (file) => {
      const html = await readBoard(join(dir, file)).catch(() => undefined);

      return [ file, html ] as const;
    }),
  );

  return { broken, comments: withPlaces(comments, new Map(boards)), lapsed };
};

/** the comments as the page shows them; one dima took back is not there any more */
export const commentViews = async (
  jobDir: string,
  boards: ReadonlyMap<string, string | undefined>,
) => {
  const { broken, comments } = await readLog(commentsPath(jobDir));
  const views = withPlaces(
    [ ...comments.values() ].filter(({ state }) => state !== 'taken back'),
    boards,
  );

  return { broken, comments: views, unsent: unsentOf(comments).length };
};

/** «moved» is worked out at every read and written nowhere, so an element that comes back has its comment back */
const withPlaces = (
  comments: readonly Comment[],
  boards: ReadonlyMap<string, string | undefined>,
): CommentView[] => {
  const now = Date.now();
  const finders = new Map<string, ReturnType<typeof findInFile>>();

  return comments.map((comment) => {
    const { address, board } = comment;
    const html = boards.get(board);
    if (html === undefined)
      return {
        ...viewOf(comment, now),
        place: { is: 'moved', why: 'its board is gone' },
      };
    const find = finders.get(board) ?? findInFile(html);
    finders.set(board, find);

    return { ...viewOf(comment, now), place: placeOf(find(address)) };
  });
};

const placeOf = (
  found: ReturnType<ReturnType<typeof findInFile>>,
): CommentView[ 'place' ] => {
  if ('moved' in found) return { is: 'moved', why: found.moved };

  return { is: 'element' in found ? 'here' : 'unsure' };
};

const boardsOf = async (jobDir: string) =>
  boardsDirOf(jobDir, await readAsks(jobDir));
