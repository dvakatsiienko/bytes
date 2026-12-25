import { useEffectEvent, useLayoutEffect, useMemo, useRef } from 'react';
import type { ReactNode } from 'react';
import { ToggleGroup, ToggleGroupItem } from '@ui/kit/components/toggle-group';
import { useViewportStore } from '@xyflow/react';

import type { Route } from '../../layout/index.ts';
import type { Arrow } from '../../wire/index.ts';
import { markRect, marksAt } from '@/canvas/marks';
import type { MarksProps } from '@/canvas/marks';
import { panelSpot } from '@/canvas/panel-spot.ts';
import type { Point } from '@/canvas/place.ts';
import type { Rect } from '@/geometry';

/** what he can set on the picked part, beside it and never over it; an arrow has its kind, each drawn as it is */
export const PartPanel = (props: PartPanelProps) => {
  const [ x, y, zoom ] = useViewportStore(({ transform }) => transform);
  const w = useViewportStore(({ width }) => width);
  const h = useViewportStore(({ height }) => height);
  const { arrow, isCovered, marks, onKind, rects, route } = props;
  // a pan moves all of it together
  const on = useMemo(() => {
    const onScreen = (one: Rect): Rect => ({
      h: one.h * zoom,
      w: one.w * zoom,
      x: one.x * zoom,
      y: one.y * zoom,
    });

    return {
      line:   piecesOf(route.corners).map(onScreen),
      marks:  marks ? marksAt(marks, zoom).map(markRect) : [],
      others: [ ...rects.values() ].map(onScreen),
      words:  route.words && onScreen(route.words),
    };
  }, [ marks, rects, route, zoom ]);
  const moved = (one: Rect): Rect => ({ ...one, x: one.x + x, y: one.y + y });
  const isNarrow = w < NARROW;
  const free = {
    h: h - HEAD - (isNarrow ? FOOT_NARROW : FOOT),
    w: w - 2 * EDGE - (isCovered && !isNarrow ? CARD : 0),
    x: EDGE,
    y: HEAD,
  };
  const line = on.line.map(moved);
  const anchor = [ ...(on.words ? [ moved(on.words) ] : []), ...line ]
    .flatMap((one) => within(one, free) ?? [])
    // the words, else the longest piece in sight
    .toSorted((one, other) =>
      on.words ? 0 : other.w + other.h - (one.w + one.h),
    )[ 0 ];
  // of an arrow that is out of sight there is nothing to stand beside
  if (!anchor) return null;
  const at = panelSpot(SIZE, {
    anchor: isNarrow ? { h: 0, w, x: 0, y: h - FOOT_NARROW } : anchor,
    free,
    never:  [
      ...line,
      ...(on.words ? [ moved(on.words) ] : []),
      ...on.marks.map(moved),
    ],
    others: on.others.map(moved).filter((one) => within(one, free)),
  });
  const now = arrow.line ?? 'one-way';
  const itemListJSX = KINDS.map(([ kind, says ]) => {
    return (
      <ToggleGroupItem
        key = { kind }
        aria-label = { says }
        className = 'h-9 w-11 rounded-xl px-0 aria-pressed:bg-primary aria-pressed:text-primary-foreground pointer-coarse:h-11'
        title = { says }
        value = { kind }>
        <KindDrawn kind = { kind } />
      </ToggleGroupItem>
    );
  });

  return (
    <Slab at = { at } onGone = { props.onLeave }>
      <ToggleGroup
        aria-label = 'kind of the arrow'
        spacing = { 1 }
        value = { [ now ] }
        onClick = { ({ detail }) => {
          // the next key after a press of his mouse is for the drawing
          if (detail > 0) props.onLeave();
        } }
        onValueChange = { ([ next ]) => {
          // none: he pressed the one it is
          if (next !== undefined) onKind(next as Kind);
        } }>
        { itemListJSX }
      </ToggleGroup>
    </Slab>
  );
};

const Slab = (props: SlabProps) => {
  const slabRef = useRef<HTMLDivElement>(null);
  const { at, children } = props;
  const goneWithFocus = useEffectEvent(props.onGone);
  // a tool he takes by its letter, or a pan, takes the panel away under his keys
  useLayoutEffect(() => {
    const slab = slabRef.current;

    return () => {
      if (slab?.contains(document.activeElement)) goneWithFocus();
    };
  }, []);

  return (
    <div
      ref = { slabRef }
      data-panel
      className = 'slab absolute top-0 left-0 z-10 rounded-2xl p-1'
      style = {{
        transform: `translate(${ Math.round(at.x) }px, ${ Math.round(at.y) }px)`,
      }}>
      { children }
    </div>
  );
};

/** each as small as it is drawn: a line, and its heads */
const KindDrawn = (props: { kind: Kind }) => {
  const { kind } = props;

  return (
    <svg
      aria-hidden
      className = 'size-7 fill-none stroke-current'
      viewBox = '0 0 28 28'>
      <path
        d = 'M2 14H26'
        strokeDasharray = { kind === 'dashed' ? '5 3' : undefined }
        strokeWidth = '1.75'
      />
      { kind === 'plain' ? null : (
        <path d = 'M20 9 26 14 20 19' strokeWidth = '1.75' />
      ) }
      { kind === 'two-way' ? (
        <path d = 'M8 9 2 14 8 19' strokeWidth = '1.75' />
      ) : null }
    </svg>
  );
};
const KINDS = [
  [ 'one-way', 'one way' ],
  [ 'two-way', 'both ways' ],
  [ 'plain', 'a line' ],
  [ 'dashed', 'dashed' ],
] as const;
type Kind = (typeof KINDS)[ number ][ 0 ];

/** a rect round each piece of a line, with room for its heads and its grips */
const piecesOf = (corners: readonly Point[]): Rect[] =>
  corners.slice(1).map((to, index) => {
    const from = corners[ index ] ?? to;

    return {
      h: Math.abs(to.y - from.y),
      w: Math.abs(to.x - from.x),
      x: Math.min(from.x, to.x),
      y: Math.min(from.y, to.y),
    };
  });
/** what of it lies in the other; one with no width is a line and still something */
const within = (one: Rect, room: Rect): Rect | undefined => {
  const [ x, y ] = [ Math.max(one.x, room.x), Math.max(one.y, room.y) ];
  const [ w, h ] = [
    Math.min(one.x + one.w, room.x + room.w) - x,
    Math.min(one.y + one.h, room.y + room.h) - y,
  ];

  return w >= 0 && h >= 0 ? { h, w, x, y } : undefined;
};

/** of the panel, and of what stands at the edges of the window, in screen px */
const SIZE = { h: 44, w: 196 };
const EDGE = 12;
const HEAD = 72;
const FOOT = 76;
const FOOT_NARROW = 164;
const CARD = 336;
const NARROW = 672;

interface SlabProps {
  at:       Point;
  children: ReactNode;
  /** it went away with the focus in it */
  onGone:   () => void;
}

interface PartPanelProps {
  arrow:     Arrow;
  /** the card about a part stands at the right */
  isCovered: boolean;
  /** none on a picture */
  marks:     MarksProps | undefined;
  onKind:    (kind: Kind) => void;
  /** back to the arrow */
  onLeave:   () => void;
  rects:     ReadonlyMap<string, Rect>;
  route:     Route;
}
