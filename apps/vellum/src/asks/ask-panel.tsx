import type { ReactNode } from 'react';
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { Button } from '@ui/kit/components/button';
import { Kbd } from '@ui/kit/components/kbd';
import { Textarea } from '@ui/kit/components/textarea';
import { cn } from 'cn';
import {
  CheckIcon,
  CornerDownLeftIcon,
  MapPinOffIcon,
  SearchIcon,
} from 'lucide-react';

import type { AskView, BoardView, JobView } from '../../server/store/job.ts';
import { useAnswer, useReopen, useSendToDesigner } from '@/asks/client.ts';
import type { Draft } from '@/asks/drafts.ts';
import {
  draftKey,
  draftOf,
  dropDraft,
  settleDraft,
  typeDraft,
  useDrafts,
} from '@/asks/drafts.ts';
import { openCountOf, stepAsk } from '@/geometry/view.ts';
import type { Route } from '@/nav/route.ts';
import {
  askIdOf,
  askPath,
  boardPath,
  handleLinkClick,
  navigate,
} from '@/nav/route.ts';

/**
 * The round's asks, one open at a time. Keys: `1`–`9` pick an option, Enter
 * takes the recommendation, `j` / `k` move between asks; in the note line,
 * Enter answers with the note, and leaving it only saves the note. A question is text to read, copy or have read aloud,
 * so it is never inside a link: only an ask's header line and its board line
 * jump the view.
 */
export const AskPanel = (props: AskPanelProps) => {
  const answer = useAnswer();
  const drafts = useDrafts();
  const [ errors, setErrors ] = useState<Record<string, string>>({});
  const askId = askIdOf(props.target);
  const active = props.job.asks.find((ask) => ask.id === askId);
  const jobName = props.job.name;

  /** saves the line's words, with a pick or alone; they stay in the line until the server has them */
  const save = (ask: AskView, how: { index?: number; isAnswer: boolean }) => {
    const key = draftKey(jobName, ask);
    const typed = draftOf(key);
    if (typed && typed.text.trim() === '') dropDraft(key);
    const draft = typed?.text.trim() ? typed : undefined;
    const option = how.index === undefined ? undefined : ask.options[ how.index ];
    if (how.index !== undefined && option === undefined) return;
    const hasNotes = (ask.answer?.notes.length ?? 0) > 0;
    const isEnterOnNotes =
      how.isAnswer && hasNotes && ask.state === 'open' && !draft;
    if (option === undefined && !draft && !isEnterOnNotes) return;
    answer
      .mutateAsync({
        id:       ask.id,
        isAnswer: how.isAnswer,
        key:      draft?.key,
        note:     draft?.text ?? '',
        option,
        pick:     how.index ?? null,
        question: ask.question,
      })
      .then(
        () => {
          if (draft) settleDraft(key, draft);
          setErrors(({ [ key ]: _solved, ...rest }) => rest);
        },
        (error: unknown) =>
          setErrors((before) => ({
            ...before,
            [ key ]: error instanceof Error ? error.message : String(error),
          })),
      );
  };
  const pick = (ask: AskView, index: number) =>
    save(ask, { index, isAnswer: true });

  // Back, j, k or a link leaves the ask with no blur: its line is saved all the same
  const leftRef = useRef(active);
  const saveLeft = useEffectEvent((ask: AskView) =>
    save(ask, { isAnswer: false }),
  );
  useEffect(() => {
    const left = leftRef.current;
    leftRef.current = active;
    if (left && left.id !== active?.id) saveLeft(left);
  }, [ active ]);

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
      // a moved or a cleared ask is locked: no key answers it
      if (!keys.active || isLocked(keys.active)) return;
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
          { isActive ? null : (
            <UnsavedMark
              hasError = { draftKey(jobName, ask) in errors }
              hasNote = { draftKey(jobName, ask) in drafts }
            />
          ) }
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
            error = { errors[ draftKey(jobName, ask) ] }
            isSaving = { answer.isPending && answer.variables.id === ask.id }
            job = { props.job.name }
            line = { drafts[ draftKey(jobName, ask) ]?.text ?? '' }
            onNote = { (isAnswer) => save(ask, { isAnswer }) }
            onPick = { (index) => pick(ask, index) }
            onType = { (text) => typeDraft(jobName, ask, text) }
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
          <RoundSummary
            asks = { props.job.asks.length }
            isStaged = { stagedCountOf(props.job) > 0 }
            open = { props.openCount }
          />
        </div>
      ) }
      <div className = 'min-h-0 flex-1 overflow-y-auto py-1'>
        <LeftDrafts
          drafts = { Object.entries(drafts).filter(
            ([ key, draft ]) =>
              draft.job === jobName &&
              !props.job.asks.some((ask) => draftKey(jobName, ask) === key),
          ) }
        />
        <ol>{ askListJSX }</ol>
      </div>
      <RoundBar job = { props.job } />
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
      { isLocked(props.ask) && props.line ? (
        <p className = 'text-sm'>
          <span className = 'text-muted-foreground'>
            your words, kept and not saved:
          </span>{ ' ' }
          <span className = 'whitespace-pre-wrap select-text'>{ props.line }</span>
        </p>
      ) : null }
      { isLocked(props.ask) ? null : (
        <form
          onSubmit = { (event) => {
            event.preventDefault();
            props.onNote(true);
          } }>
          <Textarea
            aria-label = { `add a note to ${ props.ask.id }` }
            className = 'min-h-9 resize-none'
            // read-only, never disabled: the focus stays, so the next digit is typed and picks nothing
            readOnly = { props.isSaving }
            rows = { 1 }
            value = { props.line }
            placeholder = {
              props.ask.options.length > 0
                ? 'add a note — Enter answers with it'
                : 'your answer — Enter to give it'
            }
            onBlur = { () => props.onNote(false) }
            onChange = { (event) => props.onType(event.target.value) }
            onKeyDown = { (event) => {
              if (event.key === 'Escape') event.currentTarget.blur();
              if (
                event.key === 'Enter' &&
                !event.shiftKey &&
                !event.nativeEvent.isComposing
              ) {
                event.preventDefault();
                if (!event.repeat) event.currentTarget.form?.requestSubmit();
              }
            } }
          />
        </form>
      ) }
      { props.error && !isLocked(props.ask) ? (
        <p className = 'text-sm text-destructive' role = 'alert'>
          not saved: { props.error }
          { props.line
            ? ' — your words stay in the line, Enter tries again'
            : null }
        </p>
      ) : null }
      { props.ask.state === 'open' && noteListJSX.length > 0 && !props.line ? (
        <p className = 'text-sm text-muted-foreground'>
          saved, and the ask is still open — Enter in the line makes your note
          the answer
        </p>
      ) : null }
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

/** what did not reach the server on an ask he has left */
const UnsavedMark = (props: { hasError: boolean; hasNote: boolean }) => {
  if (!props.hasNote && !props.hasError) return null;

  return (
    <span className = 'text-destructive'>
      { props.hasNote ? 'a note is not saved' : 'your pick is not saved' }
    </span>
  );
};

/** words typed for a question the designer took away: his to copy, and only he throws them away */
const LeftDrafts = (props: { drafts: [string, Draft][] }) => {
  if (props.drafts.length === 0) return null;
  const draftListJSX = props.drafts.map(([ key, draft ]) => {
    return (
      <li key = { key } className = 'flex flex-col gap-1 text-sm'>
        <p className = 'text-muted-foreground select-text'>{ draft.question }</p>
        <p className = 'whitespace-pre-wrap select-text'>{ draft.text }</p>
        <Button
          className = '-ml-2.5 self-start'
          size = 'sm'
          variant = 'ghost'
          onClick = { () => dropDraft(key) }>
          throw away
        </Button>
      </li>
    );
  });

  return (
    <section
      aria-label = 'notes without a question'
      className = 'mx-5 my-3 flex flex-col gap-2 rounded-md border border-dashed px-3 py-2'>
      <h2 className = 'text-sm font-medium'>
        not sent: the question is gone from this round
      </h2>
      <ul className = 'flex flex-col gap-3'>{ draftListJSX }</ul>
    </section>
  );
};

/**
 * The round goes to the designer in one handover: by itself once every ask is
 * answered, or now with «send to designer». The bar speaks for this round
 * alone, and never calls something sent while a change still waits.
 */
const RoundBar = (props: { job: JobView }) => {
  const sendToDesigner = useSendToDesigner();
  const staged = stagedCountOf(props.job);

  return (
    <div className = 'flex flex-col gap-1 border-t px-5 py-2.5 text-sm text-muted-foreground'>
      <div className = 'flex items-center gap-3'>
        <output>
          <RoundStatus job = { props.job } />
        </output>
        <Button
          className = 'ml-auto'
          disabled = { staged === 0 || sendToDesigner.isPending }
          size = 'sm'
          variant = 'outline'
          onClick = { () => sendToDesigner.mutate() }>
          send to designer
        </Button>
      </div>
      { sendToDesigner.error ? (
        <p className = 'text-destructive' role = 'alert'>
          not sent: { sendToDesigner.error.message }
        </p>
      ) : null }
    </div>
  );
};

const RoundStatus = (props: { job: JobView }) => {
  const { asks, round, sent, unsent, unsentFromBefore, unsentMoved } =
    props.job;
  const live = asks.filter((ask) => !isLocked(ask));
  const open = openCountOf(asks);
  const waiting =
    unsentMoved > 0
      ? `, ${ unsentMoved } ${ unsentMoved === 1 ? 'waits for its pin' : 'wait for their pins' }`
      : null;
  const last = sent.findLast((handover) => handover.round === round);
  if (last && stagedCountOf(props.job) === 0) {
    const isRead = open === 0 && live.every((ask) => ask.state !== 'answered');

    return (
      <span>
        sent to the designer at{ ' ' }
        <time dateTime = { last.at }>{ clockOf(last.at) }</time>
        { isRead ? ', and read' : null }
        { open > 0 ? `, ${ open } still open` : null }
        { waiting }
      </span>
    );
  }
  // a note or a reopen on an open ask goes out too, and is no answer
  const staged = live.filter(
    (ask) => unsent.includes(ask.id) && ask.state !== 'open',
  ).length;
  const changed = unsent.length - staged;

  return (
    <span className = 'tabular-nums'>
      <span className = 'font-medium text-foreground'>{ staged }</span> of{ ' ' }
      { live.length } { live.length === 1 ? 'answer' : 'answers' } staged
      { changed > 0
        ? `, ${ changed } open ${ changed === 1 ? 'ask' : 'asks' } changed`
        : null }
      { unsentFromBefore > 0
        ? `, ${ unsentFromBefore } from the last round`
        : null }
      { waiting }
    </span>
  );
};

/** the panel's default with no ask open: what is left, or that nothing is */
const RoundSummary = (props: {
  asks:     number;
  isStaged: boolean;
  open:     number;
}) => {
  if (props.asks === 0) return <p>no asks in this round yet</p>;
  if (props.open === 0)
    return (
      <p>
        <CheckIcon aria-hidden className = 'mr-1 inline size-4 text-loupe' />
        { props.isStaged
          ? 'every ask is answered — «send to designer» hands over your last changes'
          : 'every ask is answered' }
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
  const label = {
    answered: props.ask.isStaged ? 'answered, not sent' : 'answered, sent',
    applied:  `applied in ${ props.ask.applied?.in }`,
    cleared:  'cleared',
    open:     'open',
    seen:     'seen',
  }[ props.ask.state ];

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

const isLocked = (ask: AskView) => ask.isMoved || ask.state === 'cleared';

const stagedCountOf = (job: JobView) =>
  job.unsent.length + job.unsentFromBefore;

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
  /** why the last save of this ask failed */
  error:    string | undefined;
  isSaving: boolean;
  /** the job's name, the first segment of every link */
  job:      string;
  /** the words typed and not saved yet */
  line:     string;
  onNote:   (isAnswer: boolean) => void;
  onPick:   (index: number) => void;
  onType:   (text: string) => void;
}

interface AskLinkProps {
  ask:       string;
  children:  ReactNode;
  className: string;
  isCurrent: boolean;
  job:       string;
}
