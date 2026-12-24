import { Button } from '@ui/kit/components/button';
import { useViewportStore } from '@xyflow/react';
import {
  ChevronsDownUpIcon,
  MaximizeIcon,
  MinusIcon,
  PlusIcon,
} from 'lucide-react';

import { dropFocus } from '@/nav';

/** the zoom by hand, for a mouse with no wheel and for a phone; each has its key too */
export const ZoomBar = (props: ZoomBarProps) => {
  const percent = useViewportStore(({ transform }) =>
    Math.round(transform[ 2 ] * 100),
  );

  return (
    <div className = 'slab absolute bottom-3 left-3 z-10 flex items-center rounded-2xl p-1'>
      <Button
        aria-label = 'zoom out'
        className = 'size-9 rounded-xl max-md:size-11'
        title = 'zoom out (-)'
        variant = 'ghost'
        onClick = { (event) => {
          props.onZoom(false);
          dropFocus(event);
        } }>
        <MinusIcon />
      </Button>
      <span className = 'w-11 text-center text-xs text-muted-foreground tabular-nums max-[380px]:hidden'>
        { percent }%
      </span>
      <Button
        aria-label = 'zoom in'
        className = 'size-9 rounded-xl max-md:size-11'
        title = 'zoom in (+)'
        variant = 'ghost'
        onClick = { (event) => {
          props.onZoom(true);
          dropFocus(event);
        } }>
        <PlusIcon />
      </Button>
      <Button
        aria-label = 'show the whole drawing'
        className = 'size-9 rounded-xl max-md:size-11'
        title = 'show the whole drawing (f)'
        variant = 'ghost'
        onClick = { (event) => {
          props.onFit();
          dropFocus(event);
        } }>
        <MaximizeIcon />
      </Button>
      { props.canClose === undefined ? null : (
        <Button
          aria-label = 'close all that is open'
          className = 'size-9 rounded-xl max-md:size-11'
          disabled = { !props.canClose }
          title = 'close all that is open (shift x)'
          variant = 'ghost'
          onClick = { props.onCloseAll }>
          <ChevronsDownUpIcon />
        </Button>
      ) }
    </div>
  );
};

interface ZoomBarProps {
  /** something is open; none in a drawing where nothing opens */
  canClose:   boolean | undefined;
  onCloseAll: () => void;
  onFit:      () => void;
  onZoom:     (isIn: boolean) => void;
}
