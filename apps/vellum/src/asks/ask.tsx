import type { ComponentProps } from 'react';
import { Button } from '@ui/kit/components/button';
import { Kbd } from '@ui/kit/components/kbd';
import { CheckIcon, MapPinOffIcon } from 'lucide-react';

import type { ScreenView } from '../../wire/index.ts';
import { commentPath, screenPath } from '../../wire/index.ts';
import { AskLink } from '@/asks/ask-link';
import { isLocked, isOwnAnswer, isRead } from '@/asks/ask-order.ts';
import { reopenAsk } from '@/asks/client.ts';
import { draftKey, useDrafts } from '@/asks/drafts.ts';
import { NoteLine } from '@/asks/note-line';
import { clockOf, wholeTimeOf } from '@/clock';
import { hintOf, keysOf } from '@/keys';
import { handleLinkClick } from '@/nav';
import { ignoreRepeat } from '@/tick';
import { LinkedWords, plainWords, WordCard } from '@/words';

/** one ask, open: its options, its notes and what became of the answer */
export const Ask = (props: AskProps) => {
  const { beside } = useDrafts()[ draftKey(props.design, props.ask) ] ?? {};
  const picked = props.ask.answer?.pick ?? null;
  const lostPick = picked === null ? props.ask.answer?.picked : null;

  const optionListJSX = props.ask.options.map((option, index) => {
    return (
      <Choice
        key = { option }
        digit = { keysOf('option')[ index ] }
        isDisabled = { isLocked(props.ask) }
        isPicked = { picked === index }
        isRecommended = { index === props.ask.recommend }
        onPick = { () => props.onPick(index) }>
        { option }
      </Choice>
    );
  });

  const noteListJSX = props.notes.map((note) => {
    const canChange = !(
      isLocked(props.ask) ||
      props.edited ||
      note.isSent === undefined
    );

    return (
      <li key = { note.id } className = 'text-sm'>
        <div className = '-mr-2 flex min-h-7 items-center text-xs text-muted-foreground'>
          <time
            className = 'mr-auto tabular-nums'
            dateTime = { note.at }
            title = { wholeTimeOf(note.at) }>
            { clockOf(note.at) }
          </time>
          { props.unsavedNotes.has(note.id) ? (
            <span className = 'mr-2 text-destructive'>not saved yet</span>
          ) : null }
          { canChange ? (
            <>
              <NoteButton
                name = 'edit'
                note = { note.text }
                onPress = { () => props.onEdit(note.id) }
              />
              <NoteButton
                name = 'delete'
                note = { note.text }
                onPress = { () => props.onDelete(note.id) }
              />
            </>
          ) : null }
        </div>
        <p className = 'wrap-anywhere whitespace-pre-wrap select-text'>
          <LinkedWords>{ note.text }</LinkedWords>
        </p>
      </li>
    );
  });

  const statusJSX = (() => {
    switch (props.ask.state) {
      case 'open':
        return null;
      case 'cleared':
        return <span>its round is over and its replies are cleared</span>;
      case 'answered':
        return props.isUnsaved ? <span>not saved yet</span> : null;
      case 'read':
        return null;
      case 'applied':
        return (
          <span>
            applied in{ ' ' }
            <a
              className = 'font-medium text-foreground underline'
              href = {
                props.screen
                  ? screenPath(props.design, props.screen.name)
                  : undefined
              }
              onClick = { handleLinkClick }>
              { props.ask.applied?.in }
            </a>
          </span>
        );
      default:
        return props.ask.state satisfies never;
    }
  })();

  // one the designer has not read is taken back by its tick
  const canReopen = isRead(props.ask) && !isLocked(props.ask);

  return (
    // a link the Tab key reaches comes to rest over the note's bar, not under it
    <div className = 'flex flex-col gap-3.5 px-3.5 pb-3.5 [&_[data-link]]:scroll-mb-40'>
      <AskLink
        ask = { props.ask.id }
        className = '-mt-1.5 self-start text-xs text-muted-foreground underline-offset-2 hover:text-foreground hover:underline'
        design = { props.design }
        isCurrent = { false }>
        on { props.screen?.title ?? props.ask.screen }
      </AskLink>
      { props.ask.isMoved ? (
        <output className = 'well flex gap-2 rounded-xl px-3 py-2.5 text-sm'>
          <MapPinOffIcon aria-hidden className = 'mt-0.5 size-4 shrink-0' />
          { props.screen ? (
            <span>
              <span className = 'font-medium'>its spot is gone</span>, the
              designer marks it anew. You can answer below meanwhile
            </span>
          ) : (
            <span>
              <span className = 'font-medium'>its screen is gone</span>: the
              designer took it away. The decision is locked until the screen is
              back; the others go on without it
            </span>
          ) }
        </output>
      ) : null }
      <AnsweredIn design = { props.design } numbers = { props.answeredIn } />
      <ol className = 'flex flex-col gap-2'>
        { optionListJSX }
        <Choice
          digit = { hintOf('youDecide') }
          isDisabled = { isLocked(props.ask) }
          isPicked = {
            props.ask.answer?.youDecide === true || isOwnAnswer(props.ask)
          }
          onPick = { () => props.onPick('you decide') }>
          you decide
        </Choice>
      </ol>
      { lostPick ? (
        <p className = 'text-sm'>
          you picked «<LinkedWords>{ lostPick }</LinkedWords>», which is no longer
          an option; ticked, it still goes in those words
        </p>
      ) : null }
      { props.ask.why ? <WordCard name = 'why'>{ props.ask.why }</WordCard> : null }
      { noteListJSX.length > 0 ? (
        <ol aria-label = 'notes' className = 'flex flex-col gap-1.5'>
          { noteListJSX }
        </ol>
      ) : null }
      <NoteLine
        ask = { props.ask }
        beside = { beside }
        edited = { props.edited }
        hasScreen = { props.screen !== undefined }
        isUnticked = { props.isUnticked }
        line = { props.line }
        notes = { props.notes }
        onComment = { props.onComment }
        onPutBack = { props.onPutBack }
        onTick = { props.onTick }
        onType = { props.onType }
        onUntick = { props.onUntick }
      />
      { (statusJSX || canReopen) && !props.ask.isMoved ? (
        <div className = 'flex items-center gap-2 text-sm text-muted-foreground'>
          { statusJSX }
          { canReopen ? (
            <Button
              className = 'ml-auto'
              size = 'sm'
              variant = 'ghost'
              onClick = { () => reopenAsk(props.design, props.ask) }>
              reopen
            </Button>
          ) : null }
        </div>
      ) : null }
    </div>
  );
};

interface AskProps extends Omit<
  ComponentProps<typeof NoteLine>,
  'beside' | 'hasScreen'
> {
  /** the comments he answered it in */
  answeredIn:   readonly number[];
  screen:       ScreenView | undefined;
  /** the design's name, the first segment of every link */
  design:       string;
  /** a note he gave is taken away */
  onDelete:     (note: string) => void;
  /** a note he gave goes back into the line, to be changed */
  onEdit:       (note: string) => void;
  onPick:       (choice: number | 'you decide') => void;
  /** something he pressed on it did not reach the server */
  isUnsaved:    boolean;
  /** the ids of what the server does not have */
  unsavedNotes: ReadonlySet<string>;
}

const NoteButton = (props: {
  name:    string;
  note:    string;
  onPress: () => void;
}) => {
  return (
    <Button
      aria-label = { `${ props.name } your note: ${ props.note.slice(0, 60) }` }
      className = 'h-7 scroll-mb-40 px-2 text-xs'
      size = 'sm'
      variant = 'ghost'
      onClick = { props.onPress }>
      { props.name }
    </Button>
  );
};

/** he wrote it as a comment while the ask had no pin: the way to those words */
const AnsweredIn = (props: { design: string; numbers: readonly number[] }) => {
  if (props.numbers.length === 0) return null;
  const linkListJSX = props.numbers.map((number) => {
    return (
      <a
        key = { number }
        className = 'ml-1 rounded-sm font-medium underline underline-offset-2 outline-none hover:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring'
        href = { commentPath(props.design, number) }
        onClick = { handleLinkClick }>
        #{ number }
      </a>
    );
  });

  return <p className = 'text-sm'>you answered in{ linkListJSX }</p>;
};

/** one thing he can pick, with its key; pressed again it is taken back */
const Choice = (props: ChoiceProps) => {
  return (
    <li>
      <Button
        aria-pressed = { props.isPicked }
        className = 'key h-auto min-h-11 w-full justify-start gap-3 rounded-xl py-2.5 pr-3.5 pl-3 text-left whitespace-normal'
        disabled = { props.isDisabled }
        variant = 'ghost'
        onClick = { props.onPick }
        onKeyDown = { ignoreRepeat }
        // the press leaves the focus in the line, so its words go with the pick, in one save
        onMouseDown = { (event) => event.preventDefault() }>
        <Kbd>
          { props.isPicked ? (
            <CheckIcon aria-hidden strokeWidth = { 3.5 } />
          ) : (
            props.digit
          ) }
        </Kbd>
        { /* a button holds no link: the address in it is short, and whole in its hint */ }
        <span
          className = 'min-w-0 flex-1 wrap-break-word'
          title = {
            plainWords(props.children) === props.children
              ? undefined
              : props.children
          }>
          { plainWords(props.children) }
        </span>
        { props.isRecommended ? (
          <span className = 'shrink-0 text-xs text-muted-foreground'>
            recommended
          </span>
        ) : null }
      </Button>
    </li>
  );
};

interface ChoiceProps {
  children:       string;
  digit:          string | undefined;
  isDisabled:     boolean;
  isPicked:       boolean;
  isRecommended?: boolean;
  onPick:         () => void;
}
