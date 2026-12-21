import type { ReactNode } from 'react';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@ui/kit/components/tooltip';

// the one dark bubble over an icon-only control, 24 px tall at 12 / 500, on hover and on keyboard focus alike: the
// kit's tooltip, dressed as the pill's chrome. the control's accessible name carries the same words. the trigger is a
// span around the control, so a disabled control still shows its bubble on hover
export const Hint = (props: HintProps) => {
  return (
    <Tooltip>
      <TooltipTrigger
        closeOnClick = { false }
        delay = { 0 }
        render = {
          <span className = { `inline-flex shrink-0 ${ props.className ?? '' }` } />
        }>
        { props.children }
      </TooltipTrigger>
      <TooltipContent
        data-hint
        className = 'h-6 rounded-md bg-pill px-2 py-0 font-medium text-pill-ink shadow-md *:hidden'
        side = { props.side === 'right' ? 'right' : 'bottom' }
        sideOffset = { 6 }>
        { props.text }
      </TooltipContent>
    </Tooltip>
  );
};

interface HintProps {
  children:   ReactNode;
  // the trigger is the flex item: a margin that places the control goes here
  className?: string;
  // right inside a scrolling list, where a bubble below the last row would be cut
  side?:      'below' | 'right';
  text:       string;
}
