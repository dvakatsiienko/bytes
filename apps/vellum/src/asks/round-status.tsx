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
import { isStopped, useOutbox } from '@/outbox';

/**
 * The round goes to the designer in one handover: by itself with the last tick,
 * or now with «send all», which leaves the asks not ticked. The bar speaks for
 * this round alone, and never calls something sent while a change still waits.
 */
export const RoundBar = (props: { isServerGone: boolean; job: JobView }) => {
  const isSending = useOutbox().presses.some(
    (press) =>
      press.call === 'send' &&
      press.job === props.job.name &&
      !isStopped(press),
  );
  const staged = stagedCountOf(props.job);
  const comments = props.job.unsentComments;
  const canSend = staged + comments > 0;
  // no tick is left that would send them
  const isLast = canSend && openCountOf(props.job.asks) === 0;

  return (
    <div className = 'flex flex-col gap-2 border-t px-5.5 pt-3.5 pb-3 text-sm text-muted-foreground'>
      <Meter job = { props.job } />
      <div className = 'flex items-center gap-3'>
        <output>
          <RoundStatus job = { props.job } />
          { comments > 0 ? (
            <span className = 'block tabular-nums'>
              { countOf(comments) } not sent
            </span>
          ) : null }
        </output>
        <Button
          disabled = { !canSend || isSending }
          variant = 'ghost'
          className = { cn(
            'key ml-auto h-9 rounded-xl px-3.5',
            isLast && 'key-lit',
          ) }
          onClick = { () => sendToDesigner(props.job.name) }>
          { staged === 0 && comments > 0
            ? `send ${ countOf(comments) }`
            : 'send all' }
        </Button>
      </div>
      <Listening
        isServerGone = { props.isServerGone }
        listens = { props.job.listens }
      />
    </div>
  );
};

/** the round at a glance, a mark an ask, in their order: what waits, what is ready, what is gone */
const Meter = (props: { job: JobView }) => {
  if (props.job.asks.length === 0) return null;
  const markListJSX = props.job.asks.map((ask) => {
    return (
      <span
        key = { ask.id }
        className = { cn(
          'h-1.5 flex-1 rounded-full transition-colors duration-150',
          ask.state === 'open' && 'well',
          ask.state === 'open' && hasChoice(ask) && 'bg-loupe!',
          ask.state !== 'open' &&
            (ask.isStaged ? 'bg-primary' : 'bg-muted-foreground/40'),
        ) }
      />
    );
  });

  return (
    <div aria-hidden className = 'flex gap-1'>
      { markListJSX }
    </div>
  );
};

const countOf = (comments: number) =>
  `${ comments } ${ comments === 1 ? 'comment' : 'comments' }`;

/** who gets it when he sends; with no server nobody can tell, and that comes first */
const Listening = (props: {
  isServerGone: boolean;
  listens:      JobView[ 'listens' ];
}) => {
  if (props.isServerGone)
    return (
      <p
        className = 'flex gap-2 text-destructive'
        data-listens = 'gone'
        role = 'alert'>
        <UnplugIcon aria-hidden className = 'mt-0.5 size-4 shrink-0' />
        <span>
          vellum's server is gone; any agent's vellum command starts it again.
          What you press or type is kept here
        </span>
      </p>
    );
  if (props.listens === 'yes')
    return (
      <p className = 'flex items-center gap-2 text-xs' data-listens = 'yes'>
        <span aria-hidden className = 'size-2 rounded-full bg-primary' />
        the designer is listening
      </p>
    );

  return props.listens === 'no' ? (
    <p className = 'flex items-center gap-2 text-xs' data-listens = 'no'>
      <span
        aria-hidden
        className = 'size-2 shrink-0 rounded-full border border-current'
      />
      nobody listens now: the designer gets it when it starts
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
        sent to the designer at{ ' ' }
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
      { unsent.length > 0 ? (
        <span className = 'block text-xs text-balance'>
          { open > 0
            ? 'they go with the last tick, or now with «send all»'
            : 'nothing else is open: «send all» sends them' }
        </span>
      ) : null }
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
        <CheckIcon aria-hidden className = 'mr-1 inline size-4 text-loupe' />
        { stagedCountOf(props.job) > 0
          ? 'every ask is answered — «send all» hands over your last changes'
          : 'every ask is answered' }
      </p>
    );

  return (
    <p>
      { open } open { open === 1 ? 'ask' : 'asks' } — press <Kbd>j</Kbd> to start
    </p>
  );
};

const stagedCountOf = (job: JobView) =>
  job.unsent.length + job.unsentFromBefore;
