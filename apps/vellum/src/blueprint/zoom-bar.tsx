import { Button } from '@ui/kit/components/button';
import { useViewportStore } from '@xyflow/react';
import {
  ChevronsDownUpIcon,
  MaximizeIcon,
  MinusIcon,
  PlusIcon,
  Redo2Icon,
  Undo2Icon,
} from 'lucide-react';

import type { BlueprintView } from '../../wire/index.ts';
import { hintOf } from '@/keys';
import { dropFocus } from '@/nav';

/** the zoom by hand, for a mouse with no wheel and for a phone, and his steps back and on; each has its key too */
export const ZoomBar = (props: ZoomBarProps) => {
  const percent = useViewportStore(({ transform }) =>
    Math.round(transform[ 2 ] * 100),
  );

  return (
    <div className = 'slab absolute bottom-3 left-3 z-10 flex items-center rounded-2xl p-1'>
      <Button
        aria-label = 'zoom out'
        className = 'size-9 rounded-xl max-md:size-11'
        title = { `zoom out (${ hintOf('zoomOut') })` }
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
        title = { `zoom in (${ hintOf('zoomIn') })` }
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
        title = { `show the whole drawing (${ hintOf('fit') })` }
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
          title = { `close all that is open (${ hintOf('closeAll') })` }
          variant = 'ghost'
          onClick = { props.onCloseAll }>
          <ChevronsDownUpIcon />
        </Button>
      ) }
      { /* a finger changes nothing here, and at 390 px the bar is full */ }
      <Button
        aria-label = 'take back my last change'
        className = 'size-9 rounded-xl max-md:hidden'
        disabled = { !props.steps.undo }
        title = { `take back my last change (${ hintOf('undo') })` }
        variant = 'ghost'
        onClick = { (event) => {
          props.onStep('undo');
          dropFocus(event);
        } }>
        <Undo2Icon />
      </Button>
      <Button
        aria-label = 'do it again'
        className = 'size-9 rounded-xl max-md:hidden'
        disabled = { !props.steps.redo }
        title = { `do it again (${ hintOf('redo') })` }
        variant = 'ghost'
        onClick = { (event) => {
          props.onStep('redo');
          dropFocus(event);
        } }>
        <Redo2Icon />
      </Button>
    </div>
  );
};

interface ZoomBarProps {
  /** something is open; none in a drawing where nothing opens */
  canClose:   boolean | undefined;
  onCloseAll: () => void;
  onFit:      () => void;
  onStep:     (does: keyof BlueprintView[ 'steps' ]) => void;
  onZoom:     (isIn: boolean) => void;
  steps:      BlueprintView[ 'steps' ];
}
