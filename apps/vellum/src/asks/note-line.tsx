import { useId } from 'react';
import { Button } from '@ui/kit/components/button';
import { Textarea } from '@ui/kit/components/textarea';

import type { Answer, AskView, ScreenView } from '../../wire/index.ts';
import { hasChoice, isLocked, isRepicked, isSent } from '@/asks/ask-order.ts';
import type { Draft } from '@/asks/drafts.ts';
import {
  dropDraft,
  restoreDraft,
  settleDraft,
  useIsKept,
} from '@/asks/drafts.ts';
import { NOT_KEPT } from '@/drafts';
import type { Words } from '@/drafts';
import { Beside } from '@/drafts/beside';
import { isKeyOf, spokenOf } from '@/keys';
import { addPress, isPressed, noteAsComment } from '@/outbox';
import { TickButton } from '@/tick';
import { offerUndo } from '@/undo';
import { LinkedWords } from '@/words';

/**
 * The line under an ask, and its tick: the words stay in it, through a reload
 * too, and go with the tick alone. An ask with no pin takes no answer, so Enter
 * there writes a comment that belongs to it; any other locked one only keeps them.
 */
export const NoteLine = (props: NoteLineProps) => {
  const hintId = useId();
  const isKept = useIsKept();
  const { ask } = props;
  const hasDraft = props.isUnticked;
  const isAsGiven = !(hasDraft || props.edited);
  const canTick =
    props.line.trim() !== '' || hasChoice(ask) || props.notes.length > 0;
  // he took it back and said nothing new: what sends is the button that tells it
  const isTakenBack =
    ask.answer?.sentPick !== undefined && !(hasChoice(ask) || hasDraft);
  const sends = (() => {
    if (!props.isLast || !canTick || isTakenBack) return undefined;

    return ask.state === 'open' ? 'send the round' : 'send the change';
  })();
  // the one line for both, so a pin that comes back while he types leaves it under his hands
  const isComment = ask.isMoved && props.hasScreen;
  if (isLocked(ask) && !isComment)
    return (
      <>
        { props.line ? (
          <p className = 'text-sm'>
            <span className = 'text-muted-foreground'>
              your words, kept and not saved:
            </span>{ ' ' }
            <span className = 'whitespace-pre-wrap select-text'>
              <LinkedWords>{ props.line }</LinkedWords>
            </span>
          </p>
        ) : null }
        <Beside words = { props.beside } />
      </>
    );

  const hint = (() => {
    if (isComment)
      return `${ spokenOf('save') } saves it as a comment that stays with this decision`;
    if (!canTick && (props.edited || ask.state !== 'open'))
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
            , write a note, or press { spokenOf('tick') } for the recommended one
          </span>
          <span className = 'md:hidden'> one, or write a note</span>
        </>
      );
    }
    if (props.edited) {
      if (!hasDraft)
        return 'change your note: the old one stands until you tick';
      const stands = props.edited.isSent
        ? 'changed, not sent: what you sent before still counts'
        : 'changed, not ticked: your old words stand';

      return props.isLast
        ? `${ stands }. ${ spokenOf('save') } sends the new ones`
        : stands;
    }
    if (isRepicked(ask))
      return props.isLast
        ? 'changed: the tick sends your new answer'
        : 'changed: tick it, and the new answer goes with the next send';

    return null;
  })();

  const placeholder = (() => {
    if (isComment) return 'your answer, as a comment';

    return ask.options.length > 0 ? 'add a note' : 'your answer';
  })();

  return (
    <div className = 'note-bar -mx-3.5 -mb-3.5 flex flex-col gap-1.5 rounded-b-2xl px-3.5 pt-2 pb-3.5 max-md:pt-1 max-md:pb-2'>
      <form
        className = 'flex flex-col gap-2 max-md:gap-1'
        onSubmit = { (event) => {
          event.preventDefault();
          // with nothing said it takes the recommendation, when there is one
          if (!isComment) props.onTick(false);
        } }>
        <Textarea
          aria-describedby = { hintId }
          className = 'well max-h-[min(12.5rem,30dvh)] min-h-11 resize-none rounded-xl px-3 py-3 max-md:max-h-[18dvh] max-md:min-h-10 max-md:py-2'
          placeholder = { placeholder }
          rows = { 1 }
          value = { props.line }
          aria-label = {
            isComment
              ? `answer ${ ask.id } in a comment`
              : props.edited
                ? `change your note on ${ ask.id }`
                : `add a note to ${ ask.id }`
          }
          onChange = { (event) => props.onType(event.target.value) }
          onKeyDown = { (event) => {
            if (isKeyOf(event, 'back')) {
              event.currentTarget.blur();
              // nothing in it is changed yet, so nothing is thrown away
              if (props.edited && !hasDraft) props.onPutBack();
            }
            if (
              !isKeyOf(event, 'save') ||
              isKeyOf(event, 'newLine') ||
              event.nativeEvent.isComposing
            )
              return;
            event.preventDefault();
            if (event.repeat) return;
            if (isComment) {
              props.onComment();
              event.currentTarget.blur();
            } else if (!isKeyOf(event, 'send'))
              event.currentTarget.form?.requestSubmit();
            else if (hasDraft || !isSent(ask)) props.onTick(true);
          } }
        />
        { !isKept && hasDraft ? (
          <p className = 'text-sm text-destructive' role = 'alert'>
            { NOT_KEPT }
          </p>
        ) : null }
        <Beside words = { props.beside } />
        <div className = 'flex items-center gap-3 empty:hidden'>
          { isComment ? null : (
            <TickButton
              canTick = { canTick && (hasDraft || !props.edited) }
              hintId = { hintId }
              isSent = { isSent(ask) && isAsGiven }
              isTicked = { ask.state !== 'open' && isAsGiven }
              sends = { sends }
              // what he said, never how it is written: an earlier press that lands changes nothing here
              holding = { JSON.stringify([
                ask.id,
                ask.state,
                ask.answer?.picked,
                ask.answer?.youDecide,
                ask.answer?.notes.map(({ id }) => id),
              ]) }
              onTick = { props.onTick }
              onUntick = { props.onUntick }
            />
          ) }
          <p className = 'text-xs text-muted-foreground empty:hidden' id = { hintId }>
            { hint }
          </p>
          { props.edited && !isComment ? (
            <Button
              className = 'ml-auto shrink-0'
              size = 'sm'
              type = 'button'
              variant = 'ghost'
              onClick = { props.onPutBack }>
              keep the old words
            </Button>
          ) : null }
        </div>
      </form>
    </div>
  );
};

/** words typed for a question the designer took away: his to copy, and only he throws them away */
export const LeftDrafts = (props: {
  screens: readonly ScreenView[];
  drafts:  [string, Draft][];
}) => {
  if (props.drafts.length === 0) return null;
  const draftListJSX = props.drafts.map(([ key, draft ]) => {
    const { ask, screen, design, question, text } = draft;
    const hasScreen = props.screens.some(({ file }) => file === screen);

    return (
      <li key = { key } className = 'flex flex-col gap-1 text-sm'>
        <p className = 'text-muted-foreground select-text'>
          <LinkedWords>{ draft.question }</LinkedWords>
        </p>
        <p className = 'whitespace-pre-wrap select-text'>
          <LinkedWords>{ draft.text }</LinkedWords>
        </p>
        <div className = '-ml-2.5 flex flex-wrap gap-1'>
          { screen !== undefined && hasScreen && text.trim() !== '' ? (
            <Button
              size = 'sm'
              variant = 'ghost'
              onClick = { () => {
                addPress(
                  {
                    ...noteAsComment({
                      ask,
                      screen,
                      id: draft.key,
                      question,
                      text,
                    }),
                    design,
                  },
                  () => settleDraft(key, draft),
                );
              } }>
              make it a comment on its screen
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
  ask:        AskView;
  /** other words of this line */
  beside:     Words | undefined;
  /** its screen is on the canvas */
  hasScreen:  boolean;
  /** the given note that stands in the line to be changed */
  edited:     Answer[ 'notes' ][ number ] | undefined;
  /** its tick sends the round */
  isLast:     boolean;
  /** what stands in the line waits for his tick */
  isUnticked: boolean;
  /** what stands in the line, ticked or not */
  line:       string;
  /** what he said on it that is not in the line */
  notes:      Answer[ 'notes' ];
  /** the words are a comment that belongs to the ask */
  onComment:  () => void;
  /** the words he gave stand again */
  onPutBack:  () => void;
  onTick:     (sendNow: boolean) => void;
  onType:     (text: string) => void;
  onUntick:   () => void;
}
