import type {
  BlueprintView,
  CommentView,
  DecisionView,
  DesignView,
} from '../../wire/index.ts';
import {
  goesWithSend,
  isSameDecision,
  waitsForSend,
  withAnswer,
  withDecisionSent,
  withSent,
  withWrite,
} from '../../wire/index.ts';
import type { Numbered } from '@/http';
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

/** the presses that count: gone and not in the read with that number yet, then on their way; one that is stopped changed nothing */
export const inForce = (
  { gone, presses }: Presses,
  design: string,
  asked = 0,
): Press[] => [
  ...gone.flatMap(({ at, press }) =>
    press.design === design && at > asked ? [ press ] : [],
  ),
  ...presses.filter((press) => press.design === design && !isStopped(press)),
];

/** the design as it stands with all he pressed */
export const designInForce = (
  { asked, ...told }: Numbered<DesignView>,
  outbox: Presses,
): DesignInForce => {
  const {
    count,
    isSending,
    view: design,
  } = layAll(told, asked, told.unsentComments, outbox);

  return {
    ...withRefusedNotes(design, outbox.presses),
    isSending,
    unsentComments: count,
  };
};

/** the comments of a blueprint, and how many wait for a send */
export const commentsInForce = (
  { asked, comments, sends, unsent }: Numbered<BlueprintView>,
  outbox: Presses,
  home: string,
) => {
  const { count, isSent, view } = layAll(
    { comments: [ ...comments ], name: home, sends },
    asked,
    unsent,
    outbox,
  );

  return { comments: view.comments, count, isSent };
};

/** a blueprint with every edit of his in it */
export const drawnInForce = <View extends Numbered<BlueprintView>>(
  view: View,
  outbox: Presses,
  home: string,
): View => drawnWithEdits(view, inForce(outbox, home, view.asked));

/** his words on their way are shown apart, as not saved yet */
const layAll = <View extends Laid & { name: string }>(
  view: View,
  asked: number,
  unsent: number,
  outbox: Presses,
) => {
  const landed = lay(
    view,
    inForce({ ...outbox, presses: [] }, view.name, asked),
  );
  const now = lay(landed.view, inForce({ ...outbox, gone: [] }, view.name));
  const comments = now.view.comments.flatMap((comment, index) => {
    const before = landed.view.comments[ index ];
    if (comment.state === 'taken back') return [];

    return comment === before || !before
      ? [ comment ]
      : [{ ...comment, words: before.words }];
  });
  const isSent = landed.isSent || now.isSent;

  return {
    // one he took back before is counted by the server and listed nowhere; a send takes it along
    count:
      (isSent ? 0 : unsent - view.comments.filter(waitsForSend).length) +
      now.view.comments.filter(waitsForSend).length +
      (now.isSent ? 0 : landed.opened) +
      now.opened,
    /** a send of his is among them, and the server has not said yet that it took it */
    isSending: now.isSent,
    /** or it has, and the view is from before that */
    isSent,
    view:      { ...now.view, comments },
  };
};

/** press by press, as the server will do them: a wake takes all that is ticked by then */
const lay = <View extends Laid>(
  view: View,
  presses: readonly Press[],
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
    if (isSend(now.view, press))
      now = { isSent: true, opened: 0, view: withSend(now.view, press.at) };
  }

  return now;
};

/** an answer the server told of is in the view already, and so is each one he gave to that question before it; a send, once anything he did after it is */
const isNewTo =
  (view: Laid) => (press: Press, at: number, all: readonly Press[]) => {
    if (press.call === 'send') return !all.slice(at).some(isToldIn(view));
    if (press.call !== 'answer' && press.call !== 'reopen') return true;

    return !all
      .slice(at)
      .some(
        (one) =>
          (one.call === 'answer' || one.call === 'reopen') &&
          isSameDecision(one.body.id, press.body.id) &&
          isToldIn(view)(one),
      );
  };

/** the server names it. A design's sends stand with its answers, and its comments are read apart from them */
const isToldIn =
  ({ decisions, comments, sends }: Laid) =>
  (press: Press) => {
    switch (press.call) {
      case 'send':
        return sends?.includes(press.id) === true;
      case 'answer':
      case 'reopen':
        return (
          decisions
            ?.find(({ id }) => isSameDecision(id, press.body.id))
            ?.said?.includes(press.id) === true
        );
      case 'comments':
        return (
          !decisions &&
          press.body.writes.some(({ id }) =>
            comments.some(({ fold }) => fold?.said.includes(id)),
          )
        );
      case 'edit':
        return false;
      default:
        press satisfies never;

        return false;
    }
  };

/** where the decision of a press stands now, found as the server finds it: by its number, and by its question where the press says one */
export const placeOfDecision = (
  decisions: readonly Pick<DecisionView, 'id' | 'isMoved' | 'question'>[],
  pressed: { id: string; question?: string | undefined },
) => {
  const decision = decisions.find(
    (one) =>
      isSameDecision(one.id, pressed.id) &&
      (pressed.question === undefined || pressed.question === one.question),
  );
  if (!decision) return 'gone';

  return decision.isMoved ? 'moved' : 'here';
};

/** the same rule as the server's: a tick alone wakes nobody */
const isSend = (after: Laid, press: Press) => {
  if (press.call === 'send') return true;
  if (press.call !== 'answer') return false;
  const { id, isReady, sendNow } = press.body;
  const decision = after.decisions?.find((one) => isSameDecision(one.id, id));

  return Boolean(
    isReady &&
    sendNow &&
    decision &&
    decision.state !== 'open' &&
    !decision.isMoved,
  );
};

const withSend = <View extends Laid>(view: View, at: string): View => ({
  ...view,
  comments: view.comments.map((comment) => withSent(comment, at)),
  ...(view.decisions
    ? {
        decisions: view.decisions.map((decision) =>
          decision.isMoved ? decision : withDecisionSent(decision),
        ),
        unsent:           [],
        unsentFromBefore: 0,
      }
    : {}),
});

const withAnswerOf = <View extends Laid>(view: View, press: Press): View => {
  if ((press.call !== 'answer' && press.call !== 'reopen') || !view.decisions)
    return view;
  const { id } = press.body;
  const decisions = view.decisions.map((decision) =>
    isSameDecision(decision.id, id)
      ? withAnswer(
          decision,
          press.call === 'reopen' ? 'reopen' : press,
          view.screens?.some(({ file }) => file === decision.screen) ?? true,
        )
      : decision,
  );

  return {
    ...view,
    decisions,
    unsent: decisions.flatMap((decision) =>
      !decision.isMoved && goesWithSend(decision) ? [ decision.id ] : [],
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
const withRefusedNotes = (
  design: DesignView,
  presses: readonly Press[],
): DesignView => {
  const refused = presses.flatMap((press) =>
    press.design === design.name &&
    press.call === 'answer' &&
    isStopped(press) &&
    press.body.note.trim() !== ''
      ? [ press ]
      : [],
  );
  if (refused.length === 0) return design;

  return {
    ...design,
    decisions: design.decisions.map((decision) => {
      const own = refused.filter(
        ({ body }) =>
          isSameDecision(body.id, decision.id) &&
          body.question === decision.question,
      );
      if (own.length === 0) return decision;
      const answer = decision.answer ?? {
        notes:     [],
        pick:      null,
        picked:    null,
        youDecide: false,
      };

      return {
        ...decision,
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

/** a design with his presses in it; `isSending`: a send of his is among them, and the server has not said that it took it */
export type DesignInForce = DesignView & { isSending: boolean };

type Presses = Pick<Outbox, 'gone' | 'presses'>;

/** a design, or a blueprint, which has no questions */
interface Laid {
  decisions?:        DecisionView[];
  screens?:          DesignView[ 'screens' ];
  comments:          CommentView[];
  sends?:            readonly string[] | undefined;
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
