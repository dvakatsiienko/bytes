import { useRef } from 'react';
import { cn } from 'cn';
import { CheckCheckIcon, CheckIcon } from 'lucide-react';

import type { DecisionView, DesignView } from '../../wire/index.ts';
import {
  answeredIn,
  decisionKeyOf,
  decisionNameOf,
  decisionPath,
  designPath,
} from '../../wire/index.ts';
import { useUnsavedDecisions } from '@/decisions/client.ts';
import { Decision } from '@/decisions/decision';
import { DecisionLink } from '@/decisions/decision-link';
import {
  hasChoice,
  isLocked,
  nextOpenDecision,
  shownDecisions,
} from '@/decisions/decision-order.ts';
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
} from '@/decisions/drafts.ts';
import { focusLineOf } from '@/decisions/focus-line.ts';
import { addLateWords } from '@/decisions/late-words.ts';
import type { TickedDecision } from '@/decisions/late-words.ts';
import { LeftDrafts } from '@/decisions/note-line';
import { restOverLine } from '@/decisions/over-the-line.ts';
import type { SettledDecisions } from '@/decisions/settled.ts';
import { useDecisionKeys } from '@/decisions/use-decision-keys.ts';
import { useSaveAnswer } from '@/decisions/use-save-answer.ts';
import { useRowKeys } from '@/keys';
import { handleRowClick, useInSight } from '@/nav';
import { isPressed } from '@/outbox';
import { FOLDING, FoldMark, ROW } from '@/rows';
import { useLateWords } from '@/tick';
import { offerUndo } from '@/undo';
import { LinkedWords, plainWords } from '@/words';

/**
 * The round's decisions, one open at a time. A question is text to read, copy or have
 * read aloud, so it is never inside a link: a click anywhere on a closed row
 * opens it, a drag over its words selects them.
 */
export const DecisionList = (props: DecisionListProps) => {
  const drafts = useDrafts();
  const { active, design, settled } = props;
  const designName = design.name;
  const lateWords = useLateWords<TickedDecision>((ticked, words) =>
    addLateWords(designName, design.decisions, ticked, words),
  );
  const { comment, deleteNote, hasWords, pick, tick, untick } = useSaveAnswer(
    design,
    (decision, note) => lateWords({ decision, note }),
  );
  const unsaved = useUnsavedDecisions(designName);
  const foldPath = designPath(designName);
  useRowKeys(foldPath);
  useDecisionKeys({ hasWords, designName, pick, settled, tick });

  // the whole questions make a long list: a decision opened by a key shows its tick too, and stays when others come over it
  const activeRef = useRef<HTMLLIElement>(null);
  useInSight(
    activeRef,
    active &&
      `${ active.id } ${ settled.isShown } ${ active.answer?.notes.length ?? 0 }`,
    restOverLine,
  );

  // with none open the lamp shows where to begin
  const next = active ? undefined : nextOpenDecision(design.decisions);

  const shown = shownDecisions(design.decisions, settled.hidden, active?.id);
  const decisionListJSX = shown.map((decision) => {
    const isActive = decision.id === active?.id;
    // under a cleared one they stand above the list, with what he can do with them
    const draft =
      decision.state === 'cleared'
        ? undefined
        : drafts[ draftKey(designName, decision) ];
    const line = lineOf(decision, draft);
    const said = answeredIn(decision, design);
    const word = wordOf(
      decision,
      said,
      design.screens.some(({ file }) => file === decision.screen),
    );
    // done with: the question on one line, his answer whole under it
    const isBrief =
      !(isActive || decision.isMoved) &&
      decision.state !== 'open' &&
      saidOf(decision).length > 0;
    const called = decisionNameOf(decision.id);
    const name = decision.applied
      ? `${ called }, ${ decision.applied.in }`
      : called;

    return (
      // by keyboard its link opens it, and the arrow keys
      // oxlint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-noninteractive-element-interactions
      <li
        key = { decision.id }
        ref = { isActive ? activeRef : undefined }
        data-row
        data-decision = { decision.id }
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
            : (event) =>
                handleRowClick(event, decisionPath(designName, decision.id))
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
              ? (event) => handleRowClick(event, foldPath, true)
              : undefined
          }>
          <DecisionLink
            isRow
            decision = { decision.id }
            design = { designName }
            isCurrent = { isActive }
            className = { cn(
              'flex items-center gap-2 px-3.5 text-xs text-muted-foreground hover:text-foreground',
              isBrief ? 'h-9 shrink-0 pr-2' : 'pt-3 pb-1',
            ) }>
            <StateMark
              decision = { decision }
              isActive = { isActive }
              isNext = { decision.id === next }
            />
            <span
              className = { cn('font-medium tabular-nums', isBrief && 'sr-only') }>
              { isBrief ? name : called }
            </span>
            { word ? <span className = 'ml-auto'>{ word }</span> : null }
            { isActive ? null : (
              <UnsavedMark
                hasError = { unsaved.decisions.has(decisionKeyOf(decision.id)) }
                hasWords = { isUnticked(decision, draft) }
              />
            ) }
            { isBrief ? null : (
              <FoldMark
                className = { word ? undefined : 'ml-auto' }
                isOpen = { isActive }
              />
            ) }
          </DecisionLink>
          <p
            data-question
            title = { isBrief ? `${ decision.question }\n${ name }` : undefined }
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
              plainWords(decision.question)
            ) : (
              <LinkedWords>{ decision.question }</LinkedWords>
            ) }
          </p>
          { isBrief ? <FoldMark className = 'ml-2' isOpen = { false } /> : null }
        </div>
        { isBrief ? (
          <div
            data-said
            className = '-mt-1 flex flex-col gap-1 pr-3.5 pb-2.5 pl-8.5 text-sm wrap-anywhere whitespace-pre-wrap select-text'>
            { saidOf(decision).map(({ id, text }, index) => {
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
          <Decision
            answeredIn = { said }
            decision = { decision }
            design = { design.name }
            edited = { editedIn(decision, draft) }
            isUnsaved = { unsaved.decisions.has(decisionKeyOf(decision.id)) }
            isUnticked = { isUnticked(decision, draft) }
            line = { line }
            notes = { notesBeside(decision, draft) }
            unsavedNotes = { unsaved.ids }
            screen = { design.screens.find(
              (screen) => screen.file === decision.screen,
            ) }
            onComment = { () => comment(decision) }
            onDelete = { (note) => deleteNote(decision, note) }
            onEdit = { (note) => {
              editNote(designName, decision, note);
              focusLineOf(decision.id);
            } }
            onPick = { (choice) => pick(decision, choice) }
            onPutBack = { () => {
              if (!draft) return;
              dropDraft(draftKey(designName, decision));
              if (!isUnticked(decision, draft)) return;
              offerUndo(`your change on ${ called } is thrown away`, () =>
                restoreDraft(draftKey(designName, decision), draft, isPressed),
              );
            } }
            onTick = { (sendNow) => tick(decision, sendNow) }
            onType = { (text) => typeDraft(designName, decision, text) }
            onUntick = { () => untick(decision) }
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
            !design.decisions.some(
              (decision) =>
                decision.state !== 'cleared' &&
                draftKey(designName, decision) === key,
            ),
        ) }
      />
      <ol>{ decisionListJSX }</ol>
    </>
  );
};

/** what waits on a decision he has left: a press the server did not hear, or words that wait for the tick */
const UnsavedMark = (props: { hasError: boolean; hasWords: boolean }) => {
  if (props.hasError)
    return <span className = 'text-destructive'>your answer is not saved</span>;

  return props.hasWords ? (
    <span className = 'font-medium text-foreground'>words, not ticked</span>
  ) : null;
};

/** where the decision stands, as a shape with its name on hover; the open one has the line to its spot begin here */
const StateMark = (props: {
  decision: DecisionView;
  isActive: boolean;
  isNext:   boolean;
}) => {
  const { decision, isActive } = props;
  if (isLocked(decision))
    return (
      <span
        aria-hidden
        className = 'size-3 shrink-0 rounded-full border border-dashed border-current'
      />
    );
  const reach = reachOf(decision);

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
            hasChoice(decision) &&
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
const wordOf = (
  decision: DecisionView,
  said: readonly number[],
  hasScreen: boolean,
) => {
  if (decision.isMoved && said.length > 0)
    return `you answered in ${ said.map((number) => `#${ number }`).join(', ') }`;
  if (decision.isMoved && decision.state === 'open')
    return hasScreen ? 'its spot is gone' : 'the designer took its screen away';
  if (decision.state === 'cleared') return 'cleared';

  // locked, it has no mark that says it
  return decision.isMoved ? reachOf(decision) : undefined;
};

const WAITS = 'waits for you';

/** how far the answer came that the designer has, also while he picks another; with none it waits for him */
const reachOf = ({ stand, told }: DecisionView) => {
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
const saidOf = ({ answer }: DecisionView) => {
  const notes = answer?.notes ?? [];
  const pick =
    answer?.picked ??
    (answer?.youDecide && notes.length === 0 ? 'you decide' : undefined);

  return [
    ...(pick === undefined ? [] : [{ id: 'pick', text: pick }]),
    ...notes.map(({ id, text }) => ({ id, text })),
  ];
};

interface DecisionListProps {
  active:  DecisionView | undefined;
  design:  DesignView;
  settled: SettledDecisions;
}
