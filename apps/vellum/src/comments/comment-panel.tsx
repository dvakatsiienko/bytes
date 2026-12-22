import { Fragment, useEffect, useEffectEvent, useRef } from 'react';
import { Button } from '@ui/kit/components/button';
import { Kbd } from '@ui/kit/components/kbd';

import type { CommentView, JobView } from '../../wire/index.ts';
import { commentPath } from '../../wire/index.ts';
import type { useWriteComment } from '@/comments/client.ts';
import { Comment } from '@/comments/comment';
import { groupsOf } from '@/comments/comment-order.ts';
import type { Draft } from '@/comments/drafts.ts';
import { dropDraft, useDrafts } from '@/comments/drafts.ts';
import { navigate } from '@/nav';

/**
 * The job's comments, one open at a time: first what waits for his word, then
 * what an agent resolved since he looked, then what waits for an agent.
 */
export const CommentPanel = (props: CommentPanelProps) => {
  const { job, openComment, write } = props;
  const groups = groupsOf(job.comments, props.withResolved);
  const order = [
    ...groups.needsYou,
    ...groups.resolvedNew,
    ...groups.waiting,
    ...groups.resolved,
  ];
  const open = job.comments.find(({ number }) => number === openComment);
  const isListed = open !== undefined && order.includes(open);
  const resolvedCount = job.comments.filter(
    ({ isNew, state }) => state === 'resolved' && !isNew,
  ).length;

  // opened and left: what an agent resolved is no news any more
  const leftRef = useRef(openComment);
  const lookedAt = useEffectEvent((number: number | undefined) => {
    const left = job.comments.find((comment) => comment.number === number);
    if (left?.isNew) write.write(lookedOf(left));
  });
  useEffect(() => {
    const left = leftRef.current;
    leftRef.current = openComment;
    if (left !== openComment) lookedAt(left);
  }, [ openComment ]);
  useEffect(() => () => lookedAt(leftRef.current), []);

  const step = useEffectEvent((direction: 1 | -1) => {
    const index = order.findIndex(({ number }) => number === openComment);
    const next =
      index === -1
        ? order[ 0 ]
        : order[ (index + direction + order.length) % order.length ];
    if (next) navigate(commentPath(job.name, next.number));
  });
  useEffect(() => {
    const handleKey = (event: KeyboardEvent) => {
      if (
        event.repeat ||
        event.altKey ||
        event.metaKey ||
        event.ctrlKey ||
        isTaken(event.target, event.key)
      )
        return;
      if (event.key === 'j') step(1);
      if (event.key === 'k') step(-1);
      if (event.key === 'Enter') {
        const line = document.querySelector<HTMLTextAreaElement>(
          '[data-line*="/reply/"]',
        );
        if (!line) return;
        event.preventDefault();
        line.focus();
      }
    };
    window.addEventListener('keydown', handleKey);

    return () => window.removeEventListener('keydown', handleKey);
  }, []);

  const rowsOf = (comments: readonly CommentView[]) =>
    comments.map((comment) => {
      return (
        <Comment
          key = { comment.number }
          comment = { comment }
          isMoved = { props.isMoved(comment) }
          isOpen = { comment.number === openComment }
          job = { job }
          write = { write }
        />
      );
    });

  return (
    <div className = 'min-h-0 flex-1 overflow-y-auto pb-2'>
      { job.brokenComments.length > 0 ? (
        <p className = 'px-5 pt-3 text-sm text-destructive' role = 'alert'>
          a comment cannot be read: { job.brokenComments.join(', ') }
        </p>
      ) : null }
      <LeftLines
        job = { job.name }
        writingNow = { props.writingNow }
        onSave = { (name) => write.saveLine(name, 'open') }
      />
      { openComment !== undefined && !open ? (
        <p className = 'px-5 pt-4 text-sm' role = 'alert'>
          there is no comment { openComment } here; it may be one you took back
        </p>
      ) : null }
      { job.comments.length === 0 ? (
        <p className = 'px-5 pt-4 text-sm text-muted-foreground'>
          no comments yet: press <Kbd>c</Kbd> and click anything on a board
        </p>
      ) : null }
      { /* a link to one that is resolved and looked at: it shows, the others stay away */ }
      { open && !isListed ? <ul>{ rowsOf([ open ]) }</ul> : null }
      { GROUPS.map(({ id, title }) => {
        const comments = groups[ id ];

        return comments.length === 0 ? null : (
          <Fragment key = { id }>
            <div className = 'flex h-10 items-end justify-between px-5 pb-1 text-xs text-muted-foreground'>
              <h2 className = 'font-medium'>
                { title } <span className = 'tabular-nums'>{ comments.length }</span>
              </h2>
              { id === 'resolvedNew' ? (
                <Button
                  className = '-my-1 -mr-2.5'
                  size = 'sm'
                  variant = 'ghost'
                  onClick = { () => write.write(...comments.map(lookedOf)) }>
                  seen all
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
          className = 'mx-2.5 mt-2 scroll-my-2'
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
  { id: 'resolvedNew', title: 'resolved, new' },
  { id: 'waiting', title: 'with the agents' },
  { id: 'resolved', title: 'resolved' },
] as const;

const lookedOf = ({ number }: CommentView) => ({
  comment: number,
  id:      crypto.randomUUID(),
  kind:    'looked' as const,
});

/** a line takes its own keys, a focused button or link its own Enter */
const isTaken = (target: EventTarget | null, key: string) =>
  target instanceof HTMLTextAreaElement ||
  target instanceof HTMLInputElement ||
  (key === 'Enter' &&
    (target instanceof HTMLAnchorElement ||
      target instanceof HTMLButtonElement));

/** a write that did not land: held up, it goes by itself; refused, it says why */
export const WriteProblem = (props: Pick<CommentPanelProps, 'write'>) => {
  const { error, held } = props.write;
  if (!(held ?? error)) return null;

  return (
    <p className = 'border-t px-5 py-2.5 text-sm text-destructive' role = 'alert'>
      { held
        ? `your comment is not saved: ${ held } — keep this page open, it is saved by itself once the server is back`
        : `your comment is not saved: ${ error }` }
    </p>
  );
};

/** words for a new comment that a reload or a dead server cut off: his to save or to throw away */
const LeftLines = (props: {
  job:        string;
  onSave:     (name: string) => void;
  writingNow: string | undefined;
}) => {
  const left = Object.entries(useDrafts()).filter(
    (entry): entry is [string, Draft & { to: { board: string } }] => {
      const [ name, draft ] = entry;

      return (
        draft.job === props.job &&
        'board' in draft.to &&
        name !== props.writingNow
      );
    },
  );
  if (left.length === 0) return null;
  const lineListJSX = left.map(([ name, draft ]) => {
    return (
      <li key = { name } className = 'flex flex-col gap-1 text-sm'>
        <p className = 'text-xs text-muted-foreground'>
          { 'address' in draft.to ? draft.to.address.name : draft.to.board }
        </p>
        <p className = 'whitespace-pre-wrap select-text'>{ draft.text }</p>
        <div className = '-ml-2.5 flex gap-1'>
          <Button size = 'sm' variant = 'ghost' onClick = { () => props.onSave(name) }>
            save
          </Button>
          <Button size = 'sm' variant = 'ghost' onClick = { () => dropDraft(name) }>
            throw away
          </Button>
        </div>
      </li>
    );
  });

  return (
    <section
      aria-label = 'comments not saved yet'
      className = 'mx-5 mt-3 flex flex-col gap-2 rounded-md border border-dashed px-3 py-2'>
      <h2 className = 'text-sm font-medium'>not saved yet</h2>
      <ul className = 'flex flex-col gap-3'>{ lineListJSX }</ul>
    </section>
  );
};

interface CommentPanelProps {
  /** its element is not in the board any more */
  isMoved:        (comment: CommentView) => boolean;
  job:            JobView;
  onShowResolved: (shows: boolean) => void;
  openComment:    number | undefined;
  withResolved:   boolean;
  write:          ReturnType<typeof useWriteComment>;
  /** the line that is open on a board right now */
  writingNow:     string | undefined;
}
