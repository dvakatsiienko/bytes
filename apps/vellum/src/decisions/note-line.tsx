import { Button } from '@ui/kit/components/button';
import { Textarea } from '@ui/kit/components/textarea';

import type { Answer, DecisionView, ScreenView } from '../../wire/index.ts';
import { decisionNameOf } from '../../wire/index.ts';
import {
  hasChoice,
  isHandedOver,
  isLocked,
} from '@/decisions/decision-order.ts';
import type { Draft } from '@/decisions/drafts.ts';
import {
  dropDraft,
  restoreDraft,
  settleDraft,
  useIsKept,
} from '@/decisions/drafts.ts';
import { NOT_KEPT } from '@/drafts';
import type { Words } from '@/drafts';
import { Beside } from '@/drafts/beside';
import { isKeyOf } from '@/keys';
import { addPress, isPressed, noteAsComment } from '@/outbox';
import { TickButton, wakeForRest } from '@/tick';
import { offerUndo } from '@/undo';
import { LinkedWords } from '@/words';

/**
 * The line under a decision, and its tick: the words stay in it, through a reload
 * too, and go with the tick alone. A decision with no pin takes no answer, so Enter
 * there writes a comment that belongs to it; any other locked one only keeps them.
 */
export const NoteLine = (props: NoteLineProps) => {
  const isKept = useIsKept();
  const { decision } = props;
  const hasDraft = props.isUnticked;
  const isAsGiven = !(hasDraft || props.edited);
  const canTick =
    props.line.trim() !== '' || hasChoice(decision) || props.notes.length > 0;
  const canTickNow = canTick && (hasDraft || !props.edited);
  const isTicked = decision.state !== 'open' && isAsGiven;
  // the one line for both, so a pin that comes back while he types leaves it under his hands
  const isComment = decision.isMoved && props.hasScreen;
  if (isLocked(decision) && !isComment)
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

  const placeholder = (() => {
    if (isComment) return 'your answer, as a comment';

    return decision.options.length > 0 ? 'add a note' : 'your answer';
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
          className = 'well max-h-[min(12.5rem,30dvh)] min-h-11 resize-none rounded-xl px-3 py-3 max-md:max-h-[18dvh] max-md:min-h-10 max-md:py-2'
          placeholder = { placeholder }
          rows = { 1 }
          value = { props.line }
          aria-label = {
            isComment
              ? `answer ${ decisionNameOf(decision.id) } in a comment`
              : props.edited
                ? `change your note on ${ decisionNameOf(decision.id) }`
                : `add a note to ${ decisionNameOf(decision.id) }`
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
            else if (hasDraft || !isHandedOver(decision)) props.onTick(true);
            else wakeForRest();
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
              canTick = { canTickNow }
              isHandedOver = { isHandedOver(decision) && isAsGiven }
              isLit = { canTickNow }
              isTicked = { isTicked }
              // what he said, never how it is written: an earlier press that lands changes nothing here
              holding = { JSON.stringify([
                decision.id,
                decision.state,
                decision.answer?.picked,
                decision.answer?.youDecide,
                decision.answer?.notes.map(({ id }) => id),
              ]) }
              onTick = { props.onTick }
              onUntick = { props.onUntick }
            />
          ) }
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
    const { decision, screen, design, question, text } = draft;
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
                      decision,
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
              offerUndo(
                `thrown away: your words on ${ decisionNameOf(decision) }`,
                () => restoreDraft(key, draft, isPressed),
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
  decision:   DecisionView;
  /** other words of this line */
  beside:     Words | undefined;
  /** its screen is on the canvas */
  hasScreen:  boolean;
  /** the given note that stands in the line to be changed */
  edited:     Answer[ 'notes' ][ number ] | undefined;
  /** what stands in the line waits for his tick */
  isUnticked: boolean;
  /** what stands in the line, ticked or not */
  line:       string;
  /** what he said on it that is not in the line */
  notes:      Answer[ 'notes' ];
  /** the words are a comment that belongs to the decision */
  onComment:  () => void;
  /** the words he gave stand again */
  onPutBack:  () => void;
  onTick:     (sendNow: boolean) => void;
  onType:     (text: string) => void;
  onUntick:   () => void;
}
