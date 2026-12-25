import {
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { PointerEvent } from 'react';

import { heldEnd } from '@/canvas/arrow-ends.ts';
import type { End, EndInHand, HeldEnd } from '@/canvas/arrow-ends.ts';
import type { Point } from '@/canvas/place.ts';
import { SLOP } from '@/canvas/use-hand.ts';
import type { Drawn } from '@/canvas/view.ts';

/** his hand on one end of an arrow, from the press to where he lets go. Like a part in his hand it is kept by where the mouse is, so a view that moves under it leaves it there */
export const useEnds = ({ drawing, drawn, onPut, toCanvas }: Given) => {
  const gripRef = useRef<Grip>(undefined);
  const [ hand, setHand ] = useState<EndInHand & { drawing: number }>();
  const held = useMemo(
    () => (hand?.drawing === drawing ? heldEnd(drawn, hand) : undefined),
    [ drawing, drawn, hand ],
  );
  const handOf = ({ at, end, id, isSticky }: Grip) => {
    const [ spot, beside ] = [ toCanvas(at), toCanvas({ x: at.x + 1, y: at.y }) ];

    return (
      spot &&
      beside && { at: spot, drawing, end, id, isSticky, px: beside.x - spot.x }
    );
  };
  const putBack = () => {
    gripRef.current = undefined;
    setHand(undefined);
  };
  const letGo = (at?: Point) => {
    const grip = gripRef.current;
    putBack();
    if (!grip?.isHeld) return;
    // the last move may not be drawn yet
    const last = handOf({ ...grip, at: at ?? grip.at });
    const put = last && heldEnd(drawn, last);
    if (put) onPut(put);
  };
  // the arrow was deleted under his hand, or the drawing replaced
  const isLost = hand !== undefined && held === undefined;
  const dropLost = useEffectEvent(putBack);
  useLayoutEffect(() => {
    if (isLost) dropLost();
  }, [ isLost ]);
  const letGoNow = useEffectEvent(letGo);
  const stickNow = useEffectEvent((isSticky: boolean) => {
    const grip = gripRef.current;
    if (!grip || grip.isSticky === isSticky) return;
    grip.isSticky = isSticky;
    if (grip.isHeld) setHand(handOf(grip));
  });
  useEffect(() => {
    // no release is heard from another window
    const handleBlur = () => letGoNow();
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
    grip: (id: string, end: End, event: PointerEvent) => {
      const at = pointOf(event);
      gripRef.current = {
        at,
        end,
        from:     at,
        id,
        isHeld:   false,
        isSticky: event.shiftKey,
      };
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
        grip.isSticky = event.shiftKey;
        if (!grip.isHeld) {
          const { at, from } = grip;
          if (Math.hypot(at.x - from.x, at.y - from.y) < SLOP) return;
          grip.isHeld = true;
          // from here on it is heard outside of the window too
          event.currentTarget.setPointerCapture(event.pointerId);
        }
      } else if (!grip.isHeld) return;
      setHand(handOf(grip));
    },
    putBack,
  };
};

const pointOf = (event: PointerEvent): Point => ({
  x: event.clientX,
  y: event.clientY,
});

interface Grip {
  /** where the mouse is, and was at the press, in the window */
  at:       Point;
  end:      End;
  from:     Point;
  id:       string;
  /** it moved far enough to be a drag */
  isHeld:   boolean;
  isSticky: boolean;
}

interface Given {
  drawing:  number;
  drawn:    Drawn;
  onPut:    (held: HeldEnd) => void;
  /** a place in the window, on the canvas */
  toCanvas: (at: Point) => Point | undefined;
}
