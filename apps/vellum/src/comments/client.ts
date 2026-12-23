import type {
  CanvasWrite,
  CommentView,
  CommentWrite,
} from '../../wire/index.ts';
import { wordsOfMark } from '../../wire/index.ts';
import { forgetRefusals, isPutOff } from '@/comments/adding.ts';
import type { Draft } from '@/comments/drafts.ts';
import {
  calledIn,
  draftOf,
  dropDraft,
  isEmpty,
  isTypedHere,
  lineName,
  settleDraft,
} from '@/comments/drafts.ts';
import { PICTURE_ALONE } from '@/comments/spoken.ts';
import {
  addPress,
  isPressed,
  isStopped,
  outboxNow,
  pressSend,
  throwAwayStopped,
  unsavedOf,
  useOutbox,
} from '@/outbox';
import { offerUndo } from '@/undo';

/**
 * What dima says about comments. A line that is left more than once, by its
 * press, its blur and its end, says its words once: they are the outbox's from
 * the first on.
 */
export const useWriteComment = (job: string) => {
  const outbox = useOutbox();
  const write = (
    says: string,
    writes: (CanvasWrite | CommentWrite)[],
    isQuiet = false,
    onKept?: () => void,
  ) => {
    const words = writes.flatMap((one) =>
      'text' in one && one.text !== '' ? [ one.text ] : [],
    );
    addPress(
      {
        body: { by: 'dima', writes },
        call: 'comments',
        id:   writes[ 0 ]?.id ?? crypto.randomUUID(),
        job,
        says,
        text: words.length > 0 ? words.join('\n') : undefined,
        ...(isQuiet ? { isQuiet } : {}),
      },
      onKept,
    );
  };

  /** the words of a line, once it is left; false for an empty one, which says nothing */
  const saveNow = (name: string, kind?: Draft[ 'kind' ], ends: Ending = {}) => {
    const typed = draftOf(name);
    if (!typed) return false;
    forgetRefusals(name);
    if (isEmpty(typed)) {
      dropDraft(name);

      return false;
    }
    // refused, and still in the line for want of room: with a tick or a resolve they are said anew
    const isAnew =
      (ends.mark !== undefined || kind === 'resolve') &&
      outboxNow().presses.some(
        (press) => press.id === typed.key && isStopped(press),
      );
    const draft = {
      ...typed,
      key:  isAnew ? crypto.randomUUID() : typed.key,
      kind: kind ?? typed.kind,
    };
    // left in the line for want of room: they went before, and the tick or the resolve goes alone
    if (isPressed(draft.key) && (ends.mark || kind === 'resolve')) return false;
    if (!isPressed(draft.key))
      write(
        ends.mark ? markSaid(ends.mark, draft) : saidOf(draft),
        [ writeOf(draft, ends) ],
        false,
        () => settleDraft(name, typed),
      );

    return true;
  };
  /** the same, once every picture on its way into the line is there */
  const saveLine = (name: string, kind?: Draft[ 'kind' ]) =>
    isPutOff(name, { do: () => saveNow(name, kind) }) || saveNow(name, kind);

  /** he only left the line: words another tab typed are still under his hands there, or nobody's */
  const saveTyped = (name: string, kind?: Draft[ 'kind' ]) =>
    isTypedHere(name) && saveLine(name, kind);

  /** words typed already go with it, as its last ones */
  const resolve = (number: number, saw: number) => {
    const name = lineName(job, 'reply', number);
    const end = () => {
      if (!saveNow(name, 'resolve', { saw }))
        write(`resolve #${ number }`, [
          {
            comment: number,
            id:      crypto.randomUUID(),
            kind:    'resolve',
            saw,
            text:    '',
          },
        ]);
    };
    if (!isPutOff(name, { do: end, isEnd: true })) end();
  };

  /** his answer to one that asks: words typed already go with it, and a hold hands it over at once */
  const mark = (comment: CommentView, is: Mark, sendNow = false) => {
    const { number } = comment;
    const name = lineName(job, 'reply', number);
    const saw = sawOf(comment);
    const end = () => {
      // taking it back leaves the line as it is
      if (is === 'off' || !saveNow(name, 'reply', { mark: is, saw })) {
        const id = crypto.randomUUID();
        addPress({
          body: {
            by:     'dima',
            writes: [
              {
                comment: number,
                id,
                kind:    'reply',
                mark:    is,
                saw,
                text:    wordsOfMark(is, comment.asks?.pick),
              },
            ],
          },
          call: 'comments',
          id,
          job,
          says: markSaid(is, { to: { comment: number } }),
        });
      }
      if (sendNow) pressSend(job, 'send what was ready', true);
    };
    if (!isPutOff(name, { do: end, isEnd: true })) end();
  };

  const takeBack = (comment: CommentView) => {
    const { number } = comment;
    const id = crypto.randomUUID();
    write(`take back #${ number }`, [
      { comment: number, id, kind: 'remove', saw: sawOf(comment) },
    ]);
    offerUndo(`#${ number } is taken back`, () => {
      // refused, it never went
      if (!throwAwayStopped(id))
        write(`#${ number } is wanted again`, [
          { comment: number, id: crypto.randomUUID(), kind: 'restore' },
        ]);
    });
  };

  const writes = outbox.presses.flatMap((press) =>
    press.call === 'comments' && press.job === job && !press.refused
      ? press.body.writes
      : [],
  );

  return {
    asksOf:   (comment: CommentView) => asksNow(outbox, job, comment),
    /** a resolve, a reopen or a take back of it is on its way: a second press would be refused */
    isActing: (number: number) =>
      writes.some(
        (one) =>
          (one.kind === 'resolve' ||
            one.kind === 'reopen' ||
            one.kind === 'remove') &&
          one.comment === number,
      ),
    /** his answer to it, or its end, is on its way: it waits for him no more */
    isAnswered: (comment: CommentView) =>
      (asksNow(outboxNow(), job, comment)?.is ?? 'open') !== 'open' ||
      writes.some(
        (one) =>
          (one.kind === 'resolve' || (one.kind === 'reply' && !comment.asks)) &&
          one.comment === comment.number,
      ),
    /** something he pressed on it did not reach the server */
    isUnsaved: (number: number) =>
      unsavedOf(outbox, job).some(
        (press) =>
          press.call === 'comments' &&
          press.body.writes.some(
            (one) =>
              'comment' in one &&
              one.kind !== 'looked' &&
              one.comment === number,
          ),
      ),
    mark,
    resolve,
    saveLine,
    saveTyped,
    /** his words under a comment that the server does not have */
    unsavedWordsOf: (number: number) =>
      unsavedOf(outbox, job).flatMap((press) =>
        // a bare tick or a taking back has words an older build reads, and he typed none of them
        press.call === 'comments' && press.text !== undefined
          ? press.body.writes.flatMap((one) =>
              'comment' in one &&
              one.comment === number &&
              'text' in one &&
              one.text !== ''
                ? [
                    {
                      id:       one.id,
                      pictures: ('pictures' in one && one.pictures) || [],
                      text:     one.text,
                    },
                  ]
                : [],
            )
          : [],
      ),
    takeBack,
    write,
  };
};

/** what he answered on one that asks, his presses on their way included: a key can come before the page has drawn the one before it */
export const asksNow = (
  { landed, presses }: ReturnType<typeof outboxNow>,
  job: string,
  comment: CommentView,
) =>
  comment.asks &&
  [ ...landed, ...presses ]
    .flatMap((press) =>
      press.call === 'comments' && press.job === job && !isStopped(press)
        ? press.body.writes
        : [],
    )
    .reduce(
      (now, one) =>
        one.kind === 'reply' &&
        one.comment === comment.number &&
        // pressed on the question before this one, it will be refused
        (one.saw ?? Number.POSITIVE_INFINITY) >= sawOf(comment)
          ? { ...now, is: MARKED[ one.mark ?? 'off' ] }
          : now,
      comment.asks,
    );
const MARKED = { off: 'open', replay: 'replay', tick: 'ticked' } as const;

/** how much agents have said on it, as he sees it: the server asks him again when it is more */
export const sawOf = ({ words }: CommentView) =>
  words.filter(({ by }) => by !== 'dima').length;

const writeOf = (
  { key, kind, pictures, text: typed, to }: Draft,
  { mark, saw }: Ending,
): CanvasWrite | CommentWrite => {
  // an older build reads a comment with no words as a broken line
  const text = typed.trim() === '' && pictures?.length ? PICTURE_ALONE : typed;
  const said = { ...(pictures ? { pictures: [ ...pictures ] } : {}), text };
  if ('spot' in to)
    return {
      drawing: to.drawing,
      id:      key,
      kind:    'open',
      spot:    to.spot,
      ...said,
    };
  if (!('comment' in to))
    return {
      address: to.address,
      board:   to.board,
      id:      key,
      kind:    'open',
      ...said,
    };
  const about = { comment: to.comment, id: key, ...said };

  return kind === 'resolve'
    ? { ...about, kind, saw }
    : {
        ...about,
        kind: kind === 'open' ? 'reply' : kind,
        ...(mark ? { mark, saw } : {}),
      };
};

const markSaid = (is: Mark, { to }: Pick<Draft, 'to'>) =>
  `${ { off: 'take the answer back on', replay: 'another round on', tick: 'tick' }[ is ] } ${ calledIn(to) }`;

type Mark = 'off' | 'replay' | 'tick';

/** what goes with the words of a line, when he does more than leave it */
interface Ending {
  mark?: Mark;
  saw?:  number;
}

const saidOf = ({ kind, to }: Draft) => {
  if (!('comment' in to)) return `a comment on ${ calledIn(to) }`;
  const what = {
    open:    'an answer to',
    reply:   'an answer to',
    resolve: 'resolve',
    reword:  'new words for',
  }[ kind ];

  return `${ what } ${ calledIn(to) }`;
};
