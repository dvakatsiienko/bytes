import type {
  CanvasWrite,
  CommentView,
  CommentWrite,
} from '../../wire/index.ts';
import { forgetRefusals, isPutOff } from '@/comments/adding.ts';
import type { Draft } from '@/comments/drafts.ts';
import {
  calledIn,
  draftOf,
  dropDraft,
  isEmpty,
  lineName,
  settleDraft,
} from '@/comments/drafts.ts';
import { PICTURE_ALONE } from '@/comments/spoken.ts';
import {
  addPress,
  isPressed,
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
  const saveNow = (name: string, kind?: Draft[ 'kind' ], saw?: number) => {
    const typed = draftOf(name);
    if (!typed) return false;
    forgetRefusals(name);
    if (isEmpty(typed)) {
      dropDraft(name);

      return false;
    }
    const draft = { ...typed, kind: kind ?? typed.kind };
    if (!isPressed(draft.key))
      write(saidOf(draft), [ writeOf(draft, saw) ], false, () =>
        settleDraft(name, draft),
      );

    return true;
  };
  /** the same, once every picture on its way into the line is there */
  const saveLine = (name: string, kind?: Draft[ 'kind' ]) =>
    isPutOff(name, { do: () => saveNow(name, kind) }) || saveNow(name, kind);

  /** words typed already go with it, as its last ones */
  const resolve = (number: number, saw: number) => {
    const name = lineName(job, 'reply', number);
    const end = () => {
      if (!saveNow(name, 'resolve', saw))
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
    isAnswered: (number: number) =>
      writes.some(
        (one) =>
          (one.kind === 'reply' || one.kind === 'resolve') &&
          one.comment === number,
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
    resolve,
    saveLine,
    /** his words under a comment that the server does not have */
    unsavedWordsOf: (number: number) =>
      unsavedOf(outbox, job).flatMap((press) =>
        press.call === 'comments'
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

/** how much agents have said on it, as he sees it: the server asks him again when it is more */
export const sawOf = ({ words }: CommentView) =>
  words.filter(({ by }) => by !== 'dima').length;

const writeOf = (
  { key, kind, pictures, text: typed, to }: Draft,
  saw: number | undefined,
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
    : { ...about, kind: kind === 'open' ? 'reply' : kind };
};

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
