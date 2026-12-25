import { join } from 'node:path';

import type {
  Address,
  AskedWrite,
  Comment,
  CommentsRead,
  CommentView,
  CommentWrite,
  HandedOver,
  Part,
  Written,
} from '../../wire/index.ts';
import {
  addressOf,
  DESIGNER,
  DIMA,
  hasWords,
  partsIn,
  signsOf,
  viewOf,
} from '../../wire/index.ts';
import {
  claimComments,
  commentPictureIn,
  doneBy,
  linkComments,
  openCommentPictures,
  readComments,
  readHandover,
  readLog,
  sendComments,
  unsentOf,
  writeComments,
} from '../comments/index.ts';
import { InputError } from '../errors.ts';
import { inJobs } from '../inside.ts';
import { addressOfPin, findInFile } from '../numbers/index.ts';
import { readAsks } from './asks-file.ts';
import { boardsDirOf, readBoard, readCanvas } from './boards.ts';
import { inTurn } from './in-turn.ts';
import { repliesDir } from './log-file.ts';

/** a job's comments: one file beside its rounds, since an open comment outlives a round and no clear takes it */
const commentsPath = (jobDir: string) =>
  inJobs(jobDir, join(jobDir, repliesDir, 'comments.jsonl'));

export const jobPictures = (jobDir: string) =>
  openCommentPictures((name) =>
    inJobs(jobDir, commentPictureIn(join(jobDir, repliesDir), name)),
  );

/** what dima or an agent says in one call; a comment can only be opened on a board of this job */
export const writeJobComments = (
  jobDir: string,
  author: string,
  writes: readonly AskedWrite[],
): Promise<Written[]> =>
  inTurn(jobDir, async () => {
    const { messages } = await readLog(commentsPath(jobDir));
    // one that landed keeps its address: its board may be gone since
    const landed = new Map(
      messages.flatMap((line) =>
        line.kind === 'open' ? [ [ line.id, line.address ] as const ] : [],
      ),
    );
    const opened = writes.flatMap((write) =>
      'board' in write && !landed.has(write.id) ? [ write.board ] : [],
    );
    if (opened.length > 0) {
      const { boards } = await readCanvas(jobDir, await boardsOf(jobDir));
      const stranger = opened.find((board) => !Object.hasOwn(boards, board));
      if (stranger !== undefined)
        throw new InputError(`this job has no board ${ stranger }`);
    }

    return writeComments(
      commentsPath(jobDir),
      author,
      await Promise.all(
        writes.map((write) => withAddress(jobDir, write, landed.get(write.id))),
      ),
      jobPictures(jobDir).has,
    );
  });

const withAddress = async (
  jobDir: string,
  write: AskedWrite,
  landed: Address | undefined,
): Promise<CommentWrite> => {
  if (write.kind !== 'open at pin') return write;
  const { ask, board, id, pin, text } = write;
  if (landed) return { address: landed, ask, board, id, kind: 'open', text };
  const html = await readBoard(
    jobDir,
    join(await boardsOf(jobDir), board),
  ).catch((error: NodeJS.ErrnoException) => {
    if (error.code !== 'ENOENT') throw error;
    throw new InputError(`${ board } has no file right now`);
  });
  const address = addressOfPin(html, pin);
  if (!address) throw new InputError(`there is nothing on ${ board }`);

  return { address, ask, board, id, kind: 'open', text };
};

export const claimJobComments = (
  jobDir: string,
  author: string,
): Promise<CommentsRead> =>
  asAgent(jobDir, author, () => claimComments(commentsPath(jobDir), author));

export const readJobComments = (
  jobDir: string,
  author: string,
  numbers?: readonly number[],
): Promise<CommentsRead> =>
  asAgent(jobDir, author, async () => ({
    ...(await readComments(commentsPath(jobDir), author, numbers)),
    lapsed: [],
  }));

/** the comments a handover took, for the `wait` that prints it, and read with that */
export const readHandedOver = async (
  jobDir: string,
  handover: string,
  isAgain = false,
): Promise<HandedOver> => {
  // in its turn, since the round's line wakes a `wait` before the comments' line is down
  const { comments, done } = await asAgent(jobDir, DESIGNER, () =>
    readHandover(commentsPath(jobDir), DESIGNER, handover, isAgain),
  );

  return {
    answered: doneBy(done, 'open').filter(({ by }) => by !== DIMA),
    comments,
    resolved: doneBy(done, 'resolved'),
  };
};

/** inside the turn of the handover itself */
export const sendJobComments = (jobDir: string, handover: string) =>
  sendComments(commentsPath(jobDir), handover);

/** inside the turn of the round that is announced */
export const linkJobComments = (jobDir: string) =>
  linkComments(commentsPath(jobDir));

export const countUnsentComments = async (jobDir: string) =>
  unsentOf((await readLog(commentsPath(jobDir))).comments).length;

const asAgent = async <Read extends AgentRead>(
  jobDir: string,
  author: string,
  read: () => Promise<Read>,
) => {
  if (author === DIMA)
    throw new InputError("that is an agent's call: say which agent you are");
  const found = await inTurn(jobDir, read);
  const { comments } = found;
  const dir = await boardsOf(jobDir);
  const files = [ ...new Set(comments.map(({ board }) => board)) ];
  const boards = await Promise.all(
    files.map(async (file) => {
      const html = await readBoard(jobDir, join(dir, file)).catch(
        () => undefined,
      );

      return [ file, html ] as const;
    }),
  );

  return {
    ...found,
    comments: jobPictures(jobDir).inPaths(
      withPlaces(comments, new Map(boards)),
    ),
  };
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

    const found = find(address);
    const view = { ...viewOf(comment, now), place: placeOf(found) };
    if (!('element' in found)) return view;
    const { label } = signsOf(found.element);
    // a picture or a sign has a label for its words
    const isRelabelled =
      address.label !== '' &&
      label !== address.label &&
      // its words tell it with no label too
      (label !== '' || !hasWords(found.element)) &&
      !label.includes('{{');
    if (!saysAnother(found.element, address))
      return isRelabelled
        ? { ...view, saidThen: address.label, saysNow: label }
        : view;
    const today = addressOf(found.element);
    const saidThen = address.spoken ?? address.text;
    const saysNow = today.spoken ?? today.text;

    // it may have other gaps between its parts alone
    return saidThen === saysNow ? view : { ...view, saidThen, saysNow };
  });
};

/** a template's words are drawn later, so the file can't tell what such an element says today */
const saysAnother = (element: Part, address: Address) => {
  const { text } = signsOf(element);

  return (
    text !== address.text &&
    !text.includes('{{') &&
    !partsIn(element).some(({ tag }) => /^(?:sc|dc|x)-/u.test(tag))
  );
};

const placeOf = (
  found: ReturnType<ReturnType<typeof findInFile>>,
): CommentView[ 'place' ] => {
  if ('moved' in found) return { is: 'moved', why: found.moved };

  return { is: 'element' in found ? 'here' : 'unsure' };
};

const boardsOf = async (jobDir: string) =>
  boardsDirOf(jobDir, await readAsks(jobDir));

interface AgentRead {
  broken:   readonly string[];
  comments: readonly Comment[];
}
