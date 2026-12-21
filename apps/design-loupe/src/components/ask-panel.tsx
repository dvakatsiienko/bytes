import type { ReactNode } from 'react';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@ui/kit/components/button';
import { Input } from '@ui/kit/components/input';
import { Kbd } from '@ui/kit/components/kbd';
import { cn } from 'cn';
import {
  CheckIcon,
  CornerDownLeftIcon,
  MapPinOffIcon,
  SearchIcon,
} from 'lucide-react';

import type { AskView, BoardView, JobView } from '../../server/job.ts';
import { useAnswer, useReopen, useSendToDesigner } from '@/api.ts';
import type { Route } from '@/route.ts';
import {
  askIdOf,
  askPath,
  boardPath,
  handleLinkClick,
  navigate,
} from '@/route.ts';
import { stepAsk } from '@/view.ts';

/**
 * The round's asks, one open at a time. Keys: `1`–`9` pick an option, Enter
 * takes the recommendation, `j` / `k` move between asks; in the note line,
 * Enter adds the note, and so does leaving it. A question is text to read, copy or have read aloud,
 * so it is never inside a link: only an ask's header line and its board line
 * jump the view.
 */
export const AskPanel = (props: AskPanelProps) => {
  const answer = useAnswer();
  const askId = askIdOf(props.target);
  const active = props.job.asks.find((ask) => ask.id === askId);

  const pick = (
    ask: AskView,
    index: number,
    note = '',
    onSaved?: () => void,
  ) => {
    if (index < ask.options.length)
      answer.mutate(
        { id: ask.id, note, pick: index },
        onSaved === undefined ? {} : { onSuccess: onSaved },
      );
  };
  const keysRef = useRef({
    active,
    asks: props.job.asks,
    job:  props.job.name,
    pick,
  });
  keysRef.current = { active, asks: props.job.asks, job: props.job.name, pick };

  useEffect(() => {
    const handleKey = (event: KeyboardEvent) => {
      // a held key repeats; one press is one answer
      if (event.repeat || event.metaKey || event.ctrlKey || event.altKey)
        return;
      if (isTyping(event.target)) return;
      const keys = keysRef.current;
      if (event.key === 'j' || event.key === 'k') {
        const next = stepAsk(
          keys.asks,
          keys.active?.id,
          event.key === 'j' ? 1 : -1,
        );
        if (next) navigate(askPath(keys.job, next));

        return;
      }
      // a moved ask is locked: no key answers it
      if (!keys.active || keys.active.isMoved) return;
      if (OPTION_KEY.test(event.key)) {
        keys.pick(keys.active, Number(event.key) - 1);

        return;
      }
      // a focused link or button answers Enter itself; only an Enter with nothing in focus answers
      if (event.key === 'Enter' && !isControl(event.target)) {
        const ask = keys.active;
        if (ask.state === 'open' && ask.recommend !== undefined)
          keys.pick(ask, ask.recommend);
      }
    };
    window.addEventListener('keydown', handleKey);

    return () => window.removeEventListener('keydown', handleKey);
  }, []);

  const askListJSX = props.job.asks.map((ask) => {
    const isActive = ask.id === active?.id;

    return (
      <li
        key = { ask.id }
        className = { cn(
          'border-l-2',
          isActive ? 'border-loupe bg-muted/40' : 'border-transparent',
        ) }>
        <AskLink
          ask = { ask.id }
          className = 'flex items-center gap-2 px-5 pt-3 pb-1 text-xs text-muted-foreground hover:text-foreground'
          isCurrent = { isActive }
          job = { props.job.name }>
          <span className = 'font-mono'>{ ask.id }</span>
          <StateChip ask = { ask } />
        </AskLink>
        <p
          className = { cn(
            'select-text px-5 pb-3 text-sm',
            isActive ? 'font-medium' : 'line-clamp-2',
          ) }>
          { ask.question }
        </p>
        { isActive ? (
          <AskDetail
            ask = { ask }
            board = { props.job.boards.find((board) => board.file === ask.board) }
            // a failed save shows on the ask it was for, never on the next one
            error = { answer.variables?.id === ask.id ? answer.error : null }
            isSaving = { answer.isPending }
            job = { props.job.name }
            onNote = { (note, onSaved) =>
              answer.mutate(
                { id: ask.id, note, pick: null },
                { onSuccess: onSaved },
              )
            }
            onPick = { (index, note, onSaved) => pick(ask, index, note, onSaved) }
          />
        ) : null }
      </li>
    );
  });

  return (
    <div className = 'flex h-full min-h-0 flex-col'>
      <header className = 'flex items-center gap-3 border-b px-5 py-3'>
        <a
          className = 'flex items-center gap-1.5 rounded-md text-base font-semibold hover:text-loupe'
          href = '/'
          onClick = { handleLinkClick }>
          <SearchIcon
            aria-hidden
            className = 'size-4 text-loupe'
            strokeWidth = { 2.5 }
          />
          loupe
        </a>
        <h1
          className = 'min-w-0 truncate text-sm font-normal text-muted-foreground'
          title = { props.job.title }>
          { props.job.title }
        </h1>
        <span className = 'ml-auto shrink-0 text-xs text-muted-foreground tabular-nums'>
          round { props.job.round }
        </span>
      </header>
      { active ? null : (
        <div className = 'border-b px-5 py-4 text-sm text-muted-foreground'>
          <RoundSummary asks = { props.job.asks.length } open = { props.openCount } />
        </div>
      ) }
      <ol className = 'min-h-0 flex-1 overflow-y-auto py-1'>{ askListJSX }</ol>
      <RoundBar
        sent = { props.job.sent }
        total = { props.job.asks.filter((ask) => !ask.isMoved).length }
        unsent = { props.job.unsent }
      />
      <footer className = 'flex flex-wrap items-center gap-x-3 gap-y-1 border-t px-5 py-2.5 text-xs text-muted-foreground [&_kbd]:text-foreground'>
        <span>
          <Kbd>1</Kbd>–<Kbd>9</Kbd> pick
        </span>
        <span>
          <Kbd>
            <CornerDownLeftIcon />
          </Kbd>{ ' ' }
          recommended
        </span>
        <span>
          <Kbd>j</Kbd> <Kbd>k</Kbd> next, previous
        </span>
        <span>
          <Kbd>esc</Kbd> back to panning
        </span>
      </footer>
    </div>
  );
};

const AskDetail = (props: AskDetailProps) => {
  const reopen = useReopen();
  const [ line, setLine ] = useState('');
  const picked = props.ask.answer?.pick ?? null;
  // the typed words leave the line only once they are on disk
  const clearLine = () => setLine('');
  const saveLine = () => {
    if (props.isSaving || line.trim() === '') return;
    props.onNote(line, clearLine);
  };

  const optionListJSX = props.ask.options.map((option, index) => {
    const isPicked = picked === index;

    return (
      <li key = { option }>
        <Button
          aria-pressed = { isPicked }
          className = 'h-auto w-full justify-start gap-2.5 py-2 text-left whitespace-normal'
          data-pick-of = { props.ask.id }
          disabled = { props.isSaving || props.ask.isMoved }
          variant = { isPicked ? 'default' : 'outline' }
          onClick = { () => props.onPick(index, line, clearLine) }>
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
      <li key = { note.at } className = 'text-sm'>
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
      case 'answered':
        return <span>answered — waiting for the designer</span>;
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
      { props.ask.isMoved ? null : (
        <form
          onSubmit = { (event) => {
            event.preventDefault();
            saveLine();
          } }>
          <Input
            aria-label = { `add a note to ${ props.ask.id }` }
            disabled = { props.isSaving }
            value = { line }
            placeholder = {
              props.ask.options.length > 0
                ? 'add a note — saved with your pick, on Enter, or when you leave the line'
                : 'your answer — saved on Enter, or when you leave the line'
            }
            onBlur = { (event) => {
              // a pick takes the note with it, in one save
              const next = event.relatedTarget;
              if (next instanceof HTMLElement && next.dataset.pickOf) return;
              saveLine();
            } }
            onChange = { (event) => setLine(event.target.value) }
            onKeyDown = { (event) => {
              if (event.key === 'Escape') event.currentTarget.blur();
            } }
          />
        </form>
      ) }
      { props.error ? (
        <p className = 'text-sm text-destructive' role = 'alert'>
          { props.error.message }
        </p>
      ) : null }
      { statusJSX && !props.ask.isMoved ? (
        <div className = 'flex items-center gap-2 text-sm text-muted-foreground'>
          { statusJSX }
          <Button
            className = 'ml-auto'
            disabled = { reopen.isPending }
            size = 'sm'
            variant = 'ghost'
            onClick = { () => reopen.mutate(props.ask.id) }>
            reopen
          </Button>
        </div>
      ) : null }
    </div>
  );
};

/** a jump to an ask's spot; the open ask clicked again frames its board again, after a pan */
const AskLink = (props: AskLinkProps) => {
  return (
    <a
      aria-current = { props.isCurrent ? 'true' : undefined }
      draggable = { false }
      href = { askPath(props.job, props.ask) }
      className = { cn(
        'rounded-sm outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset',
        props.className,
      ) }
      // a pointer click lets go of the focus, so the next Enter answers the ask instead of following the link again
      onClick = { (event) => {
        handleLinkClick(event);
        if (event.detail > 0) event.currentTarget.blur();
      } }>
      { props.children }
    </a>
  );
};

/**
 * The round goes to the designer in one handover: by itself once every ask is
 * answered, or now with «send to designer». Each answer shows «answered» at once;
 * the designer hears none of them until the handover.
 */
const RoundBar = (props: RoundBarProps) => {
  const sendToDesigner = useSendToDesigner();
  const last = props.sent.at(-1);

  return (
    <output className = 'flex items-center gap-3 border-t px-5 py-2.5 text-sm text-muted-foreground'>
      <RoundStatus
        last = { last }
        staged = { props.unsent.length }
        total = { props.total }
      />
      <Button
        className = 'ml-auto'
        disabled = { props.unsent.length === 0 || sendToDesigner.isPending }
        size = 'sm'
        variant = 'outline'
        onClick = { () => sendToDesigner.mutate() }>
        send to designer
      </Button>
    </output>
  );
};

const RoundStatus = (props: RoundStatusProps) => {
  if (props.last && props.staged === 0)
    return (
      <span>
        sent to the designer at{ ' ' }
        <time dateTime = { props.last.at }>{ clockOf(props.last.at) }</time>
      </span>
    );

  return (
    <span className = 'tabular-nums'>
      <span className = 'font-medium text-foreground'>{ props.staged }</span> of{ ' ' }
      { props.total } { props.total === 1 ? 'answer' : 'answers' } staged
    </span>
  );
};

/** the panel's default with no ask open: what is left, or that nothing is */
const RoundSummary = (props: { asks: number; open: number }) => {
  if (props.asks === 0) return <p>no asks in this round yet</p>;
  if (props.open === 0)
    return (
      <p>
        <CheckIcon aria-hidden className = 'mr-1 inline size-4 text-loupe' />
        every ask is answered — the designer wakes on each one
      </p>
    );

  return (
    <p>
      { props.open } open { props.open === 1 ? 'ask' : 'asks' } — press <Kbd>j</Kbd>{ ' ' }
      to start
    </p>
  );
};

const StateChip = (props: { ask: AskView }) => {
  if (props.ask.isMoved && props.ask.state === 'open')
    return (
      <span className = 'rounded-sm border border-dashed px-1.5'>
        target moved
      </span>
    );
  const label =
    props.ask.state === 'applied'
      ? `applied in ${ props.ask.applied?.in }`
      : props.ask.state;

  return (
    <span
      className = { cn(
        'rounded-sm px-1.5',
        props.ask.state === 'open'
          ? 'bg-loupe font-medium text-loupe-ink'
          : 'bg-muted text-foreground',
      ) }>
      { label }
    </span>
  );
};

const OPTION_KEY = /^[1-9]$/u;

const clockOf = (at: string) =>
  new Date(at).toLocaleTimeString([], {
    hour:      '2-digit',
    hourCycle: 'h23',
    minute:    '2-digit',
  });

const isControl = (target: EventTarget | null) =>
  target instanceof HTMLAnchorElement || target instanceof HTMLButtonElement;

const isTyping = (target: EventTarget | null) =>
  target instanceof HTMLInputElement ||
  target instanceof HTMLTextAreaElement ||
  (target instanceof HTMLElement && target.isContentEditable);

interface AskPanelProps {
  job:       JobView;
  openCount: number;
  target:    Route;
}

interface AskDetailProps {
  ask:      AskView;
  board:    BoardView | undefined;
  error:    Error | null;
  isSaving: boolean;
  /** the job's name, the first segment of every link */
  job:      string;
  onNote:   (note: string, onSaved: () => void) => void;
  onPick:   (index: number, note: string, onSaved: () => void) => void;
}

interface RoundBarProps {
  sent:   JobView[ 'sent' ];
  /** the live asks: a moved target is locked and left out */
  total:  number;
  unsent: string[];
}

interface RoundStatusProps {
  last:   JobView[ 'sent' ][ number ] | undefined;
  staged: number;
  total:  number;
}

interface AskLinkProps {
  ask:       string;
  children:  ReactNode;
  className: string;
  isCurrent: boolean;
  job:       string;
}
