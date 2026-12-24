import { useEffect, useEffectEvent, useMemo, useRef, useState } from 'react';
import type { PointerEvent } from 'react';

import type { Hand, Held } from '@/canvas/hand.ts';
import { drawnHeld, heldIn } from '@/canvas/hand.ts';
import type { Parts, Point } from '@/canvas/place.ts';
import type { Drawn } from '@/canvas/view.ts';

/**
 * His hand on a part, from the press to the place he lets go at. It is kept by where the mouse is, so a view that moves under
 * it, by a pinch or by an agent's edit, leaves the part under the mouse.
 */
export const useHand = (given: Given) => {
  const { drawing, drawn, file, open } = given;
  const [ hand, setHand ] = useState<Hand>();
  const gripRef = useRef<Grip>(undefined);
  const heldNow = (one: Hand) => heldIn(drawn, file, open, one);
  const held = useMemo(
    () => hand && heldIn(drawn, file, open, hand),
    [ drawn, file, hand, open ],
  );
  const moved = useMemo(() => held && drawnHeld(drawn, held), [ drawn, held ]);
  // the drawing was replaced, or the part deleted under his hand: nothing is left to put anywhere
  if (hand && (!held || hand.drawing !== drawing)) setHand(undefined);

  const handAt = ({ id, off }: Grip, at: Point): Hand | undefined => {
    const mouse = given.toCanvas(at);

    return (
      mouse && {
        corner: { x: mouse.x - off.x, y: mouse.y - off.y },
        drawing,
        id,
      }
    );
  };
  /** the part is back where it was, and nothing is sent */
  const putBack = () => {
    gripRef.current = undefined;
    setHand(undefined);
  };
  const letGo = (at?: Point) => {
    const grip = gripRef.current;
    gripRef.current = undefined;
    setHand(undefined);
    // it was put back already
    if (!grip?.isHeld || !hand) return;
    // the last move may not be drawn yet
    const last = handAt(grip, at ?? grip.at) ?? hand;
    const put = heldNow(last);
    if (put) given.onPut(put);
  };
  const letGoNow = useEffectEvent(letGo);
  useEffect(() => {
    // no release is heard from another window
    const handleBlur = () => letGoNow();
    window.addEventListener('blur', handleBlur);

    return () => window.removeEventListener('blur', handleBlur);
  }, []);

  return {
    /** a press on a part that a drag moves */
    grip: (id: string, event: PointerEvent) => {
      const at = pointOf(event);
      const mouse = given.toCanvas(at);
      const rect = drawn.rects.get(id);
      gripRef.current =
        mouse && rect
          ? {
              at,
              from:   at,
              id,
              isHeld: false,
              off:    { x: mouse.x - rect.x, y: mouse.y - rect.y },
            }
          : undefined;
    },
    held,
    letGo,
    /** the mouse went on, or the view did under it */
    move: (event?: PointerEvent) => {
      const grip = gripRef.current;
      if (!grip) return;
      if (event) {
        // released where nobody heard it, or a second button came down
        if (event.buttons === 0) return letGo();
        if (event.buttons !== 1) return putBack();
        grip.at = pointOf(event);
        if (!grip.isHeld) {
          const { at, from } = grip;
          if (Math.hypot(at.x - from.x, at.y - from.y) < SLOP) return;
          grip.isHeld = true;
          // from here on it is heard outside of the window too
          event.currentTarget.setPointerCapture(event.pointerId);
        }
      } else if (!hand) return;
      setHand(handAt(grip, grip.at));
    },
    moved,
    putBack,
  };
};

/** a mouse that moved less than this, in screen px, only shook */
export const SLOP = 4;
const pointOf = (event: PointerEvent): Point => ({
  x: event.clientX,
  y: event.clientY,
});

interface Grip {
  /** where the mouse is, and was at the press, in the window */
  at:     Point;
  from:   Point;
  id:     string;
  /** it moved far enough to be a drag */
  isHeld: boolean;
  /** how far from the part's corner he holds it, on the canvas */
  off:    Point;
}

interface Given {
  drawing:  number;
  drawn:    Drawn;
  file:     Parts;
  onPut:    (held: Held) => void;
  open:     ReadonlySet<string>;
  /** a place in the window, on the canvas */
  toCanvas: (at: Point) => Point | undefined;
}
