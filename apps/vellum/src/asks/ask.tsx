import type { ComponentProps } from 'react';
import { Button } from '@ui/kit/components/button';
import { Kbd } from '@ui/kit/components/kbd';
import { cn } from 'cn';
import { MapPinOffIcon } from 'lucide-react';

import type { BoardView } from '../../wire/index.ts';
import { boardPath } from '../../wire/index.ts';
import { AskLink } from '@/asks/ask-link';
import { isLocked } from '@/asks/ask-order.ts';
import { useReopen } from '@/asks/client.ts';
import { clockOf } from '@/asks/clock.ts';
import { NoteLine } from '@/asks/note-line';
import { handleLinkClick } from '@/nav';

/** one ask, open: its options, its notes and what became of the answer */
export const Ask = (props: AskProps) => {
  const reopen = useReopen(props.job);
  const picked = props.ask.answer?.pick ?? null;
  const lostPick = picked === null ? props.ask.answer?.picked : null;

  const optionListJSX = props.ask.options.map((option, index) => {
    const isPicked = picked === index;

    return (
      <li key = { option }>
        <Button
          aria-pressed = { isPicked }
          className = 'h-auto w-full justify-start gap-2.5 py-2 text-left whitespace-normal'
          disabled = { isLocked(props.ask) }
          variant = { isPicked ? 'default' : 'outline' }
          onClick = { () => props.onPick(index) }
          // the press leaves the focus in the line, so its words go with the pick, in one save
          onMouseDown = { (event) => event.preventDefault() }>
          <Kbd
            className = {
              isPicked ? 'bg-primary-foreground/20 text-primary-foreground' : ''
            }>
            { index + 1 }
          </Kbd>
          <span className = 'flex-1'>{ option }</span>
          { index === props.ask.recommend ? (
            <span
              className = { cn(
                'shrink-0 text-xs',
                isPicked ? 'text-primary-foreground/80' : 'text-loupe',
              ) }>
              recommended
            </span>
          ) : null }
        </Button>
      </li>
    );
  });

  const noteListJSX = (props.ask.answer?.notes ?? []).map((note) => {
    return (
      <li key = { note.at } className = 'text-sm whitespace-pre-wrap'>
        <time
          className = 'mr-2 text-xs text-muted-foreground tabular-nums'
          dateTime = { note.at }>
          { clockOf(note.at) }
        </time>
        <span className = 'select-text'>{ note.text }</span>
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
        return props.ask.isStaged ? (
          <span>not sent yet — it goes with the next handover</span>
        ) : (
          <span>sent — the designer has not read it yet</span>
        );
      case 'seen':
        return <span>seen by the designer</span>;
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
          <span>
            <span className = 'font-medium'>target moved</span> — the pinned
            element is gone from this board's current version. The ask is locked
            until the designer pins it again; the view shows the whole board
          </span>
        </output>
      ) : null }
      { props.ask.options.length > 0 ? (
        <ol className = 'flex flex-col gap-1.5'>{ optionListJSX }</ol>
      ) : null }
      { lostPick ? (
        <p className = 'text-sm'>
          you picked «{ lostPick }», which is no longer an option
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
        error = { props.error }
        isSaving = { props.isSaving }
        line = { props.line }
        onNote = { props.onNote }
        onType = { props.onType }
      />
      { statusJSX && !props.ask.isMoved ? (
        <div className = 'flex items-center gap-2 text-sm text-muted-foreground'>
          { statusJSX }
          { isLocked(props.ask) ? null : (
            <Button
              className = 'ml-auto'
              disabled = { reopen.isPending }
              size = 'sm'
              variant = 'ghost'
              onClick = { () => reopen.mutate(props.ask.id) }>
              reopen
            </Button>
          ) }
        </div>
      ) : null }
      { reopen.error ? (
        <p className = 'text-sm text-destructive' role = 'alert'>
          not reopened: { reopen.error.message }
        </p>
      ) : null }
    </div>
  );
};

interface AskProps extends ComponentProps<typeof NoteLine> {
  board:  BoardView | undefined;
  /** the job's name, the first segment of every link */
  job:    string;
  onPick: (index: number) => void;
}
