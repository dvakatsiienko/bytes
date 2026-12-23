import { useId } from 'react';
import { Button } from '@ui/kit/components/button';
import { Textarea } from '@ui/kit/components/textarea';

import type { Answer, AskView, BoardView } from '../../wire/index.ts';
import { hasChoice, isLocked, isSent } from '@/asks/ask-order.ts';
import type { Draft } from '@/asks/drafts.ts';
import { dropDraft, restoreDraft, settleDraft } from '@/asks/drafts.ts';
import { TickButton } from '@/asks/tick-button';
import { addPress, isPressed, noteAsComment } from '@/outbox';
import { offerUndo } from '@/undo';

/**
 * The line under an ask, and its tick. What he said stays in it, to read and to
 * change; words he typed stay through a reload too, and go with the tick alone. An ask with no pin takes no answer, so Enter
 * there writes a comment that belongs to it; any other locked one only keeps them.
 */
export const NoteLine = (props: NoteLineProps) => {
  const hintId = useId();
  const { ask } = props;
  const hasDraft = props.isUnticked;
  const canTick =
    props.line.trim() !== '' || hasChoice(ask) || props.notes.length > 0;
  // the one line for both, so a pin that comes back while he types leaves it under his hands
  const isComment = ask.isMoved && props.hasBoard;
  if (isLocked(ask) && !isComment)
    return props.line ? (
      <p className = 'text-sm'>
        <span className = 'text-muted-foreground'>
          your words, kept and not saved:
        </span>{ ' ' }
        <span className = 'whitespace-pre-wrap select-text'>{ props.line }</span>
      </p>
    ) : null;

  const hint = (() => {
    if (isComment)
      return 'Enter saves it as a comment that stays with this ask';
    if (!canTick && ask.state !== 'open')
      return 'nothing left to tick: write a note or pick an option';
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
    if (ask.state !== 'open') {
      if (!hasDraft) return null;
      const stands = props.isGivenChanged
        ? 'changed, not sent: the designer has your old words'
        : 'changed, not ticked: your old words stand';

      return props.isLast ? `${ stands }. Enter sends the new ones` : stands;
    }
    if (!props.isLast) return null;

    return hasDraft
      ? 'the last open ask: Enter saves this and sends the round'
      : 'the last open ask: its tick sends the round';
  })();

  const placeholder = (() => {
    if (isComment) return 'your answer, as a comment';

    return ask.options.length > 0 ? 'add a note' : 'your answer';
  })();

  return (
    <div className = 'note-bar -mx-3.5 -mb-3.5 flex flex-col gap-1.5 rounded-b-2xl px-3.5 pt-2 pb-3.5'>
      <form
        className = 'flex flex-col gap-2'
        onSubmit = { (event) => {
          event.preventDefault();
          // with nothing said it takes the recommendation, when there is one
          if (!isComment) props.onTick(false);
        } }>
        <Textarea
          aria-describedby = { hintId }
          className = 'well max-h-[min(12.5rem,30dvh)] min-h-11 resize-none rounded-xl px-3 py-3 max-md:max-h-[18dvh]'
          placeholder = { placeholder }
          rows = { 1 }
          value = { props.line }
          aria-label = {
            isComment
              ? `answer ${ ask.id } in a comment`
              : `your note on ${ ask.id }`
          }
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
            if (isComment) {
              props.onComment();
              event.currentTarget.blur();
            } else if (!(event.metaKey || event.ctrlKey))
              event.currentTarget.form?.requestSubmit();
            else if (hasDraft || !isSent(ask)) props.onTick(true);
          } }
        />
        <div className = 'flex items-center gap-3 empty:hidden'>
          { isComment ? null : (
            <TickButton
              ask = { ask }
              canTick = { canTick }
              hasDraft = { hasDraft }
              hintId = { hintId }
              isLast = { props.isLast }
              onTick = { props.onTick }
              onUntick = { props.onUntick }
            />
          ) }
          <p className = 'text-xs text-muted-foreground empty:hidden' id = { hintId }>
            { hint }
          </p>
          { hasDraft && ask.state !== 'open' && !isComment ? (
            <Button
              className = 'ml-auto shrink-0'
              size = 'sm'
              type = 'button'
              variant = 'ghost'
              onClick = { props.onPutBack }>
              undo the change
            </Button>
          ) : null }
        </div>
      </form>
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
  ask:            AskView;
  /** its board is on the canvas */
  hasBoard:       boolean;
  /** he changes words the designer has */
  isGivenChanged: boolean;
  /** its tick sends the round */
  isLast:         boolean;
  /** what stands in the line waits for his tick */
  isUnticked:     boolean;
  /** what stands in the line, ticked or not */
  line:           string;
  /** what he said on it that is not in the line */
  notes:          Answer[ 'notes' ];
  /** the words are a comment that belongs to the ask */
  onComment:      () => void;
  /** the words he gave stand again */
  onPutBack:      () => void;
  onTick:         (sendNow: boolean) => void;
  onType:         (text: string) => void;
  onUntick:       () => void;
}
