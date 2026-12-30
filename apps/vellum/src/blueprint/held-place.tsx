import { useViewportStore, ViewportPortal } from '@xyflow/react';

import type { Held } from '@/blueprint/hand.ts';
import { apart } from '@/blueprint/hand.ts';
import { onTop } from '@/blueprint/heights.ts';
import type { Rect } from '@/geometry';

/** the section he would drop it into, and where it will stand there when that is not where he holds it: an outline, and a line to it from afar */
export const HeldPlace = (props: { held: Seen }) => {
  const { closed, into, others = [], resize } = props.held;
  const otherListJSX = others.map((one) => {
    return <HeldPlace key = { one.id } held = { one } />;
  });

  return (
    <>
      { into && !closed && !resize ? <Into rect = { into } /> : null }
      { closed ? null : <Landing held = { props.held } /> }
      { closed ? null : otherListJSX }
    </>
  );
};

const Into = (props: { rect: Rect }) => {
  const { h, w, x, y } = props.rect;
  const zoom = useViewportStore(({ transform }) => transform[ 2 ]);

  return (
    <ViewportPortal>
      <div
        aria-hidden
        data-into
        className = 'pointer-events-none absolute rounded-[22px] bg-primary/8'
        style = {{
          height:    h,
          outline:   `${ 2.5 / zoom }px solid var(--primary)`,
          transform: `translate(${ x }px, ${ y }px)`,
          width:     w,
          zIndex:    onTop(0),
        }}
      />
    </ViewportPortal>
  );
};

const Landing = (props: { held: Seen }) => {
  const { landing, rect } = props.held;
  const zoom = useViewportStore(({ transform }) => transform[ 2 ]);
  const far = apart(props.held);
  // the desk may show it larger than the section it comes from
  if (far === 0 && landing.w === rect.w && landing.h === rect.h) return null;
  const [ from, to ] = [ rect, landing ].map(({ h, w, x, y }) => ({
    x: x + w / 2 - landing.x,
    y: y + h / 2 - landing.y,
  })) as [Middle, Middle];

  return (
    <ViewportPortal>
      <div
        aria-hidden
        data-landing
        className = 'pointer-events-none absolute rounded-[14px]'
        style = {{
          height:    landing.h,
          outline:   `${ 1.5 / zoom }px solid var(--primary)`,
          transform: `translate(${ landing.x }px, ${ landing.y }px)`,
          width:     landing.w,
          zIndex:    OVER_PARTS,
        }}>
        { far * zoom > FAR_PX ? (
          <svg className = 'absolute top-0 left-0 size-px overflow-visible'>
            <line
              className = 'stroke-primary'
              strokeWidth = { 1.5 / zoom }
              x1 = { from.x }
              x2 = { to.x }
              y1 = { from.y }
              y2 = { to.y }
            />
          </svg>
        ) : null }
      </div>
    </ViewportPortal>
  );
};
/** nearer than this, in window px, he sees what belongs together */
const FAR_PX = 60;
/** and under the part in his hand */
const OVER_PARTS = onTop(3400);

type Seen = Pick<
  Held,
  'closed' | 'into' | 'landing' | 'others' | 'rect' | 'resize'
>;

interface Middle {
  x: number;
  y: number;
}
