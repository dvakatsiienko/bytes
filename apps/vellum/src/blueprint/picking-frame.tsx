import { useViewportStore, ViewportPortal } from '@xyflow/react';

import type { Rect } from '@/geometry';

/** the frame under his mouse, which picks what it touches */
export const PickingFrame = (props: { rect: Rect }) => {
  const { h, w, x, y } = props.rect;
  const zoom = useViewportStore(({ transform }) => transform[ 2 ]);

  return (
    <ViewportPortal>
      <div
        aria-hidden
        data-frame
        className = 'pointer-events-none absolute z-[calc(var(--top-sheet)+7000)] bg-primary/8'
        style = {{
          height:    h,
          outline:   `${ 1 / zoom }px solid var(--primary)`,
          transform: `translate(${ x }px, ${ y }px)`,
          width:     w,
        }}
      />
    </ViewportPortal>
  );
};
