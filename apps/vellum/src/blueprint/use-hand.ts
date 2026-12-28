import {
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useMemo,
  useRef,
} from 'react';
import type { PointerEvent } from 'react';

import type { Shapes } from '../../layout/index.ts';
import type { Side } from '../../wire/index.ts';
import { isPlaced } from '../../wire/index.ts';
import type { Hand, Held } from '@/blueprint/hand.ts';
import { drawnHeld, GRID, heldIn } from '@/blueprint/hand.ts';
import { farBy } from '@/blueprint/pace.ts';
import type { Parts, Point } from '@/blueprint/place.ts';
import type { Drawn } from '@/blueprint/view.ts';
import type { Rect } from '@/geometry';
import type { Way } from '@/keys';

/**
 * His hand on a part, from the press to the place he lets go at. It is kept by where the mouse is, so a view that moves under
 * it, by a pinch or by an agent's edit, leaves the part under the mouse.
 */
export const useHand = (given: Given) => {
  const { drawing, drawn, file, hand, open, setHand, shapes } = given;
  const gripRef = useRef<Grip>(undefined);
  /** the arrow keys that are down, the last one last */
  const waysRef = useRef<readonly Way[]>([]);
  /** since when the last one is down, and when it was told last */
  const pressRef = useRef({ last: 0, since: 0 });
  const heldNow = (one: Hand) => heldIn(drawn, file, open, one, shapes);
  const held = useMemo(
    () =>
      hand && hand.drawing === drawing
        ? heldIn(drawn, file, open, hand, shapes)
        : undefined,
    [ drawing, drawn, file, hand, open, shapes ],
  );
  const moved = useMemo(() => held && drawnHeld(drawn, held), [ drawn, held ]);

  const handAt = (
    { id, isCopy, isEven, off, others, side }: Grip,
    at: Point,
  ): Hand | undefined => {
    const mouse = given.toCanvas(at);

    return (
      mouse && {
        corner: { x: mouse.x - off.x, y: mouse.y - off.y },
        drawing,
        id,
        isCopy: isCopy && !side,
        isEven,
        mouse,
        others,
        side,
      }
    );
  };
  /** one more press of an arrow key, or a repeat of the one that is held: how many steps of the grid it goes */
  const stepsBy = (way: Way) => {
    const now = performance.now();
    const isHeld = waysRef.current.at(-1) === way;
    const { last, since } = pressRef.current;
    pressRef.current = { last: now, since: isHeld ? since : now };
    waysRef.current = [ ...waysRef.current.filter((one) => one !== way), way ];
    // the wait before the first repeat is the mac's
    if (!isHeld || last === since) return 1;
    const [ from, to ] = [ 0, 100 ].map(
      (x) => given.toCanvas({ x, y: 0 })?.x ?? x,
    ) as [number, number];

    return Math.max(
      1,
      Math.round((farBy(now - since, now - last) * (to - from)) / 100 / GRID),
    );
  };
  /** the part is back where it was, and nothing is sent */
  const putBack = () => {
    gripRef.current = undefined;
    waysRef.current = [];
    setHand(undefined);
  };
  const letGo = (at?: Point, isCopy?: boolean) => {
    const grip = gripRef.current;
    if (grip && isCopy !== undefined) grip.isCopy = isCopy;
    const way = waysRef.current.at(-1);
    putBack();
    if (way) {
      const put = hand && heldNow(hand);
      if (!put) return;
      if (put.resize) return given.onPut(put);
      const was = drawn.rects.get(hand.id);
      // two ways that took each other back are no step
      const isStep = was?.x !== hand.corner.x || was.y !== hand.corner.y;
      given.onPut(put.isPut || !isStep ? put : (nextPlace(hand, way) ?? put));
    } else if (grip?.isHeld) {
      // the last move may not be drawn yet, nor any of a quick hand
      const last = handAt(grip, at ?? grip.at) ?? hand;
      const put = last && heldNow(last);
      if (put) given.onPut(put);
    }
  };
  /** beside an open level one step of the grid may lead to no place that lasts: then the first one that way does */
  const nextPlace = (from: Hand, way: Way) => {
    const was = drawn.rects.get(from.id);
    if (!was) return undefined;
    const [ x, y ] = STEPS[ way ];

    for (let far = 2; far <= FARTHEST; far *= 2) {
      const put = heldNow({
        ...from,
        corner: { x: from.corner.x + x * far, y: from.corner.y + y * far },
      });
      if (
        put?.isPut &&
        (put.landing.x - was.x) * x + (put.landing.y - was.y) * y > 0
      )
        return put;
    }

    return undefined;
  };
  // the drawing was replaced, or the part deleted under his hand: nothing is left to put anywhere, and the same press takes up nothing else
  const isLost = hand !== undefined && held === undefined;
  const dropLost = useEffectEvent(putBack);
  useLayoutEffect(() => {
    if (isLost) dropLost();
  }, [ isLost ]);
  const letGoNow = useEffectEvent(letGo);
  const copyNow = useEffectEvent((isCopy: boolean) => {
    const grip = gripRef.current;
    if (!grip?.isHeld || grip.isCopy === isCopy) return;
    grip.isCopy = isCopy;
    setHand(handAt(grip, grip.at));
  });
  useEffect(() => {
    // no release is heard from another window
    const handleBlur = () => letGoNow();
    const handleUp = ({ key }: KeyboardEvent) => {
      const ways = waysRef.current;
      if (ways.length === 0) return;
      const left = key === 'Alt' ? [] : ways.filter((way) => way !== key);
      // a key that is held down is one edit, however far it went
      if (left.length === 0) letGoNow();
      else waysRef.current = left;
    };
    // ⌥ counts while the mouse stands still too
    const handleAlt = (event: KeyboardEvent) => {
      if (event.key === 'Alt') copyNow(event.type === 'keydown');
    };
    window.addEventListener('blur', handleBlur);
    window.addEventListener('keydown', handleAlt, true);
    window.addEventListener('keyup', handleAlt, true);
    window.addEventListener('keyup', handleUp, true);

    return () => {
      window.removeEventListener('blur', handleBlur);
      window.removeEventListener('keydown', handleAlt, true);
      window.removeEventListener('keyup', handleAlt, true);
      window.removeEventListener('keyup', handleUp, true);
    };
  }, []);

  return {
    /** a press on a part that a drag moves */
    grip: (
      id: string,
      event: PointerEvent,
      { others, side }: Pick<Hand, 'others' | 'side'> = {},
    ) => {
      // one that his keys hold stays where it is
      if (waysRef.current.length > 0) letGo();
      const at = pointOf(event);
      const mouse = given.toCanvas(at);
      const rect = drawn.rects.get(id);
      const held = rect && cornerOf(rect, side);
      gripRef.current =
        mouse && held
          ? {
              at,
              from:   at,
              id,
              isCopy: event.altKey,
              isEven: event.shiftKey,
              isHeld: false,
              off:    { x: mouse.x - held.x, y: mouse.y - held.y },
              others,
              side,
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
        grip.isCopy = event.altKey;
        grip.isEven = event.shiftKey;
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
    /** by keys, a step of the grid, and faster while the key is held; it is let go of with the key */
    nudge: (id: string, way: Way, others?: readonly string[]) => {
      const rect = drawn.rects.get(id);
      // the same keys with ⇧ let go first
      if (gripRef.current?.isHeld || !rect || hand?.side) return;
      const { corner } = hand ?? { corner: rect };
      const [ x, y ] = STEPS[ way ];
      const far = stepsBy(way);
      setHand({
        corner: { x: corner.x + x * far, y: corner.y + y * far },
        drawing,
        id,
        others,
      });
    },
    putBack,
    /** by keys, from its lower right corner; `step`: a step of the grid, as it is drawn */
    stretch: (id: string, way: Way) => {
      const rect = drawn.rects.get(id);
      if (gripRef.current?.isHeld || !rect || (hand && !hand.side)) return;
      const [ x, y ] = STEPS[ way ];
      const [ along, down ] = [
        hand?.side?.includes('e'),
        hand?.side?.includes('s'),
      ];
      const part = file.get(id);
      const now = held?.resize?.size ?? (isPlaced(part) ? part.size : []);
      // from where he is, for not each step shows; where it stopped the way back begins at once
      const corner =
        hand && held?.resize && !held.resize.stop
          ? hand.corner
          : cornerOf(held?.rect ?? rect, 'se');
      const handBy = (far: number): Hand => ({
        corner: { x: corner.x + x * far, y: corner.y + y * far },
        drawing,
        id,
        side:   y === 0 ? (down ? 'se' : 'e') : along ? 'se' : 's',
      });
      const isStep = (one: Hand) => {
        const put = heldNow(one)?.resize;

        return put?.stop !== undefined || put?.size.join() !== now.join();
      };
      let far = stepsBy(way);

      // a part that is drawn larger, or keeps the shape of a tall page, takes no step as small as the grid's
      while (far < MOST_STEPS && !isStep(handBy(far))) far *= 2;
      setHand(handBy(far));
    },
  };
};

/** the point of a rect that he holds: its own corner, or the side he makes it larger by */
const cornerOf = ({ h, w, x, y }: Rect, side: Side = 'nw'): Point => ({
  x: side.includes('e') ? x + w : x,
  y: side.includes('s') ? y + h : y,
});

const STEPS: Record<Way, readonly [number, number]> = {
  ArrowDown:  [ 0, GRID ],
  ArrowLeft:  [ -GRID, 0 ],
  ArrowRight: [ GRID, 0 ],
  ArrowUp:    [ 0, -GRID ],
};
/** in steps of the grid */
const FARTHEST = 1024;
const MOST_STEPS = 64;
/** a mouse that moved less than this, in window px, only shook */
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
  /** ⌥ is down */
  isCopy: boolean;
  /** ⇧ is down: a size keeps its shape */
  isEven: boolean;
  /** it moved far enough to be a drag */
  isHeld: boolean;
  /** how far from the part's corner he holds it, on the canvas */
  off:    Point;
  /** what goes along */
  others: readonly string[] | undefined;
  /** he makes it larger or smaller by this one */
  side:   Side | undefined;
}

interface Given {
  drawing:  number;
  drawn:    Drawn;
  file:     Parts;
  /** what he holds; the drawing is worked out otherwise meanwhile, so it lies there */
  hand:     Hand | undefined;
  onPut:    (held: Held) => void;
  open:     ReadonlySet<string>;
  setHand:  (hand: Hand | undefined) => void;
  /** how large the pages of its screens of designs are */
  shapes:   Shapes;
  /** a place in the window, on the canvas */
  toCanvas: (at: Point) => Point | undefined;
}
