import { useId } from 'react';
import { Button } from '@ui/kit/components/button';
import { Kbd } from '@ui/kit/components/kbd';
import { cn } from 'cn';
import { CheckIcon, UnplugIcon } from 'lucide-react';

import type { AskView, JobView } from '../../wire/index.ts';
import {
  hasChoice,
  hasNotes,
  isLocked,
  isSent,
  openCountOf,
} from '@/asks/ask-order.ts';
import { sendToDesigner } from '@/asks/client.ts';
import { clockOf } from '@/clock';
import { isStopped, unsavedOf, useOutbox } from '@/outbox';
import type { Press } from '@/outbox';

/**
 * The round goes to the designer in one handover: by itself with the last tick,
 * or now with «send all», which leaves the asks not ticked. The bar speaks for
 * this round alone, and never calls something sent while a change still waits.
 */
export const RoundBar = (props: { isServerGone: boolean; job: JobView }) => {
  const outbox = useOutbox();
  const { presses } = outbox;
  // the block of what is not saved says it already, right above
  const isTold = unsavedOf(outbox, props.job.name).some(
    (press) => !isStopped(press),
  );
  const isSending = presses.some(
    (press) =>
      press.call === 'send' &&
      press.job === props.job.name &&
      !isStopped(press),
  );
  const staged = stagedCountOf(props.job);
  // «send all» takes what was said until now, also what the server has not heard yet
  const comments =
    props.job.unsentComments + pendingCountOf(presses, props.job);
  const canSend = staged + comments > 0;
  // no tick is left that would send them
  const isLast = canSend && openCountOf(props.job.asks) === 0;
  const hint = (() => {
    if (staged === 0) return undefined;

    return isLast
      ? 'nothing else is open: «send all» sends them'
      : 'they go with the last tick, or now with «send all»';
  })();
  const hintId = useId();

  return (
    <div className = 'flex items-center gap-3 px-5.5 pt-3 pb-4 text-sm text-muted-foreground max-md:pb-3'>
      { /* in a narrow window it is one line: who listens is its mark alone */ }
      <div
        className = { cn(
          'flex min-w-0 flex-1 flex-col gap-0.5',
          (!props.isServerGone || isTold) &&
            'max-md:flex-row-reverse max-md:items-center max-md:justify-end max-md:gap-2',
        ) }>
        <output className = 'min-w-0'>
          <RoundStatus job = { props.job } />
          { comments > 0 ? (
            <span className = 'tabular-nums md:block'>
              <span className = 'md:hidden'>, </span>
              { countOf(comments) } not sent
            </span>
          ) : null }
        </output>
        <Listening
          isServerGone = { props.isServerGone }
          isTold = { isTold }
          listens = { props.job.listens }
          // said and not sent, or sent and printed by nobody yet
          isAwaited = {
            canSend || props.job.sent.some(({ isPrinted }) => !isPrinted)
          }
        />
      </div>
      <Button
        aria-describedby = { hintId }
        disabled = { !canSend || isSending }
        title = { hint }
        variant = 'ghost'
        className = { cn(
          'key h-10 rounded-xl px-4 text-foreground',
          isLast && 'key-lit',
        ) }
        onClick = { () => sendToDesigner(props.job.name) }>
        { staged === 0 && comments > 0
          ? `send ${ countOf(comments) }`
          : 'send all' }
      </Button>
      <span className = 'sr-only' id = { hintId }>
        { hint }
      </span>
    </div>
  );
};

/** the comments with words on their way that the server does not count yet */
const pendingCountOf = (presses: readonly Press[], job: JobView) =>
  new Set(
    presses.flatMap((press) =>
      press.call === 'comments' &&
      press.job === job.name &&
      !press.isQuiet &&
      !isStopped(press)
        ? press.body.writes.flatMap((write): (number | string)[] => {
            if (write.kind === 'looked') return [];
            if (!('comment' in write)) return [ write.id ];
            const comment = job.comments.find(
              ({ number }) => number === write.comment,
            );

            return comment?.isUnsent ? [] : [ write.comment ];
          })
        : [],
    ),
  ).size;

const countOf = (comments: number) =>
  `${ comments } ${ comments === 1 ? 'comment' : 'comments' }`;

/** who gets it when he sends; with no server nobody can tell, and that comes first */
const Listening = (props: {
  isServerGone: boolean;
  isTold:       boolean;
  listens:      JobView[ 'listens' ];
  /** the designer has something to get once it starts */
  isAwaited:    boolean;
}) => {
  if (props.isServerGone)
    return props.isTold ? null : (
      <p
        className = 'flex gap-2 text-xs text-destructive'
        data-listens = 'gone'
        role = 'alert'>
        <UnplugIcon aria-hidden className = 'mt-0.5 size-3.5 shrink-0' />
        <span>
          vellum's server is gone; any agent's vellum command starts it again.
          <span className = 'max-md:hidden'>
            { ' ' }
            What you press or type is kept here
          </span>
        </span>
      </p>
    );
  if (props.listens === 'yes')
    return (
      <p className = 'flex items-center gap-2 text-xs' data-listens = 'yes'>
        <span aria-hidden className = 'size-2 rounded-full bg-primary' />
        <span className = 'max-md:sr-only'>the designer is listening</span>
      </p>
    );

  return props.listens === 'no' ? (
    <p className = 'flex items-center gap-2 text-xs' data-listens = 'no'>
      <span
        aria-hidden
        className = 'size-2 shrink-0 rounded-full border border-current'
      />
      <span className = 'max-md:sr-only'>
        nobody listens now{ props.isAwaited ? '; it waits here' : null }
      </span>
    </p>
  ) : null;
};

const RoundStatus = (props: { job: JobView }) => {
  const { asks, round, sent, stuck, unsent, unsentFromBefore } = props.job;
  const live = asks.filter((ask) => !isLocked(ask));
  const open = openCountOf(asks);
  const waiting =
    stuck.length > 0
      ? `, ${ stuck.length } ${ stuck.length === 1 ? 'waits for its pin' : 'wait for their pins' }`
      : null;
  const last = sent.findLast((handover) => handover.round === round);
  if (last && stagedCountOf(props.job) === 0) {
    const isRead =
      last.isPrinted &&
      open === 0 &&
      live.every((ask) => ask.state !== 'answered');

    return (
      <span>
        sent <span className = 'max-md:hidden'>to the designer </span>at{ ' ' }
        <time dateTime = { last.at }>{ clockOf(last.at) }</time>
        { isRead ? ', and read' : null }
        { open > 0 ? `, ${ open } still open` : null }
        <Unticked asks = { live } />
        { waiting }
      </span>
    );
  }
  // the designer has an answer he took back, and has to hear it
  const ready = live.filter(
    (ask) => unsent.includes(ask.id) && ask.state !== 'open',
  ).length;
  const takenBack = unsent.length - ready;

  return (
    <span className = 'tabular-nums'>
      <span className = 'font-medium text-foreground'>{ ready }</span> of{ ' ' }
      { live.filter((ask) => !isSent(ask)).length } ready
      { takenBack > 0 ? `, ${ takenBack } taken back, not sent` : null }
      <Unticked asks = { live.filter((ask) => !unsent.includes(ask.id)) } />
      { unsentFromBefore > 0
        ? `, ${ unsentFromBefore } from the last round`
        : null }
      { waiting }
    </span>
  );
};

/** what he said and did not tick: it stays here, whatever is sent */
const Unticked = (props: { asks: readonly AskView[] }) => {
  const open = props.asks.filter((ask) => ask.state === 'open');
  const picked = open.filter(hasChoice).length;
  const noted = open.filter((ask) => !hasChoice(ask) && hasNotes(ask));

  return (
    <>
      { picked > 0 ? `, ${ picked } picked, not ticked` : null }
      { noted.length > 0
        ? `, a note on ${ noted.map((ask) => ask.id).join(', ') }, not ticked`
        : null }
    </>
  );
};

/** the panel's default with no ask open: what is left, or that nothing is */
export const RoundSummary = (props: { job: JobView }) => {
  const open = openCountOf(props.job.asks);
  if (props.job.asks.length === 0) return <p>no asks in this round yet</p>;
  if (open === 0)
    return (
      <p>
        <CheckIcon aria-hidden className = 'mr-1.5 inline size-4' />
        { stagedCountOf(props.job) > 0
          ? 'every ask is answered: «send all» hands over your last changes'
          : 'every ask is answered' }
      </p>
    );

  return (
    <p>
      { open } open { open === 1 ? 'ask' : 'asks' }: press <Kbd>j</Kbd> to start
    </p>
  );
};

const stagedCountOf = (job: JobView) =>
  job.unsent.length + job.unsentFromBefore;
