import type { CommentView, JobView } from '../../wire/index.ts';
import {
  goesWithSend,
  waitsForSend,
  withAnswer,
  withWrite,
} from '../../wire/index.ts';
import type { Outbox, Press } from '@/outbox/outbox.ts';

/**
 * What he pressed since the server told how things stand, laid over it by the
 * server's own rules: questions, comments and counts read the same presses.
 */

export const isStopped = ({
  behind,
  refused,
}: Pick<Press, 'behind' | 'refused'>) =>
  behind !== undefined || refused !== undefined;

/** the presses that count: landed and not read back yet, then on their way; one that is stopped changed nothing */
export const inForce = (
  { landed, presses }: Pick<Outbox, 'landed' | 'presses'>,
  job: string,
) =>
  [ ...landed, ...presses ].filter(
    (press) => press.job === job && !isStopped(press),
  );

/** the job as it stands with all he pressed */
export const jobInForce = (view: JobView, outbox: Presses) => {
  const { comments, count } = commentsInForce(
    view.comments,
    view.unsentComments,
    outbox,
    view.name,
  );
  const job = answersInForce(view, inForce(outbox, view.name));

  return {
    ...withRefusedNotes(job, outbox.presses),
    comments,
    unsentComments: count,
  };
};

/** the comments of a job or a canvas, and how many wait for a send. His words on their way are shown apart, as not saved yet */
export const commentsInForce = (
  comments: readonly CommentView[],
  unsent: number,
  outbox: Presses,
  home: string,
) => {
  const laid = comments.map((comment) => {
    const landed = commentWith(
      comment,
      inForce({ ...outbox, presses: [] }, home),
    );
    const now = commentWith(landed, inForce({ ...outbox, landed: [] }, home));

    return now === landed ? now : { ...now, words: landed.words };
  });
  const isGone = ({ state }: CommentView) => state === 'taken back';
  const known = new Set(comments.flatMap(({ fold }) => fold?.said ?? []));
  // a new comment has no number until it lands
  const opened = inForce(outbox, home)
    .flatMap((press) => (press.call === 'comments' ? press.body.writes : []))
    .filter((write) => !('comment' in write || known.has(write.id)));

  return {
    comments: laid.filter((comment) => !isGone(comment)),
    count:
      // one he took back before is counted there and listed nowhere
      unsent -
      comments.filter(waitsForSend).length +
      laid.filter(waitsForSend).length +
      opened.length,
  };
};

/** what a press that landed leaves in what the page keeps, until the server is read again */
export const landedIn = <View extends Kept>(view: View, press: Press): View => {
  const landed = [ press ];
  const before = view.comments;
  const comments = before.map((comment) => commentWith(comment, landed));
  const change =
    comments.filter(waitsForSend).length - before.filter(waitsForSend).length;
  const rest = {
    comments: comments.filter(({ state }) => state !== 'taken back'),
    ...('unsentComments' in view
      ? { unsentComments: view.unsentComments + change }
      : { unsent: (view.unsent as number) + change }),
  };

  return {
    ...view,
    ...('asks' in view ? answersInForce(view, landed) : {}),
    ...rest,
  };
};

/** one comment this very moment: a key can come before the page has drawn the press before it */
export const commentWith = (comment: CommentView, presses: readonly Press[]) =>
  presses.reduce(
    (now, press) =>
      press.call === 'comments'
        ? press.body.writes.reduce(
            (one, write) =>
              'comment' in write && write.comment === one.number
                ? withWrite(one, write, press.at)
                : one,
            now,
          )
        : now,
    comment,
  );

const answersInForce = <
  View extends Pick<JobView, 'asks' | 'boards' | 'unsent'>,
>(
  view: View,
  presses: readonly Press[],
): View =>
  presses.reduce((job, press) => {
    if (press.call !== 'answer' && press.call !== 'reopen') return job;
    const { id } = press.body;
    const asks = job.asks.map((ask) =>
      ask.id === id
        ? press.call === 'reopen'
          ? {
              ...withAnswer(ask, 'reopen'),
              // applied, it did without its board; open again it can't
              isMoved:
                ask.isMoved ||
                !job.boards.some(({ file }) => file === ask.board),
            }
          : withAnswer(ask, press)
        : ask,
    );
    const goes = asks.some(
      (ask) => ask.id === id && !ask.isMoved && goesWithSend(ask.stand),
    );

    return {
      ...job,
      asks,
      unsent: [
        ...job.unsent.filter((one) => one !== id),
        ...(goes ? [ id ] : []),
      ],
    };
  }, view);

/** words the server refused are still shown where he wrote them; they changed nothing */
const withRefusedNotes = (job: JobView, presses: readonly Press[]): JobView => {
  const refused = presses.flatMap((press) =>
    press.job === job.name &&
    press.call === 'answer' &&
    isStopped(press) &&
    press.body.note.trim() !== ''
      ? [ press ]
      : [],
  );
  if (refused.length === 0) return job;

  return {
    ...job,
    asks: job.asks.map((ask) => {
      const own = refused.filter(
        ({ body }) => body.id === ask.id && body.question === ask.question,
      );
      if (own.length === 0) return ask;
      const answer = ask.answer ?? {
        notes:     [],
        pick:      null,
        picked:    null,
        youDecide: false,
      };

      return {
        ...ask,
        answer: {
          ...answer,
          notes: [
            ...answer.notes,
            ...own
              .filter(({ id }) => answer.notes.every((note) => note.id !== id))
              .map(({ at, body, id }) => ({ at, id, text: body.note })),
          ],
        },
      };
    }),
  };
};

type Presses = Pick<Outbox, 'landed' | 'presses'>;
type Kept = Pick<JobView, 'comments'> &
  (
    | Pick<JobView, 'asks' | 'boards' | 'unsent' | 'unsentComments'>
    | { unsent: number }
  );
