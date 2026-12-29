import { useViewportStore, ViewportPortal } from '@xyflow/react';
import { cn } from 'cn';

import { SHEET } from '@/blueprint/heights.ts';

/** what an open level lies over, dimmed: a press there comes to this and to nothing under it */
export const Veil = (props: VeilProps) => {
  const [ x, y, zoom ] = useViewportStore(({ transform }) => transform);

  return (
    <ViewportPortal>
      <div
        data-veil = { props.over > 0 ? 'on' : 'off' }
        className = { cn(
          'absolute h-dvh w-dvw origin-top-left',
          props.isOnTile && 'cursor-pointer',
        ) }
        style = {{
          transform: `scale(${ 1 / zoom }) translate(${ -x }px, ${ -y }px)`,
          // while it fades away it stays over all that was dimmed
          zIndex:    Math.max(1, props.over) * SHEET - 1,
        }}
      />
    </ViewportPortal>
  );
};

interface VeilProps {
  /** his mouse is over a closed level under it, which a press opens */
  isOnTile: boolean;
  /** the sheet it lies right under; 0 while no level is open */
  over:     number;
}
