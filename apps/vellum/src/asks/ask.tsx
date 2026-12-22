import type { ComponentProps } from 'react';
import { Button } from '@ui/kit/components/button';
import { Kbd } from '@ui/kit/components/kbd';
import { cn } from 'cn';
import { MapPinOffIcon } from 'lucide-react';

import type { BoardView } from '../../wire/index.ts';
import { boardPath } from '../../wire/index.ts';
import { AskLink } from '@/asks/ask-link';
import { ignoreRepeat, isLocked, isSent } from '@/asks/ask-order.ts';
import { reopenAsk } from '@/asks/client.ts';
import { NoteLine } from '@/asks/note-line';
import { clockOf } from '@/clock';
import { handleLinkClick } from '@/nav';

/** one ask, open: its options, its notes and what became of the answer */
export const Ask = (props: AskProps) => {
  const picked = props.ask.answer?.pick ?? null;
  const lostPick = picked === null ? props.ask.answer?.picked : null;

  const optionListJSX = props.ask.options.map((option, index) => {
    return (
      <Choice
        key = { option }
        digit = { index + 1 }
        isDisabled = { isLocked(props.ask) }
        isPicked = { picked === index }
        isRecommended = { index === props.ask.recommend }
        onPick = { () => props.onPick(index) }>
        { option }
      </Choice>
    );
  });

  const noteListJSX = (props.ask.answer?.notes ?? []).map((note) => {
    return (
      <li key = { note.id } className = 'text-sm whitespace-pre-wrap'>
        <time
          className = 'mr-2 text-xs text-muted-foreground tabular-nums'
          dateTime = { note.at }>
          { clockOf(note.at) }
        </time>
        <span className = 'select-text'>{ note.text }</span>
        { props.unsavedNotes.has(note.id) ? (
          <span className = 'ml-2 text-xs text-destructive'>not saved yet</span>
        ) : null }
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
        if (props.isUnsaved) return <span>ready — not saved yet</span>;

        return props.ask.isStaged ? (
          <span>ready — it goes with the next handover</span>
        ) : (
          <span>sent — the designer has not read it yet</span>
        );
      case 'read':
        return <span>read by the designer</span>;
      case 'applied':
        return (
          <span>
            applied in{ ' ' }
            <a
              className = 'font-medium text-foreground underline'
              href = {
                props.board ? boardPath(props.job, props.board.name) : undefined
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

  return (
    <div className = 'flex flex-col gap-3 px-5 pb-4'>
      <AskLink
        ask = { props.ask.id }
        className = '-mt-1 self-start text-xs text-muted-foreground underline-offset-2 hover:text-foreground hover:underline'
        isCurrent = { false }
        job = { props.job }>
        on { props.board?.title ?? props.ask.board }
      </AskLink>
      { props.ask.isMoved ? (
        <output className = 'flex gap-2 rounded-md border border-dashed px-3 py-2 text-sm'>
          <MapPinOffIcon aria-hidden className = 'mt-0.5 size-4 shrink-0' />
          { props.board ? (
            <span>
              <span className = 'font-medium'>target moved</span> — the pinned
              element is gone from this board's current version. The ask is
              locked until the designer pins it again; the view shows the whole
              board
            </span>
          ) : (
            <span>
              <span className = 'font-medium'>its board is gone</span> — the
              designer took it away. The ask is locked until the board is back;
              the others go on without it
            </span>
          ) }
        </output>
      ) : null }
      <ol className = 'flex flex-col gap-1.5'>
        { optionListJSX }
        <Choice
          digit = { 0 }
          isDisabled = { isLocked(props.ask) }
          isPicked = { props.ask.answer?.youDecide === true }
          onPick = { () => props.onPick('you decide') }>
          you decide
        </Choice>
      </ol>
      { lostPick ? (
        <p className = 'text-sm'>
          you picked «{ lostPick }», which is no longer an option; ticked, it
          still goes in those words
        </p>
      ) : null }
      { props.ask.why ? (
        <p className = 'text-sm text-muted-foreground'>
          <span className = 'text-foreground'>why the recommendation:</span>{ ' ' }
          { props.ask.why }
        </p>
      ) : null }
      { noteListJSX.length > 0 ? (
        <ol aria-label = 'notes' className = 'flex flex-col gap-1.5 border-l pl-3'>
          { noteListJSX }
        </ol>
      ) : null }
      <NoteLine
        ask = { props.ask }
        isLast = { props.isLast }
        line = { props.line }
        onLeave = { props.onLeave }
        onTick = { props.onTick }
        onType = { props.onType }
        onUntick = { props.onUntick }
      />
      { statusJSX && !props.ask.isMoved ? (
        <div className = 'flex items-center gap-2 text-sm text-muted-foreground'>
          { statusJSX }
          { isLocked(props.ask) || !isSent(props.ask) ? null : (
            <Button
              className = 'ml-auto'
              size = 'sm'
              variant = 'ghost'
              onClick = { () => reopenAsk(props.job, props.ask) }>
              reopen
            </Button>
          ) }
        </div>
      ) : null }
    </div>
  );
};

interface AskProps extends ComponentProps<typeof NoteLine> {
  board:        BoardView | undefined;
  /** the job's name, the first segment of every link */
  job:          string;
  onPick:       (choice: number | 'you decide') => void;
  /** something he pressed on it did not reach the server */
  isUnsaved:    boolean;
  /** the ids of what the server does not have */
  unsavedNotes: ReadonlySet<string>;
}

/** one thing he can pick, with its key; pressed again it is taken back */
const Choice = (props: ChoiceProps) => {
  return (
    <li>
      <Button
        aria-pressed = { props.isPicked }
        className = 'h-auto w-full justify-start gap-2.5 py-2 text-left whitespace-normal'
        disabled = { props.isDisabled }
        variant = { props.isPicked ? 'default' : 'outline' }
        onClick = { props.onPick }
        onKeyDown = { ignoreRepeat }
        // the press leaves the focus in the line, so its words go with the pick, in one save
        onMouseDown = { (event) => event.preventDefault() }>
        <Kbd
          className = {
            props.isPicked
              ? 'bg-primary-foreground/20 text-primary-foreground'
              : ''
          }>
          { props.digit }
        </Kbd>
        <span className = 'min-w-0 flex-1 wrap-break-word'>{ props.children }</span>
        { props.isRecommended ? (
          <span
            className = { cn(
              'shrink-0 text-xs',
              props.isPicked ? 'text-primary-foreground/80' : 'text-loupe',
            ) }>
            recommended
          </span>
        ) : null }
      </Button>
    </li>
  );
};

interface ChoiceProps {
  children:       string;
  digit:          number;
  isDisabled:     boolean;
  isPicked:       boolean;
  isRecommended?: boolean;
  onPick:         () => void;
}
