import { useId } from 'react';
import { Button } from '@ui/kit/components/button';
import { Textarea } from '@ui/kit/components/textarea';

import type { AskView, BoardView } from '../../wire/index.ts';
import { hasChoice, hasNotes, isLocked, isSent } from '@/asks/ask-order.ts';
import type { Draft } from '@/asks/drafts.ts';
import { dropDraft, restoreDraft, settleDraft } from '@/asks/drafts.ts';
import { TickButton } from '@/asks/tick-button';
import { addPress, isPressed, noteAsComment } from '@/outbox';
import { offerUndo } from '@/undo';

/**
 * The line under an ask, and its tick: Enter saves the words and ticks, leaving
 * the line only saves them. An ask with no pin
 * takes no answer, so its line writes a comment that belongs to it; any other locked one only keeps the words typed so far.
 */
export const NoteLine = (props: NoteLineProps) => {
  const hintId = useId();
  const { ask } = props;
  const hasDraft = props.line.trim() !== '';
  const canTick = hasDraft || hasChoice(ask) || hasNotes(ask);
  if (ask.isMoved && props.hasBoard)
    return (
      <div className = 'flex flex-col gap-1.5'>
        <Textarea
          aria-describedby = { hintId }
          aria-label = { `answer ${ ask.id } in a comment` }
          className = 'well min-h-11 resize-none rounded-xl px-3 py-3'
          placeholder = 'your answer, as a comment'
          rows = { 1 }
          value = { props.line }
          onBlur = { props.onLeave }
          onChange = { (event) => props.onType(event.target.value) }
          onKeyDown = { (event) => {
            if (
              event.key !== 'Escape' &&
              (event.key !== 'Enter' ||
                event.shiftKey ||
                event.nativeEvent.isComposing)
            )
              return;
            event.preventDefault();
            event.currentTarget.blur();
          } }
        />
        <p className = 'text-xs text-muted-foreground' id = { hintId }>
          Enter saves it as a comment that stays with this ask
        </p>
      </div>
    );
  if (isLocked(ask))
    return props.line ? (
      <p className = 'text-sm'>
        <span className = 'text-muted-foreground'>
          your words, kept and not saved:
        </span>{ ' ' }
        <span className = 'whitespace-pre-wrap select-text'>{ props.line }</span>
      </p>
    ) : null;

  const hint = (() => {
    if (!canTick) {
      if (ask.options.length === 0)
        return 'nothing to tick yet: write your answer';

      return ask.recommend === undefined ? (
        'nothing to tick yet: pick an option or write a note'
      ) : (
        <>
          nothing to tick yet: pick
          <span className = 'max-md:hidden'>
            , write a note, or press Enter for the recommended one
          </span>
          <span className = 'md:hidden'> one, or write a note</span>
        </>
      );
    }
    if (ask.state !== 'open' && !hasDraft) return null;
    if (props.isLast)
      return hasDraft
        ? 'the last open ask: Enter saves this and sends the round'
        : 'the last open ask: its tick sends the round';

    return hasDraft
      ? 'Enter saves this and ticks the ask'
      : 'no answer until you tick it';
  })();

  return (
    <div className = 'note-bar -mx-3.5 -mb-3.5 flex flex-col gap-1.5 rounded-b-2xl px-3.5 pt-2 pb-3.5'>
      <form
        className = 'flex items-end gap-2'
        onSubmit = { (event) => {
          event.preventDefault();
          // with nothing said it takes the recommendation, when there is one
          props.onTick(false);
        } }>
        <Textarea
          aria-label = { `add a note to ${ ask.id }` }
          className = 'well min-h-11 min-w-0 flex-1 resize-none rounded-xl px-3 py-3'
          placeholder = { ask.options.length > 0 ? 'add a note' : 'your answer' }
          rows = { 1 }
          value = { props.line }
          onBlur = { props.onLeave }
          onChange = { (event) => props.onType(event.target.value) }
          onKeyDown = { (event) => {
            if (event.key === 'Escape') event.currentTarget.blur();
            if (
              event.key !== 'Enter' ||
              event.shiftKey ||
              event.nativeEvent.isComposing
            )
              return;
            event.preventDefault();
            if (event.repeat) return;
            if (!(event.metaKey || event.ctrlKey))
              event.currentTarget.form?.requestSubmit();
            else if (hasDraft || !isSent(ask)) props.onTick(true);
          } }
        />
        <TickButton
          ask = { ask }
          canTick = { canTick }
          hasDraft = { hasDraft }
          hintId = { hintId }
          isLast = { props.isLast }
          onTick = { props.onTick }
          onUntick = { props.onUntick }
        />
      </form>
      <p className = 'text-xs text-muted-foreground empty:hidden' id = { hintId }>
        { hint }
      </p>
    </div>
  );
};

/** words typed for a question the designer took away: his to copy, and only he throws them away */
export const LeftDrafts = (props: {
  boards: readonly BoardView[];
  drafts: [string, Draft][];
}) => {
  if (props.drafts.length === 0) return null;
  const draftListJSX = props.drafts.map(([ key, draft ]) => {
    const { ask, board, job, question, text } = draft;
    const hasBoard = props.boards.some(({ file }) => file === board);

    return (
      <li key = { key } className = 'flex flex-col gap-1 text-sm'>
        <p className = 'text-muted-foreground select-text'>{ draft.question }</p>
        <p className = 'whitespace-pre-wrap select-text'>{ draft.text }</p>
        <div className = '-ml-2.5 flex flex-wrap gap-1'>
          { board !== undefined && hasBoard && text.trim() !== '' ? (
            <Button
              size = 'sm'
              variant = 'ghost'
              onClick = { () => {
                addPress(
                  {
                    ...noteAsComment({
                      ask,
                      board,
                      id: draft.key,
                      question,
                      text,
                    }),
                    job,
                  },
                  () => settleDraft(key, draft),
                );
              } }>
              make it a comment on its board
            </Button>
          ) : null }
          <Button
            size = 'sm'
            variant = 'ghost'
            onClick = { () => {
              dropDraft(key);
              offerUndo(`thrown away: your words on ${ ask }`, () =>
                restoreDraft(key, draft, isPressed),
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
      aria-label = 'notes without a question'
      className = 'well mx-2 my-2 flex flex-col gap-2 rounded-2xl px-3.5 py-3'>
      <h2 className = 'text-sm font-medium'>
        not sent: the question is gone from this round
      </h2>
      <ul className = 'flex flex-col gap-3'>{ draftListJSX }</ul>
    </section>
  );
};

interface NoteLineProps {
  ask:      AskView;
  /** its board is on the canvas */
  hasBoard: boolean;
  /** its tick sends the round */
  isLast:   boolean;
  /** the words typed and not saved yet */
  line:     string;
  onLeave:  () => void;
  onTick:   (sendNow: boolean) => void;
  onType:   (text: string) => void;
  onUntick: () => void;
}
