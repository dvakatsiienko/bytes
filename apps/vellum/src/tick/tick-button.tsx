import { Button } from '@ui/kit/components/button';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@ui/kit/components/tooltip';
import { cn } from 'cn';
import { CheckIcon } from 'lucide-react';

import { Caps, KeyCaps } from '@/keys';
import { ignoreRepeat } from '@/tick/ignore-repeat.ts';
import { useHold } from '@/tick/use-hold.ts';

/** the tick beside the line of a question: a tap ticks its answer or takes that back, a hold ticks and wakes */
export const TickButton = (props: TickButtonProps) => {
  const { isTicked } = props;
  const press = () => (isTicked ? props.onUntick() : props.onTick(false));
  const { fillRef, handlePointerDown } = useHold({
    // one in a call already has nothing to wake for
    hold: () => {
      if (!props.isHandedOver) props.onTick(true);
    },
    tap: press,
  });
  const buttonJSX = (
    <Button
      data-tick
      aria-describedby = { props.hintId }
      aria-pressed = { isTicked }
      disabled = { !props.canTick }
      type = 'button'
      variant = 'ghost'
      className = { cn(
        'key relative h-11 min-w-22 overflow-hidden rounded-xl',
        props.className,
        props.isLit && 'key-lit',
      ) }
      // the pointer's own press is told apart above; a key's click has no detail
      onClick = { (event) => {
        if (event.detail === 0) press();
      } }
      onKeyDown = { ignoreRepeat }
      // the press leaves the focus in the line, so its words go with the tick, in one save
      onMouseDown = { (event) => event.preventDefault() }
      onPointerDown = { handlePointerDown }>
      <span
        key = { props.holding }
        ref = { fillRef }
        aria-hidden
        className = 'absolute inset-0 origin-left scale-x-0 bg-current opacity-20'
      />
      <CheckIcon
        aria-hidden
        className = { cn(
          isTicked && 'rounded-full bg-done p-0.5 text-done-ink',
          !props.canTick && 'opacity-40',
        ) }
      />
      tick
      { isTicked ? null : <KeyCaps of = 'tick' /> }
    </Button>
  );

  return (
    <Tooltip>
      <TooltipTrigger delay = { 300 } render = { buttonJSX } />
      <TooltipContent
        data-ways
        className = 'grid grid-cols-[auto_auto] gap-x-3 gap-y-1'
        // over the line he would type in it is in the way
        side = 'bottom'>
        <span className = 'flex gap-1'>
          <KeyCaps of = 'tick' />
        </span>
        tick
        <span className = 'flex gap-1'>
          <KeyCaps of = 'send' />
        </span>
        tick and wake
        <span className = 'flex gap-1'>
          <Caps caps = { [ 'hold' ] } />
        </span>
        tick and wake
      </TooltipContent>
    </Tooltip>
  );
};

export interface TickButtonProps {
  /** there is something to say yes to */
  canTick:      boolean;
  className?:   string;
  /** the line that says why the tick is off */
  hintId:       string;
  /** what a hold is about: once it changes, the hold ends */
  holding:      string;
  /** ticked, and in a call or read */
  isHandedOver: boolean;
  /** something is said here that only a tick sends */
  isLit?:       boolean;
  /** words in the line are not in the answer yet, so then it is not: the next press ticks them too */
  isTicked:     boolean;
  onTick:       (sendNow: boolean) => void;
  onUntick:     () => void;
}
