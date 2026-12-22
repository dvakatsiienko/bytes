import { cn } from 'cn';

import type { AskView, JobView } from '../../wire/index.ts';
import { Ask } from '@/asks/ask';
import { AskLink } from '@/asks/ask-link';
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
  const { errors, save, savingId } = useSaveAnswer(jobName, active);
  const pick = (ask: AskView, index: number) =>
    save(ask, { index, isAnswer: true });
  useAskKeys({ active, asks: job.asks, jobName, pick });

  const askListJSX = job.asks.map((ask) => {
    const isActive = ask.id === active?.id;

    return (
      <li
        key = { ask.id }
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
          <StateChip ask = { ask } />
          { isActive ? null : (
            <UnsavedMark
              hasError = { draftKey(jobName, ask) in errors }
              hasNote = { draftKey(jobName, ask) in drafts }
            />
          ) }
        </AskLink>
        <p
          className = { cn(
            'select-text px-5 pb-3 text-sm',
            isActive ? 'font-medium' : 'line-clamp-2',
          ) }>
          { ask.question }
        </p>
        { isActive ? (
          <Ask
            ask = { ask }
            board = { job.boards.find((board) => board.file === ask.board) }
            error = { errors[ draftKey(jobName, ask) ] }
            isSaving = { savingId === ask.id }
            job = { job.name }
            line = { drafts[ draftKey(jobName, ask) ]?.text ?? '' }
            onNote = { (isAnswer) => save(ask, { isAnswer }) }
            onPick = { (index) => pick(ask, index) }
            onType = { (text) => typeDraft(jobName, ask, text) }
          />
        ) : null }
      </li>
    );
  });

  return (
    <>
      <LeftDrafts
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
      { props.hasNote ? 'a note is not saved' : 'your pick is not saved' }
    </span>
  );
};

const StateChip = (props: { ask: AskView }) => {
  if (props.ask.isMoved && props.ask.state === 'open')
    return (
      <span className = 'rounded-sm border border-dashed px-1.5'>
        target moved
      </span>
    );
  const label = {
    answered: props.ask.isStaged ? 'answered, not sent' : 'answered, sent',
    applied:  `applied in ${ props.ask.applied?.in }`,
    cleared:  'cleared',
    open:     'open',
    seen:     'seen',
  }[ props.ask.state ];

  return (
    <span
      className = { cn(
        'rounded-sm px-1.5',
        props.ask.state === 'open'
          ? 'bg-loupe font-medium text-loupe-ink'
          : 'bg-muted text-foreground',
      ) }>
      { label }
    </span>
  );
};

interface AskListProps {
  active: AskView | undefined;
  job:    JobView;
}
