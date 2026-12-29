import { Button } from '@ui/kit/components/button';
import { cn } from 'cn';
import { UnplugIcon } from 'lucide-react';

import type { DesignView } from '../../wire/index.ts';
import { Called } from '@/arrival';
import { sendToDesigner } from '@/asks/client.ts';
import { dropFocus, handleLinkClick } from '@/nav';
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
      <div className = 'min-w-0 flex-1 tabular-nums'>
        <output className = 'block'>
          { waiting > 0 ? (
            <a
              className = '-mx-1.5 rounded-sm px-1.5 py-1 whitespace-nowrap underline-offset-2 outline-none hover:text-foreground hover:underline focus-visible:ring-2 focus-visible:ring-ring'
              data-waiting = { waiting }
              href = { props.nextPath }
              onClick = { (event) => {
                handleLinkClick(event);
                dropFocus(event);
              } }>
              <span className = 'font-medium text-foreground'>{ waiting }</span>{ ' ' }
              { waiting === 1 ? 'waits' : 'wait' } for you
            </a>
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
        { hasNews ? null : <LastCall design = { design } isTold = { isTold } /> }
      </div>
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
      ) : null }
    </div>
  );
};

/** under what waits for him, till the designer has what he called it for */
const LastCall = (props: { design: DesignInForce; isTold: boolean }) => {
  const { isSending, listens, sent } = props.design;
  const call = sent.findLast(({ isPrinted }) => !isPrinted);
  if (props.isTold || !(isSending || call)) return null;

  return (
    <output data-called className = 'block'>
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

interface RoundBarProps {
  isServerGone: boolean;
  design:       DesignInForce;
  /** the way to the next that waits for him */
  nextPath:     string;
  /** how many of the open tab wait for him */
  waiting:      number;
}
