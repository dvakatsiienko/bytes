import { useRef } from 'react';
import { cn } from 'cn';
import { CheckCheckIcon, CheckIcon } from 'lucide-react';

import type { AskView, DesignView } from '../../wire/index.ts';
import { answeredIn, askPath, designPath } from '../../wire/index.ts';
import { Ask } from '@/asks/ask';
import { AskLink } from '@/asks/ask-link';
import {
  hasChoice,
  isLocked,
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
import { useRowKeys } from '@/keys';
import { handleRowClick, IN_PLACE, useInSight } from '@/nav';
import { isPressed } from '@/outbox';
import { FOLDING, FoldMark, ROW } from '@/rows';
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
  const { comment, deleteNote, hasWords, pick, tick, untick } = useSaveAnswer(
    design,
    (ask, note) => lateWords({ ask, note }),
  );
  const unsaved = useUnsavedAsks(designName);
  const foldPath = designPath(designName);
  useRowKeys(foldPath);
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
    );
    // done with: the question on one line, his answer whole under it
    const isBrief =
      !(isActive || ask.isMoved) &&
      ask.state !== 'open' &&
      saidOf(ask).length > 0;
    const name = ask.applied ? `${ ask.id }, ${ ask.applied.in }` : ask.id;

    return (
      // by keyboard its link opens it, and the arrow keys
      // oxlint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-noninteractive-element-interactions
      <li
        key = { ask.id }
        ref = { isActive ? activeRef : undefined }
        data-row
        data-ask = { ask.id }
        data-open = { isActive || undefined }
        tabIndex = { -1 }
        className = { cn(
          ROW,
          isActive
            ? 'tile arrive my-2'
            : 'cursor-pointer transition-colors hover:bg-card/60',
        ) }
        onClick = {
          isActive
            ? undefined
            : (event) => handleRowClick(event, askPath(designName, ask.id))
        }>
        { /* oxlint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions */ }
        <div
          className = { cn(
            'rounded-t-2xl',
            isActive && FOLDING,
            isBrief && 'flex items-center pr-3.5 text-sm/5',
          ) }
          onClick = {
            isActive
              ? (event) => handleRowClick(event, foldPath, IN_PLACE)
              : undefined
          }>
          <AskLink
            isRow
            ask = { ask.id }
            design = { designName }
            isCurrent = { isActive }
            className = { cn(
              'flex items-center gap-2 px-3.5 text-xs text-muted-foreground hover:text-foreground',
              isBrief ? 'h-9 shrink-0 pr-2' : 'pt-3 pb-1',
            ) }>
            <StateMark ask = { ask } isActive = { isActive } isNext = { ask.id === next } />
            <span
              className = { cn('font-medium tabular-nums', isBrief && 'sr-only') }>
              { isBrief ? name : ask.id }
            </span>
            { word ? <span className = 'ml-auto'>{ word }</span> : null }
            { isActive ? null : (
              <UnsavedMark
                hasError = { unsaved.asks.has(ask.id) }
                hasWords = { isUnticked(ask, draft) }
              />
            ) }
            { isBrief ? null : (
              <FoldMark
                className = { word ? undefined : 'ml-auto' }
                isOpen = { isActive }
              />
            ) }
          </AskLink>
          <p
            data-question
            title = { isBrief ? `${ ask.question }\n${ name }` : undefined }
            className = { cn(
              'select-text',
              isBrief
                ? 'min-w-0 flex-1 truncate text-muted-foreground'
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
          { isBrief ? <FoldMark className = 'ml-2' isOpen = { false } /> : null }
        </div>
        { isBrief ? (
          <div
            data-said
            className = '-mt-1 flex flex-col gap-1 pr-3.5 pb-2.5 pl-8.5 text-sm wrap-anywhere whitespace-pre-wrap select-text'>
            { saidOf(ask).map(({ id, text }, index) => {
              return (
                <p
                  key = { id }
                  className = {
                    index === 0 ? 'font-medium' : 'text-muted-foreground'
                  }>
                  <LinkedWords>{ text }</LinkedWords>
                </p>
              );
            }) }
          </div>
        ) : null }
        { isActive ? (
          <Ask
            answeredIn = { said }
            ask = { ask }
            design = { design.name }
            edited = { editedIn(ask, draft) }
            isUnsaved = { unsaved.asks.has(ask.id) }
            isUnticked = { isUnticked(ask, draft) }
            line = { line }
            notes = { notesBeside(ask, draft) }
            screen = { design.screens.find((screen) => screen.file === ask.screen) }
            unsavedNotes = { unsaved.ids }
            onComment = { () => comment(ask) }
            onDelete = { (note) => deleteNote(ask, note) }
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

/** where the ask stands, as a shape with its name on hover; the open one has the line to its spot begin here */
const StateMark = (props: {
  ask:      AskView;
  isActive: boolean;
  isNext:   boolean;
}) => {
  const { ask, isActive } = props;
  if (isLocked(ask))
    return (
      <span
        aria-hidden
        className = 'size-3 shrink-0 rounded-full border border-dashed border-current'
      />
    );
  const reach = reachOf(ask);

  return (
    <span
      className = '-mx-[5px] -my-1 grid size-5.5 shrink-0 place-items-center'
      data-mark = { reach }
      title = { reach }>
      <span className = 'sr-only'>{ reach }</span>
      <span
        aria-hidden
        data-lamp = { isActive || undefined }
        className = { cn(
          'grid place-items-center rounded-full',
          reach === WAITS && (isActive || props.isNext)
            ? 'lamp'
            : cn(LOOK_OF[ reach ], isActive && 'lamp-round'),
          reach === WAITS &&
            hasChoice(ask) &&
            'bg-linear-to-t from-current from-50% to-transparent to-50%',
        ) }>
        { reach === 'sent' || reach === 'built' ? (
          <CheckIcon className = 'size-2.5' strokeWidth = { 4 } />
        ) : null }
        { reach === 'read' ? (
          <CheckCheckIcon className = 'size-3' strokeWidth = { 3 } />
        ) : null }
      </span>
    </span>
  );
};

/** what stands beside the mark: only what no mark says */
const wordOf = (ask: AskView, said: readonly number[], hasScreen: boolean) => {
  if (ask.isMoved && said.length > 0)
    return `you answered in ${ said.map((number) => `#${ number }`).join(', ') }`;
  if (ask.isMoved && ask.state === 'open')
    return hasScreen
      ? 'its spot is gone, the designer marks it anew'
      : 'the designer took its screen away';
  if (ask.state === 'cleared') return 'cleared';

  // locked, it has no mark that says it
  return ask.isMoved ? reachOf(ask) : undefined;
};

const WAITS = 'waits for you';

/** how far the answer came that the designer has, also while he picks another; with none it waits for him */
const reachOf = ({ stand, told }: AskView) => {
  switch (stand === 'changed' ? told?.as : stand) {
    case 'ready':
    case 'sent':
      return 'sent';
    case 'read':
      return 'read';
    case 'applied':
      return 'built';
    default:
      return WAITS;
  }
};

const LOOK_OF = {
  built:     'size-3.5 bg-done text-done-ink',
  read:      'size-3.5 bg-foreground text-background',
  sent:      'size-3.5 border-[1.5px] border-current text-muted-foreground',
  [ WAITS ]: 'size-2.5 border-[1.5px] border-foreground/70 text-foreground/70',
} as const;

/** all he said: his pick first, then his notes */
const saidOf = ({ answer }: AskView) => {
  const notes = answer?.notes ?? [];
  const pick =
    answer?.picked ??
    (answer?.youDecide && notes.length === 0 ? 'you decide' : undefined);

  return [
    ...(pick === undefined ? [] : [{ id: 'pick', text: pick }]),
    ...notes.map(({ id, text }) => ({ id, text })),
  ];
};

interface AskListProps {
  active:  AskView | undefined;
  design:  DesignView;
  settled: SettledAsks;
}
