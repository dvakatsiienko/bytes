import { useRef } from 'react';
import { cn } from 'cn';
import { CheckIcon } from 'lucide-react';

import type { AskView, DesignView } from '../../wire/index.ts';
import { answeredIn, askPath } from '../../wire/index.ts';
import { HAS_IT, NOT_READ } from '@/arrival';
import { Ask } from '@/asks/ask';
import { AskLink } from '@/asks/ask-link';
import {
  hasChoice,
  isLocked,
  isRepicked,
  nextOpenAsk,
  shownAsks,
} from '@/asks/ask-order.ts';
import { useUnsavedAsks } from '@/asks/client.ts';
import {
  draftKey,
  dropDraft,
  editedIn,
  editNote,
  isUnticked,
  lineOf,
  notesBeside,
  restoreDraft,
  typeDraft,
  useDrafts,
} from '@/asks/drafts.ts';
import { focusLineOf } from '@/asks/focus-line.ts';
import { addLateWords } from '@/asks/late-words.ts';
import type { TickedAsk } from '@/asks/late-words.ts';
import { LeftDrafts } from '@/asks/note-line';
import { restOverLine } from '@/asks/over-the-line.ts';
import type { SettledAsks } from '@/asks/settled.ts';
import { useAskKeys } from '@/asks/use-ask-keys.ts';
import { useSaveAnswer } from '@/asks/use-save-answer.ts';
import { handleRowClick, useInSight } from '@/nav';
import { isPressed } from '@/outbox';
import { useLateWords } from '@/tick';
import { offerUndo } from '@/undo';
import { LinkedWords, plainWords } from '@/words';

/**
 * The round's asks, one open at a time. A question is text to read, copy or have
 * read aloud, so it is never inside a link: a click anywhere on a closed row
 * opens it, a drag over its words selects them.
 */
export const AskList = (props: AskListProps) => {
  const drafts = useDrafts();
  const { active, design, settled } = props;
  const designName = design.name;
  const lateWords = useLateWords<TickedAsk>((ticked, words) =>
    addLateWords(designName, design.asks, ticked, words),
  );
  const { comment, hasWords, isLast, pick, tick, untick } = useSaveAnswer(
    design,
    (ask, note) => lateWords({ ask, note }),
  );
  const unsaved = useUnsavedAsks(designName);
  useAskKeys({ hasWords, designName, pick, settled, tick });

  // the whole questions make a long list: an ask opened by a key shows its tick too, and stays when others come over it
  const activeRef = useRef<HTMLLIElement>(null);
  useInSight(
    activeRef,
    active &&
      `${ active.id } ${ settled.isShown } ${ active.answer?.notes.length ?? 0 }`,
    restOverLine,
  );

  // with none open the lamp shows where to begin
  const next = active ? undefined : nextOpenAsk(design.asks);

  const shown = shownAsks(design.asks, settled.hidden, active?.id);
  const askListJSX = shown.map((ask) => {
    const isActive = ask.id === active?.id;
    // under a cleared one they stand above the list, with what he can do with them
    const draft =
      ask.state === 'cleared' ? undefined : drafts[ draftKey(designName, ask) ];
    const line = lineOf(ask, draft);
    const said = answeredIn(ask, design);
    const word = wordOf(
      ask,
      said,
      design.screens.some(({ file }) => file === ask.screen),
      ask.state === 'open' && design.unsent.includes(ask.id),
    );
    // done with: one line, his answer beside the question
    const isBrief =
      !(isActive || ask.isMoved) && ask.state !== 'open' && saidOf(ask) !== '';

    return (
      // by keyboard its link opens it
      // oxlint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-noninteractive-element-interactions
      <li
        key = { ask.id }
        ref = { isActive ? activeRef : undefined }
        data-ask = { ask.id }
        data-open = { isActive || undefined }
        className = { cn(
          'mx-2 rounded-2xl',
          isActive
            ? 'tile arrive my-2'
            : 'cursor-pointer transition-colors hover:bg-card/60',
          isBrief && 'flex items-start gap-2 py-2 pr-3.5 text-sm/5',
        ) }
        onClick = {
          isActive
            ? undefined
            : (event) => handleRowClick(event, askPath(designName, ask.id))
        }>
        <AskLink
          ask = { ask.id }
          design = { design.name }
          isCurrent = { isActive }
          className = { cn(
            'flex items-center gap-2 px-3.5 text-xs text-muted-foreground hover:text-foreground',
            isBrief
              ? '-my-2 h-9 shrink-0 rounded-2xl pr-0'
              : 'rounded-t-2xl pt-3 pb-1',
          ) }>
          <StateMark ask = { ask } isActive = { isActive } isNext = { ask.id === next } />
          <span className = 'font-medium tabular-nums'>{ ask.id }</span>
          <span
            className = { cn(
              !isBrief && 'ml-auto',
              // the mark says these already, and the open one says who has it below
              [ HAS_IT, NOT_READ, 'open', 'ready' ].includes(word) && 'sr-only',
              ask.state === 'open' &&
                hasChoice(ask) &&
                'font-medium text-foreground',
            ) }>
            { isBrief && ask.applied ? (
              <>
                <span className = 'sr-only'>applied in </span>
                { ask.applied.in }
              </>
            ) : (
              word
            ) }
          </span>
          { isActive ? null : (
            <UnsavedMark
              hasError = { unsaved.asks.has(ask.id) }
              hasWords = { isUnticked(ask, draft) }
            />
          ) }
        </AskLink>
        <p
          data-question
          title = { isBrief ? ask.question : undefined }
          className = { cn(
            'select-text',
            isBrief
              ? // at least half of the row is the question's, its own edge taken in
                'min-w-[calc(50%+7px)] flex-1 truncate text-muted-foreground'
              : 'px-3.5 pb-3 wrap-break-word whitespace-pre-line',
            isActive &&
              'text-[17px]/6 font-semibold tracking-[-0.01em] text-pretty',
            !(isActive || isBrief) && 'pl-8.5 text-sm',
          ) }>
          { isBrief ? (
            plainWords(ask.question)
          ) : (
            <LinkedWords>{ ask.question }</LinkedWords>
          ) }
        </p>
        { isBrief ? (
          <span
            data-said
            className = 'min-w-0 truncate text-right font-medium select-text'
            title = { `${ word }: ${ saidOf(ask) }${ notedOf(ask) }` }>
            { plainWords(saidOf(ask)) }
            <span className = 'font-normal text-muted-foreground'>
              { notedOf(ask) }
            </span>
          </span>
        ) : null }
        { isActive ? (
          <Ask
            answeredIn = { said }
            ask = { ask }
            design = { design.name }
            edited = { editedIn(ask, draft) }
            isLast = { isLast(ask) }
            isUnsaved = { unsaved.asks.has(ask.id) }
            isUnticked = { isUnticked(ask, draft) }
            line = { line }
            notes = { notesBeside(ask, draft) }
            screen = { design.screens.find((screen) => screen.file === ask.screen) }
            unsavedNotes = { unsaved.ids }
            onComment = { () => comment(ask) }
            onEdit = { (note) => {
              editNote(designName, ask, note);
              focusLineOf(ask.id);
            } }
            onPick = { (choice) => pick(ask, choice) }
            onPutBack = { () => {
              if (!draft) return;
              dropDraft(draftKey(designName, ask));
              if (!isUnticked(ask, draft)) return;
              offerUndo(`your change on ${ ask.id } is thrown away`, () =>
                restoreDraft(draftKey(designName, ask), draft, isPressed),
              );
            } }
            onTick = { (sendNow) => tick(ask, sendNow) }
            onType = { (text) => typeDraft(designName, ask, text) }
            onUntick = { () => untick(ask) }
          />
        ) : null }
      </li>
    );
  });

  return (
    <>
      <LeftDrafts
        screens = { design.screens }
        drafts = { Object.entries(drafts).filter(
          ([ key, draft ]) =>
            draft.design === designName &&
            draft.text.trim() !== '' &&
            !design.asks.some(
              (ask) =>
                ask.state !== 'cleared' && draftKey(designName, ask) === key,
            ),
        ) }
      />
      <ol>{ askListJSX }</ol>
    </>
  );
};

/** what waits on an ask he has left: a press the server did not hear, or words that wait for the tick */
const UnsavedMark = (props: { hasError: boolean; hasWords: boolean }) => {
  if (props.hasError)
    return <span className = 'text-destructive'>your answer is not saved</span>;

  return props.hasWords ? (
    <span className = 'font-medium text-foreground'>words, not ticked</span>
  ) : null;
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
          ask.stand === 'ready'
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

const wordOf = (
  ask: AskView,
  said: readonly number[],
  hasScreen: boolean,
  isTakenBack: boolean,
) => {
  if (ask.isMoved && said.length > 0)
    return `you answered in ${ said.map((number) => `#${ number }`).join(', ') }`;
  if (ask.isMoved && ask.state === 'open')
    return hasScreen
      ? 'its spot is gone, the designer marks it anew'
      : 'the designer took its screen away';
  if (isRepicked(ask)) return 'changed, not ticked';
  if (isTakenBack) return 'taken back, not sent';

  return {
    answered: ask.stand === 'ready' ? 'ready' : NOT_READ,
    applied:  `applied in ${ ask.applied?.in }`,
    cleared:  'cleared',
    open:     hasChoice(ask) ? 'picked, not ticked' : 'open',
    read:     HAS_IT,
  }[ ask.state ];
};

/** what he said, in as few words as it was: his pick, or his last note */
const saidOf = ({ answer }: AskView) =>
  answer?.picked ??
  answer?.notes.at(-1)?.text ??
  (answer?.youDecide ? 'you decide' : '');

/** that there are words beside the pick; the open ask shows them */
const notedOf = ({ answer }: AskView) => {
  const notes = answer?.notes.length ?? 0;
  if (notes === 0 || !answer?.picked) return '';

  return notes === 1 ? ' + a note' : ` + ${ notes } notes`;
};

interface AskListProps {
  active:  AskView | undefined;
  design:  DesignView;
  settled: SettledAsks;
}
