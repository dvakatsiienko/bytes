import { Button } from '@ui/kit/components/button';
import { Kbd } from '@ui/kit/components/kbd';
import { CheckIcon } from 'lucide-react';

import type { JobView } from '../../wire/index.ts';
import { isLocked, openCountOf } from '@/asks/ask-order.ts';
import { useSendToDesigner } from '@/asks/client.ts';
import { clockOf } from '@/asks/clock.ts';

/**
 * The round goes to the designer in one handover: by itself once every ask is
 * answered, or now with «send to designer». The bar speaks for this round
 * alone, and never calls something sent while a change still waits.
 */
export const RoundBar = (props: { job: JobView }) => {
  const sendToDesigner = useSendToDesigner(props.job.name);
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
export const RoundSummary = (props: { job: JobView }) => {
  const open = openCountOf(props.job.asks);
  if (props.job.asks.length === 0) return <p>no asks in this round yet</p>;
  if (open === 0)
    return (
      <p>
        <CheckIcon aria-hidden className = 'mr-1 inline size-4 text-loupe' />
        { stagedCountOf(props.job) > 0
          ? 'every ask is answered — «send to designer» hands over your last changes'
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
