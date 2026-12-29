import { useViewportStore, ViewportPortal } from '@xyflow/react';
import { cn } from 'cn';

import type { ShapeTool } from '@/blueprint/draw.ts';
import { OVER_SHEETS } from '@/blueprint/heights.ts';
import type { Rect } from '@/geometry';

/** the shape under his pen, until he lets go */
export const DrawnShape = (props: { kind: ShapeTool; rect: Rect }) => {
  const { h, w, x, y } = props.rect;
  const zoom = useViewportStore(({ transform }) => transform[ 2 ]);

  return (
    <ViewportPortal>
      <div
        aria-hidden
        data-drawn-shape
        className = { cn(
          'pointer-events-none absolute bg-primary/8',
          SHAPES[ props.kind ],
        ) }
        style = {{
          height:    h,
          outline:   `${ 2 / zoom }px solid var(--primary)`,
          transform: `translate(${ x }px, ${ y }px)`,
          width:     w,
          zIndex:    OVER_PARTS,
        }}
      />
    </ViewportPortal>
  );
};
const SHAPES = {
  box:     'rounded-[14px]',
  circle:  'rounded-[50%]',
  section: 'rounded-[22px]',
  text:    'rounded-lg',
} as const satisfies Record<ShapeTool, string>;
const OVER_PARTS = OVER_SHEETS + 3400;
