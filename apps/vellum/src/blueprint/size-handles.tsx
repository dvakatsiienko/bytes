import { useViewportStore, ViewportPortal } from '@xyflow/react';

import { SIDES } from '../../wire/index.ts';
import type { Side } from '../../wire/index.ts';
import type { Held } from '@/blueprint/hand.ts';
import { OVER_SHEETS } from '@/blueprint/heights.ts';
import type { Rect } from '@/geometry';
import { capsOf } from '@/keys';

/** what he takes the picked part by to make it larger or smaller: as large in the window at every zoom, and none for a finger, which moves the drawing */
export const SizeHandles = (props: { rect: Rect }) => {
  const { h, w, x, y } = props.rect;
  const zoom = useViewportStore(({ transform }) => transform[ 2 ]);
  /** from the middle of the part, in the window; on a tiny one they stand further apart, so each can be pressed */
  const far = (length: number) =>
    Math.max((length * zoom) / 2 + OUT, HANDLE_PX);

  return (
    <ViewportPortal>
      <div
        aria-hidden
        className = 'absolute size-0 pointer-coarse:hidden'
        style = {{
          transform: `translate(${ x + w / 2 }px, ${ y + h / 2 }px) scale(${ 1 / zoom })`,
          zIndex:    OVER_PARTS,
        }}>
        { SIDES.map((side) => (
          <span
            key = { side }
            className = 'pointer-events-auto absolute -mt-3 -ml-3 grid size-6 place-items-center after:size-2.5 after:rounded-[3px] after:border-2 after:border-primary after:bg-background hover:after:bg-primary'
            data-handle = { side }
            style = {{
              cursor: CURSORS[ side ],
              left:   signOf(side, 'w', 'e') * far(w),
              top:    signOf(side, 'n', 's') * far(h),
            }}
            title = {
              side === 'se'
                ? `drag, or ${ capsOf('stretch').slice(0, -1).join('') } with an arrow key`
                : undefined
            }
          />
        )) }
      </div>
    </ViewportPortal>
  );
};

const signOf = (side: Side, before: string, after: string) =>
  side.includes(before) ? -1 : side.includes(after) ? 1 : 0;

/** the mouse while he holds a part: `v` is the plain arrow, by a handle it says which way */
export const cursorOf = ({ isCopy, resize }: Held) =>
  resize ? CURSORS[ resize.side ] : isCopy ? 'copy' : 'default';

const CURSORS = {
  e:  'ew-resize',
  n:  'ns-resize',
  ne: 'nesw-resize',
  nw: 'nwse-resize',
  s:  'ns-resize',
  se: 'nwse-resize',
  sw: 'nesw-resize',
  w:  'ew-resize',
} as const satisfies Record<Side, string>;
/** the side of one, in window px */
const HANDLE_PX = 24;
/** the middle of one is so far out of the part */
const OUT = 6;
const OVER_PARTS = OVER_SHEETS + 3500;
