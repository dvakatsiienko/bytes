import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { basename } from 'node:path';

import type {
  Comment,
  CommentLine,
  Comments,
  CommentWrite,
  Written,
} from '../../wire/index.ts';
import {
  addLine,
  askerOf,
  claimOf,
  commentLine,
  DESIGNER,
  DIMA,
  foldComments,
  isAnswerToOther,
  isUnlinked,
  PICTURE_GONE,
  turnOf,
  waitsForSend,
  withTwins,
} from '../../wire/index.ts';
import { appendLines, parseLines } from '../lines/index.ts';
import {
  isSaid,
  isSameWrite,
  nextNumber,
  picturesIn,
  refusalOf,
} from './comment-log.ts';

/** the comments on disk: one file of lines; each call here reads it, decides, and adds lines at most once */

export const readLog = async (path: string) => {
  const text = await readFile(path, 'utf8').catch(
    (error: NodeJS.ErrnoException) => {
      if (error.code === 'ENOENT') return '';
      throw error;
    },
  );
  const { broken, messages } = parseLines(
    [{ name: basename(path), text }],
    commentLine,
  );

  return { broken, comments: foldComments(messages), messages };
};

/** many writes in one call, each taken or refused on its own, in their order */
export const writeComments = async (
  path: string,
  author: string,
  writes: readonly CommentWrite[],
  hasPicture: (name: string) => boolean,
): Promise<Written[]> => {
  const { broken, comments, messages } = await readLog(path);
  const now = new Date();
  const known = new Map(messages.map((line) => [ line.id, line ]));
  const added: CommentLine[] = [];
  const add = (said: CommentLine) => {
    const line = withTwins(comments, said);
    added.push(line);
    known.set(line.id, line);
    addLine(comments, line);
  };

  const written = writes.map((write): Written => {
    const { id } = write;
    const before = known.get(id);
    // tried again after a lost reply: it landed the first time
    if (before)
      return 'comment' in before && isSameWrite(before, write, author)
        ? { comment: before.comment, id }
        : { id, why: `the id ${ id } belongs to something said before` };
    if (author !== DIMA && picturesIn(write).length > 0)
      return { id, why: 'only dima adds pictures' };
    if (author === DIMA && 'asks' in write && write.asks)
      return { id, why: 'only an agent asks for a tick' };
    if (!picturesIn(write).every(hasPicture)) return { id, why: PICTURE_GONE };
    const line = { at: now.toISOString(), author };
    if (write.kind === 'open') {
      const number = nextNumber([ ...messages, ...added ], broken.length);
      add({ ...write, ...line, comment: number });

      return { comment: number, id };
    }
    const comment = comments.get(write.comment);
    if (!comment) return { id, why: `there is no comment #${ write.comment }` };
    if (!isSaid(comment, write, author)) {
      const why = refusalOf(comment, write, author, now.getTime());
      if (why !== undefined) {
        // an agent that had it hears by the refusal that dima took it back; a list or a handover still says so in full
        if (comment.before && comment.readers.includes(author))
          add({
            ...line,
            comments: [ comment.number ],
            id:       randomUUID(),
            kind:     'read',
            stale:    true,
          });

        return { id, why };
      }
      add({ ...write, ...line });
    }

    return { comment: write.comment, id };
  });
  if (added.length > 0) await appendLines(path, added);
  if (!writes.some(({ kind }) => kind === 'open')) return written;
  // another server may have given the same number meanwhile: the file says which is whose
  const { comments: after } = await readLog(path);
  const numbers = new Map(
    [ ...after.values() ].map(({ number, opened }) => [ opened, number ]),
  );

  return written.map((one) =>
    'comment' in one
      ? { ...one, comment: numbers.get(one.id) ?? one.comment }
      : one,
  );
};

/**
 * An agent takes on every comment that waits for one and that no other agent is
 * on, and reads them with that. Its own ones come back too, so a batch that
 * died goes on where it was.
 */
export const claimComments = async (path: string, author: string) => {
  const { broken, comments } = await readLog(path);
  const now = new Date();
  const mine = [ ...comments.values() ].filter((comment) => {
    const claim = claimOf(comment, now.getTime());

    return (
      turnOf(comment) === 'agent' &&
      // his answer to another agent's question is that one's
      !isAnswerToOther(
        { asker: askerOf(comment), words: comment.words },
        author,
      ) &&
      (!claim || claim.by === author)
    );
  });
  const lapsed = mine.flatMap(({ claim, number }) =>
    claim && claim.by !== author ? [{ by: claim.by, comment: number }] : [],
  );
  await tell(path, comments, author, now, mine, [ 'claim', 'read' ]);

  return { broken, comments: mine, lapsed };
};

/**
 * What an agent is shown counts as read from here on, before the words leave,
 * so nothing can be reworded behind its back. Named ones come in any state;
 * with none named, all open ones, and the ones it read that dima took back or
 * resolved since.
 */
export const readComments = async (
  path: string,
  author: string,
  numbers?: readonly number[],
) => {
  const { broken, comments } = await readLog(path);
  const shown = [ ...comments.values() ].filter((comment) =>
    numbers
      ? numbers.includes(comment.number)
      : comment.state === 'open' || comment.behind.includes(author),
  );
  await tell(
    path,
    comments,
    author,
    new Date(),
    shown.filter(
      ({ behind, readers }) =>
        !readers.includes(author) || behind.includes(author),
    ),
    [ 'read' ],
  );

  return { broken, comments: shown };
};

/** all dima said since the last handover goes with this one, and on a canvas what he drew; with nothing new there is none */
export const sendComments = async (
  path: string,
  handover: string,
  drawn?: Extract<CommentLine, { kind: 'sent' }>[ 'drawn' ],
) => {
  const { comments } = await readLog(path);
  const numbers = unsentOf(comments);
  const done = [ ...comments.values() ].flatMap(({ isDoneNews, number }) =>
    isDoneNews ? [ number ] : [],
  );
  if (numbers.length + done.length === 0 && !drawn) return;
  await appendLines(path, [
    withTwins(comments, {
      at:       new Date().toISOString(),
      author:   DIMA,
      comments: numbers,
      done,
      ...(drawn && { drawn }),
      handover,
      id:       randomUUID(),
      kind:     'sent',
    }),
  ]);
};

/** the designer's own words that wait for dima and that no link told of: one link goes out for all of them */
export const linkComments = async (path: string) => {
  const { comments } = await readLog(path);
  const numbers = [ ...comments.values() ]
    .filter(isUnlinked)
    .map(({ number }) => number);
  if (numbers.length > 0)
    await appendLines(path, [
      withTwins(comments, {
        at:       new Date().toISOString(),
        author:   DESIGNER,
        comments: numbers,
        id:       randomUUID(),
        kind:     'linked',
      }),
    ]);

  return numbers;
};

/** all handovers there were, and the ones a `wait` has to print, oldest first: the ones it does not know, and when it starts the ones that none printed */
export const handoversOf = (
  messages: readonly CommentLine[],
  known: readonly string[] | undefined,
) => {
  const done = new Set(
    messages
      .flatMap((line) =>
        line.kind === 'printed' && (!known || line.isOfOldName)
          ? [ line.handover ]
          : [],
      )
      .concat(known ?? []),
  );

  const all = messages.flatMap((line) =>
    line.kind === 'sent' ? [ line.handover ] : [],
  );

  return { all, fresh: all.filter((one) => !done.has(one)) };
};

export const markPrinted = (path: string, author: string, handover: string) =>
  appendLines(path, [
    {
      at:   new Date().toISOString(),
      author,
      handover,
      id:   randomUUID(),
      kind: 'printed',
    } satisfies CommentLine,
  ]);

/** the comments with a word of dima's that the next handover carries */
export const unsentOf = (comments: Comments) =>
  [ ...comments.values() ].flatMap((comment) =>
    waitsForSend({ ...comment, asker: askerOf(comment) })
      ? [ comment.number ]
      : [],
  );

/**
 * What one handover carried, for the agent it goes to: the comments, whole, and
 * the ones others had resolved meanwhile. Where dima said more since, it reads
 * as it did when he sent it: the rest is told with the next one, once. Printed
 * again it is not written down as read: whoever asks may not be that agent.
 */
export const readHandover = async (
  path: string,
  author: string,
  handover: string,
  isAgain = false,
) => {
  const { broken, comments, messages } = await readLog(path);
  const at = messages.findLastIndex(
    (line) => line.kind === 'sent' && line.handover === handover,
  );
  const sent = messages[ at ];
  if (sent?.kind !== 'sent') return { broken, comments: [], done: [] };
  const then = foldComments(messages.slice(0, at + 1));
  const carried = sent.comments.flatMap((number) => comments.get(number) ?? []);
  const isStale = ({ isUnsent, state }: Comment) =>
    isUnsent && state !== 'taken back';
  const now = new Date();
  const isUnread = ({ behind, readers }: Comment) =>
    !readers.includes(author) || behind.includes(author);
  if (!isAgain) {
    await tell(
      path,
      comments,
      author,
      now,
      carried.filter((comment) => !isStale(comment) && isUnread(comment)),
      [ 'read' ],
    );
    await tell(
      path,
      comments,
      author,
      now,
      carried.filter(
        (comment) => isStale(comment) && !comment.readers.includes(author),
      ),
      [ 'read' ],
      true,
    );
  }

  return {
    broken,
    comments: carried.map((comment) =>
      isStale(comment) ? (then.get(comment.number) ?? comment) : comment,
    ),
    done: sent.done.flatMap((number) => comments.get(number) ?? []),
  };
};

const tell = async (
  path: string,
  comments: Comments,
  author: string,
  now: Date,
  about: readonly Comment[],
  kinds: readonly ('claim' | 'read')[],
  isStale = false,
) => {
  if (about.length === 0) return;
  const lines = kinds.map((kind) =>
    withTwins(comments, {
      at:       now.toISOString(),
      author,
      comments: about.map(({ number }) => number),
      id:       randomUUID(),
      kind,
      ...(isStale ? { stale: true as const } : {}),
    }),
  );
  await appendLines(path, lines);

  for (const line of lines) addLine(comments, line);
};
