import { Fragment, useEffect, useEffectEvent, useRef, useState } from 'react';
import { Button } from '@ui/kit/components/button';

import type { CommentView } from '../../wire/index.ts';
import { commentPath, commentsPath } from '../../wire/index.ts';
import type { useWriteComment } from '@/comments/client.ts';
import { commentNow, sawOf } from '@/comments/client.ts';
import type { Tie } from '@/comments/comment';
import { Comment } from '@/comments/comment';
import { groupOf, groupsOf, nextNeedsYou } from '@/comments/comment-order.ts';
import type { Placed } from '@/comments/comment-order.ts';
import type { CommentHome, NewPlace } from '@/comments/drafts.ts';
import {
  calledIn,
  draftOf,
  dropDraft,
  focusLine,
  isAsSaid,
  isEmpty,
  isReplyLine,
  lineName,
  replyLine,
  restoreDraft,
  typeLine,
  useDrafts,
} from '@/comments/drafts.ts';
import { agentNames } from '@/comments/spoken.ts';
import { ANY_AGENT, isSent, waitsFor } from '@/comments/standing.ts';
import { Refusals } from '@/comments/word-line';
import { KeyCaps, useKeys, useRowKeys } from '@/keys';
import { handleLinkClick, hasScreenKeys, navigate } from '@/nav';
import { isPressed } from '@/outbox';
import { AddedPictures } from '@/pictures';
import { useJustPressed, useLateWords, wakeForRest } from '@/tick';
import { offerUndo } from '@/undo';
import { LinkedWords } from '@/words';

/**
 * The design's comments, one open at a time: first what waits for his word, then
 * what an agent resolved since he looked, then what waits for an agent.
 */
export const CommentPanel = (props: CommentPanelProps) => {
  const { design, openComment, write } = props;
  const open = design.comments.find(({ number }) => number === openComment);
  const ownLines =
    openComment === undefined
      ? []
      : [
          open
            ? replyLine(design.name, open)
            : lineName(design.name, 'reply', openComment),
          lineName(design.name, 'reword', openComment),
        ];
  const drafts = useDrafts();
  const [ isInLine, setIsInLine ] = useState(false);
  const isTyping = isInLine || ownLines.some((name) => name in drafts);
  // an agent may answer or resolve it at any moment
  const [ placed, setPlaced ] = useState<Placed | undefined>();
  const group = open && groupOf(open, props.withResolved);
  if (
    open &&
    (placed?.number !== open.number || (!isTyping && placed.group !== group))
  )
    setPlaced({ group, number: open.number });
  const groups = groupsOf(
    design.comments,
    props.withResolved,
    isTyping ? placed : undefined,
  );
  const order = [
    ...groups.needsYou,
    ...groups.resolvedNew,
    ...groups.waiting,
    ...groups.resolved,
  ];
  const isListed = open !== undefined && order.includes(open);
  const resolvedCount = design.comments.filter(
    ({ isNew, state }) => state === 'resolved' && !isNew,
  ).length;

  // opened and left: what an agent resolved is no news any more
  const leftRef = useRef(openComment);
  const lookedAt = useEffectEvent((number: number | undefined) => {
    const left = design.comments.find((comment) => comment.number === number);
    if (left?.isNew && !hasScreenKeys())
      write.write(`look at #${ left.number }`, [ lookedOf(left) ], true);
  });
  useEffect(() => {
    const left = leftRef.current;
    leftRef.current = openComment;
    if (left !== openComment) lookedAt(left);
  }, [ openComment ]);
  useEffect(() => () => lookedAt(leftRef.current), []);

  // nobody has read it yet: it opened by itself a moment ago, or an agent said more on it just now
  const { isResting, rest } = useJustPressed();
  const restNow = useEffectEvent(() => rest());
  // a design may open on it by itself
  useEffect(() => restNow(), []);
  const saw = open && sawOf(open);
  const sawRef = useRef({ number: open?.number, saw });
  useEffect(() => {
    const before = sawRef.current;
    sawRef.current = { number: open?.number, saw };
    if (before.number === open?.number && before.saw !== saw) restNow();
  }, [ open?.number, saw ]);
  const lateWords = useLateWords<{ line: string; number: number }>(
    ({ line, number }, words) => {
      const comment = design.comments.find((one) => one.number === number);
      if (comment?.state !== 'open') return false;
      // with no room in the browser a ticked line stays until it lands
      const typed = draftOf(line);
      if (typed && isPressed(typed.key)) dropDraft(line);
      const before = draftOf(line)?.text ?? '';
      typeLine(
        line,
        { design: design.name, kind: 'reply', to: { comment: number } },
        before.trim() === '' ? words : `${ before }\n${ words }`,
      );
      navigate(commentPath(design.name, number));
      focusLine(line);

      return true;
    },
  );
  const openNext = (after: number) => {
    const next = nextNeedsYou(
      design.comments.map((comment) => commentNow(design.name, comment)),
      after,
    );
    if (next === undefined) return;
    rest();
    navigate(commentPath(design.name, next));
  };
  /** false when nothing was answered: he has not read what he pressed on, or resolved it */
  const answerAsk = (
    comment: CommentView,
    is: 'off' | 'replay' | 'tick',
    sendNow: boolean,
  ) => {
    // on its way to be resolved, it asks nothing any more
    if (isResting() || commentNow(design.name, comment).state !== 'open')
      return false;
    const line = replyLine(design.name, comment);
    write.mark(comment, is, sendNow);
    if (is === 'off') return true;
    lateWords({ line, number: comment.number });
    // the same hand must not take it back when no other one opens
    rest();
    openNext(comment.number);

    return true;
  };
  /** Enter on an open one that asks */
  const pressTick = (sendNow: boolean) => {
    if (!open) return;
    const now = commentNow(design.name, open);
    const { asks } = now;
    if (!asks || !isFromPage()) return;
    // words a reload left in the line are not in the answer yet
    const name = replyLine(design.name, open);
    const hasWords = !isEmpty(draftOf(name));
    if (sendNow) {
      if (hasWords || !isSent(now))
        answerAsk(
          open,
          asks.is === 'replay' && !hasWords ? 'replay' : 'tick',
          true,
        );
      else wakeForRest();
    } else if (asks.is !== 'ticked' || hasWords) answerAsk(open, 'tick', false);
    else if (!isSent(now)) answerAsk(open, 'off', false);
  };
  const pressResolve = () => {
    document.querySelector<HTMLElement>('[data-resolve]')?.click();
  };
  const step = (direction: 1 | -1) => {
    const index = order.findIndex(({ number }) => number === openComment);
    const next =
      index === -1
        ? (groups.needsYou[ 0 ] ?? order[ 0 ])
        : order[ (index + direction + order.length) % order.length ];
    if (next) navigate(commentPath(design.name, next.number));
  };
  const asks = open?.asks !== undefined && open.state === 'open';
  useRowKeys(commentsPath(design.name));
  useKeys('comments', {
    does: {
      replay: () => {
        if (isFromPage())
          document.querySelector<HTMLElement>('[data-replay]')?.click();
      },
      resolve: pressResolve,
      step,
      tick:    pressTick,
      write:   () =>
        document
          .querySelector<HTMLTextAreaElement>('[data-line*="/reply/"]')
          ?.focus(),
    },
    is: { open: open && (asks ? 'asks' : 'says') },
  });

  const rowsOf = (comments: readonly CommentView[]) =>
    comments.map((comment) => {
      return (
        <Comment
          key = { comment.number }
          comment = { comment }
          design = { design }
          isMoved = { props.isMoved(comment) }
          isNext = { openComment === undefined && comment === groups.needsYou[ 0 ] }
          isOpen = { comment.number === openComment }
          isUnread = { () => isResting() }
          tie = { props.tie }
          write = { write }
          onDone = { () => openNext(comment.number) }
          onMark = { answerAsk }
          onRest = { () => rest() }
        />
      );
    });

  return (
    <div
      data-list
      className = 'min-h-0 flex-1 scroll-py-3 overflow-y-auto pb-3'
      onBlur = { () => setIsInLine(false) }
      onFocus = { ({ target }) =>
        setIsInLine(target instanceof HTMLTextAreaElement)
      }>
      { design.brokenComments.length > 0 ? (
        <p className = 'px-5.5 pt-3 text-sm text-destructive' role = 'alert'>
          a comment cannot be read: { design.brokenComments.join(', ') }
        </p>
      ) : null }
      <LeftLines
        design = { design }
        write = { write }
        writingNow = { [ props.writingNow, ...ownLines ] }
      />
      { openComment !== undefined && !open ? (
        <p className = 'px-5.5 pt-4 text-sm' role = 'alert'>
          there is no comment { openComment } here; it may be one you took back
        </p>
      ) : null }
      { design.comments.length === 0 ? (
        <p className = 'px-5.5 pt-4 text-sm text-muted-foreground'>
          no comments yet: press <KeyCaps of = 'comment' /> and click what you
          mean
        </p>
      ) : null }
      { /* a link to one that is resolved and looked at: it shows, the others stay away */ }
      { open && !isListed ? <ul>{ rowsOf([ open ]) }</ul> : null }
      { GROUPS.map(({ id, title }) => {
        const comments = groups[ id ];

        return comments.length === 0 ? null : (
          <Fragment key = { id }>
            <div className = 'flex h-10 items-end justify-between px-5.5 pb-1 text-xs text-muted-foreground'>
              <h2 className = 'font-semibold'>
                { id === 'waiting'
                  ? // on a blueprint whoever comes may take what no agent has yet
                    comments.some((one) => waitsFor(one) === ANY_AGENT)
                    ? `for ${ ANY_AGENT }`
                    : `with ${ agentNames(comments.map(waitsFor)) }`
                  : title }{ ' ' }
                <span className = 'tabular-nums'>{ comments.length }</span>
              </h2>
              { id === 'resolvedNew' ? (
                <Button
                  className = '-my-1 -mr-2.5'
                  size = 'sm'
                  variant = 'ghost'
                  onClick = { () =>
                    write.write('mark all read', comments.map(lookedOf))
                  }>
                  mark all read
                </Button>
              ) : null }
            </div>
            <ul aria-label = { title }>{ rowsOf(comments) }</ul>
          </Fragment>
        );
      }) }
      { resolvedCount > 0 ? (
        <Button
          aria-pressed = { props.withResolved }
          className = 'mx-3 mt-2'
          size = 'sm'
          variant = 'ghost'
          onClick = { () => props.onShowResolved(!props.withResolved) }>
          { props.withResolved
            ? 'hide the resolved ones'
            : `show ${ resolvedCount } resolved` }
        </Button>
      ) : null }
    </div>
  );
};

const GROUPS = [
  { id: 'needsYou', title: 'needs you' },
  { id: 'resolvedNew', title: 'new answers' },
  { id: 'waiting', title: 'with an agent' },
  { id: 'resolved', title: 'resolved' },
] as const;

const lookedOf = (comment: CommentView) => ({
  comment: comment.number,
  id:      crypto.randomUUID(),
  kind:    'looked' as const,
  saw:     sawOf(comment),
});

/** an answer in his name never comes while a screen of a drawing runs; keys out of any other are the guard's, `src/nav` */
const isFromPage = () => document.querySelector('[data-awake]') === null;

/** the words of this design that are typed and not saved: no line open in the window holds them, and no open comment that asks: there only his tick gives them, and its row says so */
export const useLeftLines = (
  { comments, name: design }: CommentHome,
  writingNow: readonly (string | undefined)[],
) => {
  const asking = askingIn(comments);

  return Object.entries(useDrafts()).filter(
    ([ name, draft ]) =>
      draft.design === design &&
      !isEmpty(draft) &&
      !writingNow.includes(name) &&
      !asking.some((number) => isReplyLine(name, design, number)),
  );
};

/** the comments that ask and hold words of his with no tick, by name: nobody has these words yet, and the bar says so */
export const useUntickedWords = ({
  comments,
  name: design,
}: Pick<CommentHome, 'comments' | 'name'>) => {
  const drafts = useDrafts();

  return askingIn(comments).flatMap((number) =>
    Object.entries(drafts).some(
      ([ name, draft ]) => isReplyLine(name, design, number) && !isEmpty(draft),
    )
      ? [ `#${ number }` ]
      : [],
  );
};
const askingIn = (comments: CommentHome[ 'comments' ]) =>
  comments.flatMap(({ asks, number, state }) =>
    asks && state === 'open' ? [ number ] : [],
  );

/** beside the asks: that there are such words, and the way to them */
export const LeftNote = (
  props: Pick<CommentPanelProps, 'design' | 'writingNow'>,
) => {
  const { length } = useLeftLines(props.design, [ props.writingNow ]);
  if (length === 0) return null;

  return (
    <a
      className = 'border-t px-5.5 py-2.5 text-sm text-destructive outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset'
      href = { commentsPath(props.design.name) }
      onClick = { handleLinkClick }>
      words on { length === 1 ? 'a comment are' : `${ length } comments are` } not
      saved yet
    </a>
  );
};

/** words a reload cut off before he left their line: his to save or to throw away */
const LeftLines = (props: {
  design:     CommentHome;
  write:      ReturnType<typeof useWriteComment>;
  writingNow: readonly (string | undefined)[];
}) => {
  const left = useLeftLines(props.design, props.writingNow);
  if (left.length === 0) return null;
  const lineListJSX = left.map(([ name, draft ]) => {
    const { to } = draft;
    const comment =
      'comment' in to
        ? props.design.comments.find(({ number }) => number === to.comment)
        : undefined;

    return (
      <li key = { name } className = 'flex flex-col gap-1 text-sm'>
        <p className = 'text-xs text-muted-foreground'>
          { 'comment' in to ? `#${ to.comment } ` : null }
          { 'comment' in to ? comment?.address.name : nameIn(to) }
        </p>
        <p className = 'whitespace-pre-wrap select-text'>
          <LinkedWords>{ draft.text }</LinkedWords>
        </p>
        <AddedPictures home = { draft.design } names = { draft.pictures ?? [] } />
        <Refusals name = { name } />
        <div className = '-ml-2.5 flex gap-1'>
          <Button
            size = 'sm'
            variant = 'ghost'
            onClick = { () => {
              const isReword = draft.kind === 'reword';
              if (isReword && isAsSaid(draft, comment?.words[ 0 ]))
                dropDraft(name);
              // read meanwhile, new words for it go under it
              else
                props.write.saveLine(
                  name,
                  isReword && !comment?.canReword ? 'reply' : undefined,
                );
            } }>
            save
          </Button>
          <Button
            size = 'sm'
            variant = 'ghost'
            onClick = { () => {
              dropDraft(name);
              offerUndo(`thrown away: your words on ${ calledIn(to) }`, () =>
                restoreDraft(name, draft, isPressed),
              );
            } }>
            throw away
          </Button>
        </div>
      </li>
    );
  });

  return (
    <section
      aria-label = 'typed and not saved'
      className = 'well mx-2 mt-2 flex flex-col gap-2 rounded-2xl px-3.5 py-3'>
      <h2 className = 'text-sm font-medium'>typed and not saved</h2>
      <ul className = 'flex flex-col gap-3'>{ lineListJSX }</ul>
    </section>
  );
};

const nameIn = (to: NewPlace) => ('spot' in to ? to.called : to.address.name);

interface CommentPanelProps {
  /** its element is not in the screen any more */
  isMoved:        (comment: CommentView) => boolean;
  design:         CommentHome;
  onShowResolved: (shows: boolean) => void;
  openComment:    number | undefined;
  /** in the lens alone */
  tie?:           Tie | undefined;
  withResolved:   boolean;
  write:          ReturnType<typeof useWriteComment>;
  /** the line that is open on a screen right now */
  writingNow:     string | undefined;
}
