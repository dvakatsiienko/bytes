import { useEffect, useRef } from 'react';
import { cn } from 'cn';

import type { AskView, JobView } from '../../wire/index.ts';
import { Ask } from '@/asks/ask';
import { AskLink } from '@/asks/ask-link';
import { hasChoice } from '@/asks/ask-order.ts';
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
          'border-l-2',
          isActive ? 'border-loupe bg-muted/40' : 'border-transparent',
        ) }>
        <AskLink
          ask = { ask.id }
          className = 'flex items-center gap-2 px-5 pt-3 pb-1 text-xs text-muted-foreground hover:text-foreground'
          isCurrent = { isActive }
          job = { job.name }>
          <span className = 'font-mono'>{ ask.id }</span>
          <StateChip
            ask = { ask }
            hasBoard = { job.boards.some(({ file }) => file === ask.board) }
            isTakenBack = { ask.state === 'open' && job.unsent.includes(ask.id) }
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
            'px-5 pb-3 text-sm wrap-break-word whitespace-pre-line select-text',
            isActive && 'font-medium',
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

const StateChip = (props: {
  ask:         AskView;
  hasBoard:    boolean;
  /** the designer has an answer he took back, and was not told */
  isTakenBack: boolean;
}) => {
  if (props.ask.isMoved && props.ask.state === 'open')
    return (
      <span className = 'rounded-sm border border-dashed px-1.5'>
        { props.hasBoard ? 'target moved' : 'board gone' }
      </span>
    );
  const label = {
    answered: props.ask.isStaged ? 'ready' : 'answered, sent',
    applied:  `applied in ${ props.ask.applied?.in }`,
    cleared:  'cleared',
    open:     hasChoice(props.ask) ? 'picked, not ticked' : 'open',
    read:     'read',
  }[ props.ask.state ];

  return (
    <span
      className = { cn(
        'rounded-sm px-1.5',
        props.ask.state === 'open'
          ? 'bg-loupe font-medium text-loupe-ink'
          : 'bg-muted text-foreground',
      ) }>
      { props.isTakenBack ? 'taken back, not sent' : label }
    </span>
  );
};

interface AskListProps {
  active: AskView | undefined;
  job:    JobView;
}
