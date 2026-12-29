import { useMemo } from 'react';
import { useViewportStore } from '@xyflow/react';

import { outlineOf } from '../../layout/index.ts';
import { cardRect, cornerRect } from '@/blueprint/card-spot.ts';
import { panelSpot, withHandles } from '@/blueprint/panel-spot.ts';
import type { Parts } from '@/blueprint/place.ts';
import { Sketch } from '@/blueprint/sketch';
import type { CardPlace } from '@/blueprint/use-card.ts';
import { isNarrow } from '@/blueprint/view.ts';
import type { Rect } from '@/geometry';

/** what a closed level holds, small and with no words, beside its tile; it takes no press */
export const LevelPeek = (props: LevelPeekProps) => {
  const { box, card, file, id, rects } = props;
  const [ x, y, zoom ] = useViewportStore(({ transform }) => transform);
  const w = useViewportStore(({ width }) => width);
  const h = useViewportStore(({ height }) => height);
  const outline = useMemo(() => outlineOf(file, id), [ file, id ]);
  if (outline.shapes.length === 0) return null;
  const inWindow = (one: Rect): Rect => ({
    h: one.h * zoom,
    w: one.w * zoom,
    x: one.x * zoom + x,
    y: one.y * zoom + y,
  });
  const own = withHandles(inWindow(box));
  // the card took its spot first
  const over =
    card &&
    (card.spot
      ? cardRect(card.spot, own, card.size)
      : cornerRect(card.size, { h, w }));
  const at = panelSpot(SIZE, {
    anchor: own,
    free:   {
      h: h - HEAD - (isNarrow({ w }) ? FOOT_NARROW : FOOT),
      w: w - 2 * EDGE,
      x: EDGE,
      y: HEAD,
    },
    never:  [ own, ...(over ? [ over ] : []) ],
    others: [ ...rects ].flatMap(([ one, rect ]) =>
      one === id ? [] : [ inWindow(rect) ],
    ),
  });
  if (!at.isClear) return null;

  return (
    <div
      key = { id }
      aria-hidden
      className = 'level-peek slab pointer-events-none absolute top-0 left-0 z-10 rounded-2xl p-3'
      data-peek = { id }
      style = {{
        height:    SIZE.h,
        transform: `translate(${ Math.round(at.x) }px, ${ Math.round(at.y) }px)`,
        width:     SIZE.w,
      }}>
      <Sketch least = { LEAST } outline = { outline } />
    </div>
  );
};

const LEAST = [ 260, 160 ] as const;
const SIZE = { h: 148, w: 232 };
const EDGE = 12;
const HEAD = 72;
const FOOT = 76;
const FOOT_NARROW = 164;

interface LevelPeekProps {
  box:   Rect;
  /** where the card about the same level stands */
  card:  CardPlace | undefined;
  file:  Parts;
  id:    string;
  rects: ReadonlyMap<string, Rect>;
}
