import { useEffect, useEffectEvent, useRef, useState } from 'react';
import type { PointerEvent } from 'react';

import type { Point } from '@/canvas/place.ts';
import { SLOP } from '@/canvas/use-hand.ts';
import type { Tool } from '@/keys';

/** his mouse with a tool, from the press to where he lets go. It is kept by where he pressed on the canvas, so a view that moves under it changes nothing */
export const useStroke = (
  /** a place in the window, on the canvas */
  toCanvas: (at: Point) => Point | undefined,
) => {
  const [ stroke, setStroke ] = useState<Stroke>();
  const lastRef = useRef<Point>(undefined);
  const drop = () => {
    lastRef.current = undefined;
    setStroke(undefined);
  };
  const strokeTo = (one: Stroke, at: Point): Stroke => {
    const isFar = Math.hypot(at.x - one.at.x, at.y - one.at.y) >= SLOP;

    return isFar || one.to ? { ...one, to: toCanvas(at) ?? one.to } : one;
  };
  // no release is heard from another window
  const dropNow = useEffectEvent(drop);
  useEffect(() => {
    const handleBlur = () => dropNow();
    window.addEventListener('blur', handleBlur);

    return () => window.removeEventListener('blur', handleBlur);
  }, []);

  return {
    begin: (
      event: PointerEvent,
      kind: Tool,
      /** what it begins on; `px` is one of the screen, on the canvas */
      on: (at: Point, px: number) => Pick<Stroke, 'corner' | 'in' | 'part'>,
    ) => {
      const at = pointOf(event);
      const [ from, beside ] = [ toCanvas(at), toCanvas({ x: at.x + 1, y: at.y }) ];
      if (from && beside)
        setStroke({
          at,
          from,
          ...on(from, beside.x - from.x),
          kind,
          px: beside.x - from.x,
        });
      lastRef.current = at;
    },
    drop,
    /** it is over, and this is all of it */
    letGo: (event: PointerEvent) => {
      const done = stroke && strokeTo(stroke, pointOf(event));
      drop();

      return done;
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
    stroke,
  };
};
const pointOf = (event: PointerEvent): Point => ({
  x: event.clientX,
  y: event.clientY,
});

export interface Stroke {
  /** the press, in the window */
  at:      Point;
  /** the corner of the section he began in, then: it may go elsewhere under his pen */
  corner?: Point | undefined;
  /** and on the canvas */
  from:    Point;
  /** the section he began in */
  in?:     string | undefined;
  kind:    Tool;
  /** the part an arrow begins on: it may go elsewhere under his pen */
  part?:   string | undefined;
  /** a px of the screen, on the canvas */
  px:      number;
  /** where his mouse is by now; none while it only shook */
  to?:     Point | undefined;
}
