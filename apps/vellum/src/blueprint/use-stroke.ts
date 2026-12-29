import { useEffect, useEffectEvent, useRef, useState } from 'react';
import type { PointerEvent } from 'react';

import type { EndPlace } from '../../wire/index.ts';
import type { Point } from '@/blueprint/place.ts';
import { SLOP } from '@/blueprint/use-hand.ts';
import type { Tool } from '@/keys';

/** his mouse with a tool, from the press to where he lets go. It is kept by where he pressed on the canvas, so a view that moves under it changes nothing */
export const useStroke = <Kind extends string = Tool>(
  /** a place in the window, on the canvas */
  toCanvas: (at: Point) => Point | undefined,
) => {
  const [ stroke, setStroke ] = useState<Stroke<Kind>>();
  const lastRef = useRef<Point>(undefined);
  const drop = () => {
    lastRef.current = undefined;
    setStroke(undefined);
  };
  const pxAt = ({ x, y }: Point) => {
    const [ here, beside ] = [ toCanvas({ x, y }), toCanvas({ x: x + 1, y }) ];

    return here && beside && beside.x - here.x;
  };
  const strokeTo = (
    one: Stroke<Kind>,
    at: Point,
    isSticky = one.isSticky,
  ): Stroke<Kind> => {
    const isFar = Math.hypot(at.x - one.at.x, at.y - one.at.y) >= SLOP;

    // the view may be nearer by now than at the press
    return isFar || one.to
      ? { ...one, isSticky, px: pxAt(at) ?? one.px, to: toCanvas(at) ?? one.to }
      : one;
  };
  const stickNow = useEffectEvent((isSticky: boolean) => {
    if (stroke?.to && stroke.isSticky !== isSticky)
      setStroke({ ...stroke, isSticky });
  });
  // no release is heard from another window
  const dropNow = useEffectEvent(drop);
  useEffect(() => {
    const handleBlur = () => dropNow();
    // ⇧ counts while the mouse stands still too
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Shift') stickNow(event.type === 'keydown');
    };
    window.addEventListener('blur', handleBlur);
    window.addEventListener('keydown', handleKey, true);
    window.addEventListener('keyup', handleKey, true);

    return () => {
      window.removeEventListener('blur', handleBlur);
      window.removeEventListener('keydown', handleKey, true);
      window.removeEventListener('keyup', handleKey, true);
    };
  }, []);

  return {
    begin: (
      event: PointerEvent,
      kind: Kind,
      /** what it begins on; `px` is one of the window, on the canvas */
      on: (
        at: Point,
        px: number,
      ) => Pick<Stroke, 'begun' | 'corner' | 'in' | 'part'>,
    ) => {
      const at = pointOf(event);
      const [ from, px ] = [ toCanvas(at), pxAt(at) ];
      if (from && px)
        setStroke({
          at,
          from,
          ...on(from, px),
          isSticky: event.shiftKey,
          kind,
          px,
        });
      lastRef.current = at;
    },
    drop,
    /** it is over, and this is all of it */
    letGo: (event: PointerEvent) => {
      const done = stroke && strokeTo(stroke, pointOf(event), event.shiftKey);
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
      const next =
        lastRef.current && strokeTo(stroke, lastRef.current, event?.shiftKey);
      if (!next || next === stroke) return;
      // from here on it is heard outside of the window too
      if (event && !stroke.to)
        event.currentTarget.setPointerCapture(event.pointerId);
      setStroke(next);
    },
    stroke,
  };
};
/** where he began, on the canvas: it goes with the section he began it in */
export const beganAt = (
  { rects }: { rects: ReadonlyMap<string, Point> },
  { corner, from, in: into }: Pick<Stroke, 'corner' | 'from' | 'in'>,
): Point => {
  const now = into === undefined ? undefined : rects.get(into);

  return now && corner
    ? { x: from.x + now.x - corner.x, y: from.y + now.y - corner.y }
    : from;
};

const pointOf = (event: PointerEvent): Point => ({
  x: event.clientX,
  y: event.clientY,
});

export interface Stroke<Kind extends string = Tool> {
  /** the press, in the window */
  at:       Point;
  /** the place the press took on that part: near its outline, or with ⇧ */
  begun?:   EndPlace | undefined;
  /** the corner of the section he began in, then: it may go elsewhere under his pen */
  corner?:  Point | undefined;
  /** and on the canvas */
  from:     Point;
  /** the section he began in */
  in?:      string | undefined;
  /** ⇧ is down */
  isSticky: boolean;
  kind:     Kind;
  /** the part an arrow begins on: it may go elsewhere under his pen */
  part?:    string | undefined;
  /** a px of the window, on the canvas */
  px:       number;
  /** where his mouse is by now; none while it only shook */
  to?:      Point | undefined;
}
