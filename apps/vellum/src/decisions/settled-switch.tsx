import { Switch } from '@ui/kit/components/switch';

import type { SettledDecisions } from '@/decisions/settled.ts';
import { hintOf, isKeyOf, KeyCaps } from '@/keys';

/** the decisions that are done with, away until he wants them */
export const SettledSwitch = (props: { settled: SettledDecisions }) => {
  const { count, isShown, toggle } = props.settled;
  if (!props.settled.hasLine) return null;

  return (
    <div className = 'settled-bar py-1'>
      { /* by keyboard the switch in it is the way */ }
      { /* oxlint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-noninteractive-element-interactions */ }
      <label
        className = 'mx-2 flex h-9 cursor-pointer items-center gap-2 rounded-2xl px-3.5 text-xs text-muted-foreground transition-colors select-none hover:bg-card/60 hover:text-foreground'
        data-settled = { count }
        title = { `${ isShown ? 'hide' : 'show' } the decisions you made and sent (${ hintOf('settled') })` }
        // a press by hand is the line's own: through the label the switch would keep the focus, and take the next Enter
        onClick = { (event) => {
          if (event.detail === 0) return;
          event.preventDefault();
          toggle();
        } }>
        <span className = 'tabular-nums'>
          <span className = 'sr-only'>show </span>
          { count } settled
        </span>
        <span aria-hidden className = 'ml-auto'>
          <KeyCaps of = 'settled' />
        </span>
        <Switch
          checked = { isShown }
          className = 'pointer-events-none data-unchecked:bg-foreground/45'
          size = 'sm'
          onCheckedChange = { toggle }
          onKeyDown = { (event) => {
            // ⌘Enter sends the open decision, wherever the focus is
            if (isKeyOf(event, 'send')) event.preventBaseUIHandler();
          } }
        />
      </label>
    </div>
  );
};
