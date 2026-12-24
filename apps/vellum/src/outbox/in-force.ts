import type {
  AskView,
  CanvasView,
  CommentView,
  JobView,
} from '../../wire/index.ts';
import {
  goesWithSend,
  waitsForSend,
  withAnswer,
  withAskSent,
  withSent,
  withWrite,
} from '../../wire/index.ts';
import type { Outbox, Press } from '@/outbox/outbox.ts';
import { drawnWithEdits } from '@/outbox/parts-in-force.ts';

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
export const jobInForce = (view: JobView, outbox: Presses): JobInForce => {
  const {
    count,
    isSending,
    view: job,
  } = layAll(view, view.unsentComments, outbox);

  return {
    ...withRefusedNotes(job, outbox.presses),
    isSending,
    unsentComments: count,
  };
};

/** the comments of a canvas, and how many wait for a send */
export const commentsInForce = (
  comments: readonly CommentView[],
  unsent: number,
  outbox: Presses,
  home: string,
) => {
  const { count, isSending, view } = layAll(
    { comments: [ ...comments ], name: home },
    unsent,
    outbox,
  );

  return { comments: view.comments, count, isSending };
};

/** a canvas with every edit of his in it */
export const drawnInForce = (
  view: CanvasView,
  outbox: Presses,
  home: string,
): CanvasView => drawnWithEdits(view, inForce(outbox, home));

/** his words on their way are shown apart, as not saved yet */
const layAll = <View extends Laid & { name: string }>(
  view: View,
  unsent: number,
  outbox: Presses,
) => {
  // what the server had of these is in the view, a send too, and nothing says which it knew of
  const landed = lay(
    view,
    inForce({ ...outbox, presses: [] }, view.name),
    false,
  ).view;
  const now = lay(landed, inForce({ ...outbox, landed: [] }, view.name), true);
  const comments = now.view.comments.flatMap((comment, index) => {
    const before = landed.comments[ index ];
    if (comment.state === 'taken back') return [];

    return comment === before || !before
      ? [ comment ]
      : [{ ...comment, words: before.words }];
  });

  return {
    count:     countAfter(view, unsent, now),
    isSending: now.isSent,
    view:      { ...now.view, comments },
  };
};

/** one he took back before is counted by the server and listed nowhere; a send takes it along */
const countAfter = (
  before: Laid,
  unsent: number,
  { isSent, opened, view }: Lay<Laid>,
) =>
  (isSent ? 0 : unsent - before.comments.filter(waitsForSend).length) +
  view.comments.filter(waitsForSend).length +
  opened;

/** what a press that landed leaves in what the page keeps, until the server is read again */
export const landedIn = <View extends Kept>(view: View, press: Press): View => {
  const now = lay<View>(view, [ press ], true);
  const comments = now.view.comments.filter(
    ({ state }) => state !== 'taken back',
  );

  return {
    ...now.view,
    ...('parts' in view
      ? drawnWithEdits({ comments, parts: view.parts }, [ press ])
      : { comments }),
    ...('unsentComments' in view
      ? { unsentComments: countAfter(view, view.unsentComments, now) }
      : {
          unsent: countAfter(view, view.unsent as number, now),
          ...(now.isSent && { unsentDrawn: 0 }),
        }),
  };
};

/** press by press, as the server will do them: a send, or the tick that closes the round, takes all that is ready by then */
const lay = <View extends Laid>(
  view: View,
  presses: readonly Press[],
  hasSends: boolean,
): Lay<View> => {
  // a new comment whose answer was lost may be in the view already
  const known = new Set(view.comments.flatMap(({ fold }) => fold?.said ?? []));
  let now: Lay<View> = { isSent: false, opened: 0, view };

  for (const press of presses.filter(isNewTo(view))) {
    const before = now.view;
    // a new comment has no number until it lands
    const opened =
      press.call === 'comments'
        ? press.body.writes.filter(
            (write) => !('comment' in write || known.has(write.id)),
          ).length
        : 0;
    const comments = before.comments.map((comment) =>
      commentWith(comment, [ press ]),
    );
    now = {
      ...now,
      opened: now.opened + opened,
      view:   withAnswerOf({ ...before, comments }, press),
    };
    if (hasSends && isSend(before, now.view, press))
      now = { isSent: true, opened: 0, view: withSend(now.view, press.at) };
  }

  return now;
};

/** an answer the server told of is in the view already, and so is each one he gave to that question before it */
const isNewTo =
  (view: Laid) => (press: Press, at: number, all: readonly Press[]) => {
    if (press.call !== 'answer' && press.call !== 'reopen') return true;
    const said = view.asks?.find(({ id }) => id === press.body.id)?.said ?? [];

    return !all
      .slice(at)
      .some(
        (one) =>
          (one.call === 'answer' || one.call === 'reopen') &&
          one.body.id === press.body.id &&
          said.includes(one.id),
      );
  };

/** the same rule as the server's `handOverIfLast` */
const isSend = (before: Laid, after: Laid, press: Press) => {
  if (press.call === 'send') return true;
  if (press.call !== 'answer' || !after.asks) return false;
  const { id, isReady, isRoundKept, sendNow } = press.body;
  // a pick that brings back what the designer has is no tick
  if (!isReady) return false;
  const [ was, is ] = [ before, after ].map(({ asks }) =>
    asks?.find((ask) => ask.id === id),
  );
  if (!is || is.state === 'open' || is.isMoved) return false;
  if (was?.state !== 'open' && isAsBefore(is.answer, was?.answer) && !sendNow)
    return false;
  const live = after.asks.filter(
    ({ isMoved, state }) => !isMoved && state !== 'cleared',
  );
  if (isRoundKept || live.some(({ state }) => state === 'open'))
    return sendNow === true;

  return (
    (after.unsentFromBefore ?? 0) > 0 ||
    live.some(({ stand }) => goesWithSend(stand))
  );
};

/** a tick on what is ticked already: the server writes no line of it, and hands nothing over */
const isAsBefore = (now: AskView[ 'answer' ], before: AskView[ 'answer' ]) =>
  now?.picked === before?.picked &&
  now?.youDecide === before?.youDecide &&
  now?.notes.map(({ id }) => id).join() ===
    before?.notes.map(({ id }) => id).join();

const withSend = <View extends Laid>(view: View, at: string): View => ({
  ...view,
  comments: view.comments.map((comment) => withSent(comment, at)),
  ...(view.asks
    ? {
        asks:             view.asks.map((ask) => (ask.isMoved ? ask : withAskSent(ask))),
        unsent:           [],
        unsentFromBefore: 0,
      }
    : {}),
});

const withAnswerOf = <View extends Laid>(view: View, press: Press): View => {
  if ((press.call !== 'answer' && press.call !== 'reopen') || !view.asks)
    return view;
  const { id } = press.body;
  const asks = view.asks.map((ask) =>
    ask.id === id
      ? withAnswer(
          ask,
          press.call === 'reopen' ? 'reopen' : press,
          view.boards?.some(({ file }) => file === ask.board) ?? true,
        )
      : ask,
  );

  return {
    ...view,
    asks,
    unsent: asks.flatMap((ask) =>
      !ask.isMoved && goesWithSend(ask.stand) ? [ ask.id ] : [],
    ),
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

/** a job with his presses in it; `isSending`: a send of his is among them, and the server has not said that it took it */
export type JobInForce = JobView & { isSending: boolean };

type Presses = Pick<Outbox, 'landed' | 'presses'>;
type Kept = Pick<JobView, 'comments'> &
  (
    | Pick<JobView, 'asks' | 'boards' | 'unsent' | 'unsentComments'>
    | Pick<CanvasView, 'parts' | 'unsent'>
  );

/** a job, or a canvas, which has no questions */
interface Laid {
  asks?:             AskView[];
  boards?:           JobView[ 'boards' ];
  comments:          CommentView[];
  unsent?:           number | string[];
  /** answers of an earlier round that the next send takes too */
  unsentFromBefore?: number;
}

interface Lay<View> {
  isSent: boolean;
  /** new comments that no send took */
  opened: number;
  view:   View;
}
