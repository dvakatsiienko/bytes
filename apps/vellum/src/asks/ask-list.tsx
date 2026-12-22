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
    const row = activeRef.current;
    const list = row?.closest('[data-list]');
    if (!activeId || !row || !list) return;
    // a window he makes smaller keeps the open one in sight too
    const sight = new ResizeObserver(() =>
      row.scrollIntoView({ block: 'nearest' }),
    );
    sight.observe(list);

    return () => sight.disconnect();
  }, [ activeId ]);

  // with none open the lamp shows where to begin
  const next = active
    ? undefined
    : job.asks.find((ask) => ask.state === 'open' && !isLocked(ask));

  const askListJSX = job.asks.map((ask) => {
    const isActive = ask.id === active?.id;
    const word = wordOf(
      ask,
      job.boards.some(({ file }) => file === ask.board),
      ask.state === 'open' && job.unsent.includes(ask.id),
    );
    // done with: one line, his answer beside the question
    const isBrief =
      !(isActive || ask.isMoved) && ask.state !== 'open' && saidOf(ask) !== '';

    return (
      <li
        key = { ask.id }
        ref = { isActive ? activeRef : undefined }
        data-ask = { ask.id }
        data-open = { isActive || undefined }
        className = { cn(
          'mx-2 rounded-2xl',
          isActive ? 'tile arrive my-2' : 'transition-colors hover:bg-card/60',
          isBrief && 'flex items-start gap-2 py-2 pr-3.5 text-sm/5',
        ) }>
        <AskLink
          ask = { ask.id }
          isCurrent = { isActive }
          job = { job.name }
          className = { cn(
            'flex items-center gap-2 px-3.5 text-xs text-muted-foreground hover:text-foreground',
            isBrief
              ? '-my-2 h-9 shrink-0 rounded-2xl pr-0'
              : 'rounded-t-2xl pt-3 pb-1',
          ) }>
          <StateMark ask = { ask } isActive = { isActive } isNext = { ask === next } />
          <span className = 'font-medium tabular-nums'>{ ask.id }</span>
          <span
            className = { cn(
              'ml-auto',
              // the empty ring says «open» already
              (isBrief || word === 'open') && 'sr-only',
              ask.state === 'open' &&
                hasChoice(ask) &&
                'font-medium text-foreground',
            ) }>
            { word }
          </span>
          { isActive ? null : (
            <UnsavedMark
              hasError = { unsaved.asks.has(ask.id) }
              hasNote = { draftKey(jobName, ask) in drafts }
            />
          ) }
        </AskLink>
        <p
          data-question
          title = { isBrief ? ask.question : undefined }
          className = { cn(
            'select-text',
            isBrief
              ? 'min-w-0 flex-1 truncate text-muted-foreground'
              : 'px-3.5 pb-3 wrap-break-word whitespace-pre-line',
            isActive &&
              'text-[17px]/6 font-semibold tracking-[-0.01em] text-pretty',
            !(isActive || isBrief) && 'pl-8.5 text-sm',
          ) }>
          { ask.question }
        </p>
        { isBrief ? (
          <span
            className = 'max-w-[calc(100%-7.5rem)] shrink-0 text-right font-medium wrap-break-word select-text'
            title = { `${ word }: ${ saidOf(ask) }` }>
            { saidOf(ask) }
          </span>
        ) : null }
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
const StateMark = (props: {
  ask:      AskView;
  isActive: boolean;
  isNext:   boolean;
}) => {
  const { ask, isActive } = props;
  if ((isActive || props.isNext) && !isLocked(ask))
    return (
      <span aria-hidden className = 'grid size-3 shrink-0 place-items-center'>
        <span className = 'lamp' data-lamp = { isActive || undefined } />
      </span>
    );
  if (isLocked(ask))
    return (
      <span
        aria-hidden
        className = 'size-3 shrink-0 rounded-full border border-dashed border-current'
      />
    );
  if (ask.state !== 'open')
    return (
      <span
        aria-hidden
        className = { cn(
          '-mx-px grid size-3.5 shrink-0 place-items-center rounded-full',
          ask.state === 'answered' && ask.isStaged
            ? 'bg-primary text-done dark:bg-black/60'
            : 'bg-done text-done-ink',
        ) }>
        <CheckIcon className = 'size-2.5' strokeWidth = { 4 } />
      </span>
    );

  return (
    <span aria-hidden className = 'grid size-3 shrink-0 place-items-center'>
      <span
        className = { cn(
          'size-2.5 rounded-full border-[1.5px] border-foreground/70 text-foreground/70',
          hasChoice(ask) &&
            'bg-linear-to-t from-current from-50% to-transparent to-50%',
        ) }
      />
    </span>
  );
};

const wordOf = (ask: AskView, hasBoard: boolean, isTakenBack: boolean) => {
  if (ask.isMoved && ask.state === 'open')
    return hasBoard ? 'target moved' : 'board gone';
  if (isTakenBack) return 'taken back, not sent';

  return {
    answered: ask.isStaged ? 'ready' : 'answered, sent',
    applied:  `applied in ${ ask.applied?.in }`,
    cleared:  'cleared',
    open:     hasChoice(ask) ? 'picked, not ticked' : 'open',
    read:     'read',
  }[ ask.state ];
};

/** what he said, in as few words as it was: his pick, or his last note */
const saidOf = ({ answer }: AskView) => {
  if (!answer) return '';
  if (answer.youDecide) return 'you decide';

  return answer.picked ?? answer.notes.at(-1)?.text ?? '';
};

interface AskListProps {
  active: AskView | undefined;
  job:    JobView;
}
