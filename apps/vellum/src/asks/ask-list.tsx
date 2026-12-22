import { useEffect, useRef } from 'react';
import { cn } from 'cn';
import { CheckIcon } from 'lucide-react';

import type { AskView, JobView } from '../../wire/index.ts';
import { Ask } from '@/asks/ask';
import { AskLink } from '@/asks/ask-link';
import { hasChoice, isLocked } from '@/asks/ask-order.ts';
import { useUnsavedAsks } from '@/asks/client.ts';
import { draftKey, typeDraft, useDrafts } from '@/asks/drafts.ts';
import { LeftDrafts } from '@/asks/note-line';
import { useAskKeys } from '@/asks/use-ask-keys.ts';
import { useSaveAnswer } from '@/asks/use-save-answer.ts';

/**
 * The round's asks, one open at a time. A question is text to read, copy or have
 * read aloud, so it is never inside a link: only an ask's header line and its
 * board line jump the view.
 */
export const AskList = (props: AskListProps) => {
  const drafts = useDrafts();
  const { active, job } = props;
  const jobName = job.name;
  const { isLast, pick, save, tick, untick } = useSaveAnswer(job, active);
  const unsaved = useUnsavedAsks(jobName);
  useAskKeys({ jobName, pick, tick });

  // the whole questions make a long list: an ask opened by a key shows its tick too
  const activeRef = useRef<HTMLLIElement>(null);
  const activeId = active?.id;
  useEffect(() => {
    if (activeId) activeRef.current?.scrollIntoView({ block: 'nearest' });
  }, [ activeId ]);

  const askListJSX = job.asks.map((ask) => {
    const isActive = ask.id === active?.id;

    return (
      <li
        key = { ask.id }
        ref = { isActive ? activeRef : undefined }
        data-ask = { ask.id }
        data-open = { isActive || undefined }
        className = { cn(
          'mx-2 rounded-2xl',
          isActive ? 'tile arrive my-2' : 'transition-colors hover:bg-card/60',
        ) }>
        <AskLink
          ask = { ask.id }
          className = 'flex items-center gap-2 rounded-t-2xl px-3.5 pt-3 pb-1 text-xs text-muted-foreground hover:text-foreground'
          isCurrent = { isActive }
          job = { job.name }>
          <StateMark ask = { ask } isActive = { isActive } />
          <span className = 'font-medium tabular-nums'>{ ask.id }</span>
          <StateWord
            ask = { ask }
            hasBoard = { job.boards.some(({ file }) => file === ask.board) }
          />
          { isActive ? null : (
            <UnsavedMark
              hasError = { unsaved.asks.has(ask.id) }
              hasNote = { draftKey(jobName, ask) in drafts }
            />
          ) }
        </AskLink>
        <p
          data-question
          className = { cn(
            'px-3.5 pb-3 wrap-break-word whitespace-pre-line select-text',
            isActive
              ? 'text-[17px]/6 font-semibold tracking-[-0.01em] text-pretty'
              : 'pl-8.5 text-sm',
          ) }>
          { ask.question }
        </p>
        { isActive ? (
          <Ask
            ask = { ask }
            board = { job.boards.find((board) => board.file === ask.board) }
            isLast = { isLast(ask) }
            isUnsaved = { unsaved.asks.has(ask.id) }
            job = { job.name }
            line = { drafts[ draftKey(jobName, ask) ]?.text ?? '' }
            unsavedNotes = { unsaved.ids }
            onLeave = { () => save(ask) }
            onPick = { (choice) => pick(ask, choice) }
            onTick = { (sendNow) => tick(ask, sendNow) }
            onType = { (text) => typeDraft(jobName, ask, text) }
            onUntick = { () => untick(ask) }
          />
        ) : null }
      </li>
    );
  });

  return (
    <>
      <LeftDrafts
        boards = { job.boards }
        drafts = { Object.entries(drafts).filter(
          ([ key, draft ]) =>
            draft.job === jobName &&
            !job.asks.some((ask) => draftKey(jobName, ask) === key),
        ) }
      />
      <ol>{ askListJSX }</ol>
    </>
  );
};

/** what did not reach the server on an ask he has left */
const UnsavedMark = (props: { hasError: boolean; hasNote: boolean }) => {
  if (!props.hasNote && !props.hasError) return null;

  return (
    <span className = 'text-destructive'>
      { props.hasNote ? 'a note is not saved' : 'your answer is not saved' }
    </span>
  );
};

/** where the ask stands, as a shape: lit, waiting, half done, done, or out of reach */
const StateMark = (props: { ask: AskView; isActive: boolean }) => {
  const { ask, isActive } = props;
  if (isActive && !isLocked(ask))
    return (
      <span aria-hidden className = 'grid size-3 place-items-center'>
        <span data-lamp className = 'lamp' />
      </span>
    );
  if (isLocked(ask))
    return (
      <span
        aria-hidden
        className = 'size-3 rounded-full border border-dashed border-current'
      />
    );
  if (ask.state !== 'open')
    return (
      <span
        aria-hidden
        className = { cn(
          'grid size-3 place-items-center rounded-full',
          ask.state === 'answered' && ask.isStaged
            ? 'bg-primary text-primary-foreground'
            : 'bg-muted-foreground/25 text-foreground',
        ) }>
        <CheckIcon className = 'size-2' strokeWidth = { 4 } />
      </span>
    );

  return (
    <span aria-hidden className = 'grid size-3 place-items-center'>
      <span
        className = { cn(
          'size-2.5 rounded-full border-[1.5px] border-loupe',
          hasChoice(ask) &&
            'bg-linear-to-t from-loupe from-50% to-transparent to-50%',
        ) }
      />
    </span>
  );
};

const StateWord = (props: { ask: AskView; hasBoard: boolean }) => {
  const label = (() => {
    if (props.ask.isMoved && props.ask.state === 'open')
      return props.hasBoard ? 'target moved' : 'board gone';

    return {
      answered: props.ask.isStaged ? 'ready' : 'answered, sent',
      applied:  `applied in ${ props.ask.applied?.in }`,
      cleared:  'cleared',
      open:     hasChoice(props.ask) ? 'picked, not ticked' : 'open',
      read:     'read',
    }[ props.ask.state ];
  })();

  return (
    <span
      className = { cn(
        'ml-auto',
        props.ask.state === 'open' &&
          hasChoice(props.ask) &&
          !props.ask.isMoved &&
          'font-medium text-loupe',
      ) }>
      { label }
    </span>
  );
};

interface AskListProps {
  active: AskView | undefined;
  job:    JobView;
}
