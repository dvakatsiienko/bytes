import { useViewportStore, ViewportPortal } from '@xyflow/react';
import { cn } from 'cn';

import { isLevel, kindOf } from '../../wire/index.ts';
import type { Kind } from '../../wire/index.ts';
import type { HeldEnd } from '@/blueprint/arrow-ends.ts';
import { EndPoint, EndPoints } from '@/blueprint/end-grips';
import { OVER_SHEETS } from '@/blueprint/heights.ts';
import { pathOf } from '@/blueprint/parts';
import type { DrawnArrow as Arrow } from '@/blueprint/use-draw-arrow.ts';
import type { Drawn } from '@/blueprint/view.ts';

/** the arrow he draws, till it is in the file: the parts it would take have a ring */
export const DrawnArrow = (props: { arrow: Arrow; drawn: Drawn }) => {
  const { parts, rects } = props.drawn;
  const zoom = useViewportStore(({ transform }) => transform[ 2 ]);
  const { ends, isLine, points = [], way } = props.arrow;
  const ringListJSX = ends.map((id) => {
    const rect = rects.get(id);

    return rect ? (
      <div
        key = { id }
        aria-hidden
        data-arrow-end = { id }
        className = { cn(
          'pointer-events-none absolute',
          isLevel(parts.get(id)) ? SHAPES.box : SHAPES[ kindOf(id) ],
        ) }
        style = {{
          height:        rect.h,
          outline:       `${ 3 / zoom }px solid var(--ring-line)`,
          outlineOffset: 2 / zoom,
          transform:     `translate(${ rect.x }px, ${ rect.y }px)`,
          width:         rect.w,
          zIndex:        OVER_PARTS,
        }}
      />
    ) : null;
  });

  return (
    <ViewportPortal>
      { ringListJSX }
      { points.map((at) => {
        return <EndPoint key = { `${ at.x } ${ at.y }` } isTaken at = { at } zoom = { zoom } />;
      }) }
      { way ? (
        <svg
          aria-hidden
          data-drawn-arrow
          className = 'pointer-events-none absolute top-0 left-0 size-px overflow-visible'
          style = {{ zIndex: OVER_PARTS }}>
          <path
            className = 'arrow arrow-lit fill-none'
            d = { pathOf(way.corners) }
            markerEnd = { isLine ? undefined : 'url(#head-lit)' }
          />
        </svg>
      ) : null }
    </ViewportPortal>
  );
};

/** the part it would take has a ring, and a dot stands on the very point */
export const EndInHand = (props: { drawn: Drawn; held: HeldEnd }) => {
  const { points, taken } = props.held;

  return (
    <>
      <DrawnArrow arrow = {{ ends: taken ? [ taken ] : [] }} drawn = { props.drawn } />
      <EndPoints points = { points } />
    </>
  );
};
const SHAPES = {
  arrow:   '',
  screen:  'rounded-md',
  box:     'rounded-[14px]',
  circle:  'rounded-[50%]',
  section: 'rounded-[22px]',
  text:    'rounded-lg',
} as const satisfies Record<Kind, string>;
const OVER_PARTS = OVER_SHEETS + 3400;
