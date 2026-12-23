import { Button } from '@ui/kit/components/button';
import { cn } from 'cn';
import { CheckIcon } from 'lucide-react';

import type { AskView } from '../../wire/index.ts';
import { hasChoice, ignoreRepeat, isSent } from '@/asks/ask-order.ts';
import { useHold } from '@/asks/use-hold.ts';

/** the tick beside the line: a tap makes the ask ready or takes that back, a hold sends it now */
export const TickButton = (props: TickButtonProps) => {
  // words in the line are not in the answer yet, so the next press ticks them too
  const isAsGiven = !(props.hasDraft || props.isEditing);
  const isTicked = props.ask.state !== 'open' && isAsGiven;
  const isDone = isSent(props.ask) && isAsGiven;
  const press = () => (isTicked ? props.onUntick() : props.onTick(false));
  const { fillRef, handlePointerDown } = useHold(
    JSON.stringify([ props.ask.id, props.ask.state, props.ask.answer ]),
    {
      // the designer has it already
      hold: () => {
        if (!isDone) props.onTick(true);
      },
      tap: press,
    },
  );
  const label = (() => {
    if (isDone) return 'sent';
    if (isTicked) return 'ready';

    // he took it back and said nothing new: what sends is the button that tells it
    const isTakenBack =
      props.ask.answer?.sentPick !== undefined &&
      !(hasChoice(props.ask) || props.hasDraft);

    if (!props.isLast || !props.canTick || isTakenBack) return 'tick';

    return props.ask.state === 'open' ? 'send the round' : 'send the change';
  })();

  return (
    <Button
      aria-describedby = { props.hintId }
      aria-pressed = { isTicked }
      className = 'key key-lit relative h-11 min-w-22 overflow-hidden rounded-xl max-md:h-10'
      disabled = { !props.canTick }
      type = 'button'
      variant = 'ghost'
      // the pointer's own press is told apart above; a key's click has no detail
      onClick = { (event) => {
        if (event.detail === 0) press();
      } }
      onKeyDown = { ignoreRepeat }
      // the press leaves the focus in the line, so its words go with the tick, in one save
      onMouseDown = { (event) => event.preventDefault() }
      onPointerDown = { handlePointerDown }>
      <span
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
    </Button>
  );
};

export interface TickButtonProps {
  ask:       AskView;
  /** something is picked or written */
  canTick:   boolean;
  hasDraft:  boolean;
  /** a note he gave is back in the line, changed or not yet */
  isEditing: boolean;
  /** the line that says why the tick is off */
  hintId:    string;
  /** its tick sends the round */
  isLast:    boolean;
  onTick:    (sendNow: boolean) => void;
  onUntick:  () => void;
}
