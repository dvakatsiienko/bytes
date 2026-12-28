import {
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { PointerEvent } from 'react';

import { isArrow } from '../../wire/index.ts';
import { heldEnd } from '@/blueprint/arrow-ends.ts';
import type { End, EndInHand, HeldEnd } from '@/blueprint/arrow-ends.ts';
import { endAfter, heldByKeys, saysEnd } from '@/blueprint/end-keys.ts';
import type { EndByKeys } from '@/blueprint/end-keys.ts';
import type { Point } from '@/blueprint/place.ts';
import { SLOP } from '@/blueprint/use-hand.ts';
import type { Drawn } from '@/blueprint/view.ts';
import type { EndMove, Way } from '@/keys';

/**
 * His hand on one end of an arrow, from the press to where he lets go. Like a part in his hand it is kept by where the mouse is, so a
 * view that moves under it leaves it there. By keys he is on an end first, and what they made of it waits until he keeps it.
 */
export const useEnds = ({
  drawing,
  drawn,
  onHeld,
  onPut,
  picked,
  toCanvas,
}: Given) => {
  const gripRef = useRef<Grip>(undefined);
  const [ hand, setHand ] = useState<EndInHand & { drawing: number }>();
  const [ keys, setKeys ] = useState<OnEnd>();
  const on = keys?.drawing === drawing && keys.id === picked ? keys : undefined;
  const byKeys = on?.hand;
  const held = useMemo(
    () =>
      hand
        ? hand.drawing === drawing
          ? heldEnd(drawn, hand)
          : undefined
        : byKeys && heldByKeys(drawn, byKeys),
    [ byKeys, drawing, drawn, hand ],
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
    setKeys((was) => was?.hand && { ...was, hand: undefined });
  };
  /** the end his keys are on, as it is now, and where the line touches the part there */
  const endNow = () => {
    const arrow = on && drawn.parts.get(on.id);
    const route = on && (held?.moved.routes ?? drawn.routes).get(on.id);
    const at = route?.corners.at(on?.end === 'from' ? 0 : -1);
    if (!on || !arrow || !isArrow(arrow) || !at) return undefined;
    const { end, id } = on;
    const now: EndByKeys = byKeys ?? {
      end,
      id,
      isSticky: false,
      place:    arrow[ `${ end }At` ],
      taken:    arrow[ end ],
    };

    return { at, now };
  };
  /** whatever leads him off an end keeps what he made of it, as with the words he types */
  const goTo = (end: End | undefined) => {
    if (byKeys && held) onPut(held);
    setKeys(
      end && picked !== undefined ? { drawing, end, id: picked } : undefined,
    );
  };
  /** whether it was a drag: then the release is no press on what lies there */
  const letGo = (at?: Point) => {
    const grip = gripRef.current;
    putBack();
    if (!grip?.isHeld) return false;
    // the last move may not be drawn yet
    const last = handOf({ ...grip, at: at ?? grip.at });
    const put = last && heldEnd(drawn, last);
    if (put) onPut(put);

    return true;
  };
  // the browser led him to another place of the drawing: what waits is kept all the same
  const left =
    keys?.drawing === drawing && keys.id !== picked ? keys.hand : undefined;
  const keepLeft = useEffectEvent((was: EndByKeys) => {
    const put = heldByKeys(drawn, was);
    setKeys(undefined);
    if (put) onPut(put, true);
  });
  useLayoutEffect(() => {
    if (left) keepLeft(left);
  }, [ left ]);
  // the arrow was deleted under his hand, or the drawing replaced
  const isLost = (hand ?? byKeys) !== undefined && held === undefined;
  const dropLost = useEffectEvent(putBack);
  useLayoutEffect(() => {
    if (isLost) dropLost();
  }, [ isLost ]);
  const letGoNow = useEffectEvent(() => {
    letGo();
    goTo(undefined);
  });
  // the drawing goes for another place of the page: he is not led back to the arrow
  const leaveNow = useEffectEvent(() => {
    if (byKeys && held) onPut(held, true);
  });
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
    window.addEventListener('pagehide', handleBlur);
    window.addEventListener('keydown', handleKey, true);
    window.addEventListener('keyup', handleKey, true);

    return () => {
      window.removeEventListener('blur', handleBlur);
      window.removeEventListener('pagehide', handleBlur);
      window.removeEventListener('keydown', handleKey, true);
      window.removeEventListener('keyup', handleKey, true);
      leaveNow();
    };
  }, []);

  const spoken = endNow();

  return {
    /** the layout picks that place again */
    free: () => {
      const { now } = endNow() ?? {};
      const free = now && heldByKeys(drawn, { ...now, place: undefined });
      if (free) onPut(free);
      setKeys(on && { ...on, hand: undefined });
    },
    goTo,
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
        if (event.buttons !== 1) {
          if (event.buttons === 0) letGo();
          else putBack();

          return;
        }
        grip.at = pointOf(event);
        grip.isSticky = event.shiftKey;
        if (!grip.isHeld) {
          const { at, from } = grip;
          if (Math.hypot(at.x - from.x, at.y - from.y) < SLOP) return;
          grip.isHeld = true;
          onHeld();
          // from here on it is heard outside of the window too
          event.currentTarget.setPointerCapture(event.pointerId);
        }
      } else if (!grip.isHeld) return;
      setHand(handOf(grip));
    },
    /** by keys */
    moveBy: (does: EndMove, way: Way) => {
      const is = endNow();
      const next = is && endAfter(drawn, is.now, is.at, does, way);
      if (on && next) setKeys({ ...on, hand: next });
    },
    on:   on?.end,
    putBack,
    says: spoken && saysEnd(drawn, spoken.now, spoken.at, byKeys !== undefined),
  };
};

const pointOf = (event: PointerEvent): Point => ({
  x: event.clientX,
  y: event.clientY,
});

/** the end his keys are on, and what they made of it so far */
interface OnEnd {
  drawing: number;
  end:     End;
  hand?:   EndByKeys | undefined;
  id:      string;
}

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
  /** a drag of one begins */
  onHeld:   () => void;
  /** `isLeft`: he is somewhere else by now */
  onPut:    (held: HeldEnd, isLeft?: boolean) => void;
  /** the arrow whose two grips are there to be taken */
  picked:   string | undefined;
  /** a place in the window, on the canvas */
  toCanvas: (at: Point) => Point | undefined;
}
