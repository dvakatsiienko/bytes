import { useEffect, useEffectEvent, useMemo, useRef, useState } from 'react';
import type { PointerEvent } from 'react';

import { nextId } from '../../layout/index.ts';
import type { Highest } from '../../layout/index.ts';
import { freeSpot, shapeIn } from '@/canvas/draw.ts';
import type { NewShape, Pen } from '@/canvas/draw.ts';
import type { Parts, Point } from '@/canvas/place.ts';
import { SLOP } from '@/canvas/use-hand.ts';
import type { Drawn } from '@/canvas/view.ts';
import type { Rect } from '@/geometry';
import type { Tool } from '@/keys';

/** his pen, from the press to where he lets go. It is kept by where he pressed on the canvas, so a view that moves under it changes nothing */
export const useDraw = (given: Given) => {
  const { drawn, file, highest, open, tool } = given;
  const [ stroke, setStroke ] = useState<Stroke>();
  const lastRef = useRef<Point>(undefined);
  const penOf = ({ from, kind, to }: Stroke): Pen => ({
    from,
    id: nextId(new Map(file), kind, highest),
    to,
  });
  const shape = useMemo(
    () => stroke?.to && shapeIn(drawn, file, open, penOf(stroke)),
    // oxlint-disable-next-line react-hooks/exhaustive-deps
    [ drawn, file, highest, open, stroke ],
  );
  const drop = () => {
    lastRef.current = undefined;
    setStroke(undefined);
  };
  const make = (one: Stroke) => {
    drop();
    const made = shapeIn(drawn, file, open, penOf(one));
    if (!made) return;
    if (made.closed === undefined) given.onDrawn({ ...made, kind: one.kind });
    else given.onClosed(made.closed);
  };
  const strokeTo = (one: Stroke, at: Point): Stroke => {
    const isFar = Math.hypot(at.x - one.at.x, at.y - one.at.y) >= SLOP;

    return isFar || one.to ? { ...one, to: given.toCanvas(at) ?? one.to } : one;
  };
  // no release is heard from another window
  const dropNow = useEffectEvent(drop);
  useEffect(() => {
    const handleBlur = () => dropNow();
    window.addEventListener('blur', handleBlur);

    return () => window.removeEventListener('blur', handleBlur);
  }, []);

  return {
    begin: (event: PointerEvent) => {
      const at = pointOf(event);
      const from = given.toCanvas(at);
      if (tool && from) setStroke({ at, from, kind: tool });
      lastRef.current = at;
    },
    drop,
    isDrawing: stroke !== undefined,
    letGo:     (event: PointerEvent) => {
      if (stroke) make(strokeTo(stroke, pointOf(event)));
    },
    /** the mouse went on, or the view did under it */
    move: (event?: PointerEvent) => {
      if (!stroke) return;
      if (event) {
        if (event.buttons !== 1) return drop();
        lastRef.current = pointOf(event);
      }
      const next = lastRef.current && strokeTo(stroke, lastRef.current);
      if (!next || next === stroke) return;
      // from here on it is heard outside of the window too
      if (event && !stroke.to)
        event.currentTarget.setPointerCapture(event.pointerId);
      setStroke(next);
    },
    /** with no mouse, in the middle of what he sees */
    place: (sight: Rect) => {
      if (!tool) return;
      const id = nextId(new Map(file), tool, highest);
      make({
        at:   { x: 0, y: 0 },
        from: freeSpot(drawn, id, sight),
        kind: tool,
      });
    },
    shape,
  };
};
const pointOf = (event: PointerEvent): Point => ({
  x: event.clientX,
  y: event.clientY,
});

interface Stroke extends Omit<Pen, 'id'> {
  /** the press, in the window */
  at:   Point;
  kind: Tool;
}

interface Given {
  drawn:    Drawn;
  file:     Parts;
  /** the numbers that were given before */
  highest:  Highest;
  /** he began on a closed level, which takes nothing */
  onClosed: (level: string) => void;
  onDrawn:  (shape: NewShape) => void;
  open:     ReadonlySet<string>;
  tool:     Tool | undefined;
  /** a place in the window, on the canvas */
  toCanvas: (at: Point) => Point | undefined;
}
