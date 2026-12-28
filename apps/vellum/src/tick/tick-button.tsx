import { Button } from '@ui/kit/components/button';
import { Kbd } from '@ui/kit/components/kbd';
import { cn } from 'cn';
import { CheckIcon } from 'lucide-react';

import { ignoreRepeat } from '@/tick/ignore-repeat.ts';
import { useHold } from '@/tick/use-hold.ts';

/** the tick beside the line of a question: a tap makes its answer ready or takes that back, a hold sends it now */
export const TickButton = (props: TickButtonProps) => {
  const { isSent, isTicked } = props;
  const press = () => (isTicked ? props.onUntick() : props.onTick(false));
  const { fillRef, handlePointerDown } = useHold({
    // the agent has it already
    hold: () => {
      if (!isSent) props.onTick(true);
    },
    tap: press,
  });
  const label = (() => {
    if (isTicked && props.isRead) return 'ticked';
    if (isSent) return 'sent';
    if (isTicked) return 'ready';

    return props.sends ?? props.says ?? 'tick';
  })();

  return (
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
        // it is lit only when a tap already sends
        props.sends && 'key-lit',
      ) }
      title = {
        isTicked
          ? 'press to take it back'
          : 'tick it, or hold to send it at once'
      }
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
      { label }
      { isSent || isTicked || props.sends ? null : <Kbd>⏎</Kbd> }
    </Button>
  );
};

export interface TickButtonProps {
  /** there is something to say yes to */
  canTick:    boolean;
  className?: string;
  /** no send takes it: an agent reads it as it stands there */
  isRead?:    boolean;
  /** the line that says why the tick is off */
  hintId:     string;
  /** what a hold is about: once it changes, the hold ends */
  holding:    string;
  /** ticked, and an agent has it */
  isSent:     boolean;
  /** words in the line are not in the answer yet, so then it is not: the next press ticks them too */
  isTicked:   boolean;
  onTick:     (sendNow: boolean) => void;
  onUntick:   () => void;
  /** what the tick means, where nothing beside it says so */
  says?:      string | undefined;
  /** what a tap sends already, in the button's own words */
  sends?:     string | undefined;
}
