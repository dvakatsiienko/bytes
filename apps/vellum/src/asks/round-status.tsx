import { Button } from '@ui/kit/components/button';
import { cn } from 'cn';
import { CheckIcon, UnplugIcon } from 'lucide-react';

import type { DesignView } from '../../wire/index.ts';
import { Called } from '@/arrival';
import { openCountOf } from '@/asks/ask-order.ts';
import { sendToDesigner } from '@/asks/client.ts';
import { KeyCaps } from '@/keys';
import type { DesignInForce } from '@/outbox';
import { isStopped, unsavedOf, useOutbox, WAKE_DESIGNER } from '@/outbox';

/**
 * What waits for him, and the one button that wakes the designer. A tick is told by itself and wakes nobody, so the button
 * stands there as long as something he ticked or commented is in no call and unread, lit for an answer.
 */
export const RoundBar = (props: RoundBarProps) => {
  const outbox = useOutbox();
  const { design, waiting } = props;
  // the block of what is not saved says it already, right above
  const isTold = unsavedOf(outbox, design.name).some(
    (press) => !isStopped(press),
  );
  const hasNews =
    design.unsent.length + design.unsentFromBefore + design.unsentComments > 0;
  const hasAnswer =
    design.unsentFromBefore > 0 ||
    design.asks.some(({ isMoved, stand }) => stand === 'ready' && !isMoved);

  return (
    <div className = 'flex min-h-17 items-center gap-3 px-5.5 pt-3 pb-4 text-sm text-muted-foreground max-md:min-h-16 max-md:pb-3'>
      { props.isServerGone && !isTold ? <ServerGone /> : null }
      { props.isServerGone ? null : <Listening listens = { design.listens } /> }
      <output className = 'min-w-0 flex-1 tabular-nums'>
        { waiting > 0 ? (
          <span data-waiting = { waiting }>
            <span className = 'font-medium text-foreground'>{ waiting }</span>{ ' ' }
            { waiting === 1 ? 'waits' : 'wait' } for you
          </span>
        ) : null }
        { design.stuck.length > 0 ? (
          <span className = 'block'>
            { design.stuck.length }{ ' ' }
            { design.stuck.length === 1
              ? 'waits for its pin'
              : 'wait for their pins' }
          </span>
        ) : null }
      </output>
      { hasNews ? (
        <Button
          data-wake
          variant = 'ghost'
          className = { cn(
            'key h-10 rounded-xl px-4 text-foreground',
            hasAnswer && 'key-lit',
          ) }
          onClick = { () => sendToDesigner(design.name) }>
          { WAKE_DESIGNER }
        </Button>
      ) : (
        <LastCall design = { design } isTold = { isTold } />
      ) }
    </div>
  );
};

/** in the button's place, till the designer has what he called it for */
const LastCall = (props: { design: DesignInForce; isTold: boolean }) => {
  const { isSending, listens, sent } = props.design;
  const call = sent.findLast(({ isPrinted }) => !isPrinted);
  if (props.isTold || !(isSending || call)) return null;

  return (
    <output data-called className = 'shrink-0 tabular-nums'>
      { isSending || !call ? (
        'calling'
      ) : (
        <Called at = { call.at } isMissed = { listens === 'no' } />
      ) }
    </output>
  );
};

/** whether a call is heard: a dot, its name on hover */
const Listening = ({ listens }: { listens: DesignView[ 'listens' ] }) => {
  if (listens !== 'yes' && listens !== 'no') return null;
  const name =
    listens === 'yes' ? 'the designer is listening' : 'nobody listens';

  return (
    <span
      className = '-mx-2 grid size-6 shrink-0 place-items-center'
      data-listens = { listens }
      title = { name }>
      <span className = 'sr-only'>{ name }</span>
      <span
        aria-hidden
        className = { cn(
          'size-2 rounded-full',
          listens === 'yes' ? 'bg-primary' : 'border border-current',
        ) }
      />
    </span>
  );
};

const ServerGone = () => {
  return (
    <p
      className = 'flex min-w-0 flex-1 gap-2 text-xs text-destructive'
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
};

/** the panel's default with no ask open: what is left, or that nothing is */
export const RoundSummary = (props: { design: DesignView }) => {
  const open = openCountOf(props.design.asks);
  const locked = props.design.asks.filter(
    ({ isMoved, state }) => isMoved && state === 'open',
  ).length;
  if (props.design.asks.length === 0)
    return <p>no decisions in this round yet</p>;
  if (open === 0)
    return (
      <p>
        <CheckIcon aria-hidden className = 'mr-1.5 inline size-4' />
        { locked > 0 ? 'yours are all answered' : 'every decision is made' }
        { locked > 0
          ? `, ${ locked } ${ locked === 1 ? 'waits' : 'wait' } for the designer`
          : null }
      </p>
    );

  return (
    <p>
      { open } open { open === 1 ? 'decision' : 'decisions' }: press{ ' ' }
      <KeyCaps of = 'next' /> to start
      { locked > 0 ? (
        <span className = 'block text-sm font-normal text-muted-foreground'>
          { locked } more { locked === 1 ? 'waits' : 'wait' } for the designer
        </span>
      ) : null }
    </p>
  );
};

interface RoundBarProps {
  isServerGone: boolean;
  design:       DesignInForce;
  /** how many of the open tab wait for him */
  waiting:      number;
}
