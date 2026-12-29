import { isOn } from '../../layout/index.ts';
import type { Rect } from '../../layout/index.ts';

/** air around a framed screen, in window px */
const FRAME_PAD = 48;
/** how far past the viewport a screen still counts as near and stays a live frame, in window px */
export const NEAR_MARGIN = 480;

/** the box every screen fits in, in canvas units; screens are placed relative to its corner */
export const boundsOf = (screens: readonly Rect[]): Rect => {
  if (screens.length === 0) return { h: 1, w: 1, x: 0, y: 0 };
  const left = Math.min(...screens.map((screen) => screen.x));
  const top = Math.min(...screens.map((screen) => screen.y));
  const right = Math.max(...screens.map((screen) => screen.x + screen.w));
  const bottom = Math.max(...screens.map((screen) => screen.y + screen.h));

  return { h: bottom - top, w: right - left, x: left, y: top };
};

/** the transform (translate, then scale, origin top left) that centres `rect` in the viewport with `pad` around it */
export const frameRect = (
  rect: Rect,
  viewport: Size,
  pad = FRAME_PAD,
): View => {
  const fit = fitOf(rect, viewport, { x: pad, y: pad });
  const scale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, fit));

  return {
    scale,
    x: viewport.w / 2 - (rect.x + rect.w / 2) * scale,
    y: viewport.h / 2 - (rect.y + rect.h / 2) * scale,
  };
};

/** more than a window's width lies between the middles of the two: a glide there would race past all of it */
export const isFarTrip = (from: View, to: View, { h, w }: Size) => {
  const middle = ({ scale, x, y }: View) => ({
    x: (w / 2 - x) / scale,
    y: (h / 2 - y) / scale,
  });
  const [ a, b ] = [ middle(from), middle(to) ];

  return Math.hypot(b.x - a.x, b.y - a.y) * Math.max(from.scale, to.scale) > w;
};

export const MIN_SCALE = 0.02;
export const MAX_SCALE = 8;
/** px of wheel per doubling: a 100 px mouse notch with ⌘ is ×1.19 */
const WHEEL_PX_PER_DOUBLING = 400;
/** a trackpad pinch sends small deltas, so it doubles in a quarter of the distance */
const PINCH_PX_PER_DOUBLING = 100;
/** one event is capped at one notch, so a spike never jumps */
const MAX_DELTA_PX = 100;

/**
 * One wheel event against the view (`translate(x, y) scale(s)`, origin top
 * left). A pinch arrives as a wheel with ctrlKey; it and ⌘-scroll multiply the
 * scale by 2^(−px ÷ K) around the pointer, so the point under it stays put and
 * an equal scroll back returns the exact scale. A plain scroll pans.
 */
export const wheelView = (view: View, wheel: Wheel): View => {
  const toPx = (delta: number) => (wheel.deltaMode === 1 ? delta * 16 : delta);
  if (!(wheel.ctrlKey || wheel.metaKey))
    return {
      scale: view.scale,
      x:     view.x - toPx(wheel.deltaX),
      y:     view.y - toPx(wheel.deltaY),
    };
  const px = Math.min(
    MAX_DELTA_PX,
    Math.max(-MAX_DELTA_PX, toPx(wheel.deltaY)),
  );
  const perDoubling = wheel.ctrlKey
    ? PINCH_PX_PER_DOUBLING
    : WHEEL_PX_PER_DOUBLING;
  const scale = Math.min(
    MAX_SCALE,
    Math.max(MIN_SCALE, view.scale * 2 ** (-px / perDoubling)),
  );
  const ratio = scale / view.scale;

  return {
    scale,
    x: wheel.pointX - (wheel.pointX - view.x) * ratio,
    y: wheel.pointY - (wheel.pointY - view.y) * ratio,
  };
};

/**
 * A screen reached by Tab must be in the window whole. Already whole → null, the
 * view stays. It fits at this zoom → the smallest pan that brings it in. It
 * cannot fit → it is framed.
 */
export const revealRect = (
  rect: Rect,
  view: View,
  viewport: Size,
  pad = FRAME_PAD,
): View | null => {
  const fits =
    rect.w * view.scale <= viewport.w - 2 * pad &&
    rect.h * view.scale <= viewport.h - 2 * pad;

  return fits
    ? panTo(rect, view, viewport, { x: pad, y: pad })
    : frameRect(rect, viewport, pad);
};

/**
 * The view that shows one element with the screen around it, never closer than
 * life size. null when it is in sight and can be read: his own zoom stays. One
 * out of sight at a zoom he can read is brought to him at that zoom. `covers` are
 * what lies over the surface, in window px: nothing under it is in sight.
 */
export const frameElement = (
  element: Rect,
  screen: Rect,
  view: View | undefined,
  viewport: Size,
  covers: readonly Rect[] = [],
): View | null => {
  const pad = Math.min(EDGE, viewport.w / 5, viewport.h / 5);
  const fit = Math.min(1, frameRect(element, viewport, pad).scale);
  const isReadable =
    view !== undefined && view.scale >= Math.min(READABLE, fit);
  if (isReadable) {
    const seen = seenIn(element, view);
    const isInside =
      seen.x >= SIGHT_PAD &&
      seen.y >= SIGHT_PAD &&
      seen.x + seen.w <= viewport.w - SIGHT_PAD &&
      seen.y + seen.h <= viewport.h - SIGHT_PAD;
    if (isInside && !covers.some((cover) => isOn(seen, cover, 0))) return null;
  }
  const scale = isReadable && view.scale <= fit ? view.scale : fit;

  return besideCovers(
    element,
    middleOf(element, viewport, scale, screen, { x: pad, y: pad }, false),
    viewport,
    covers,
  );
};

const seenIn = ({ h, w, x, y }: Rect, view: View): Rect => ({
  h: h * view.scale,
  w: w * view.scale,
  x: view.x + x * view.scale,
  y: view.y + y * view.scale,
});

/** the least step off what lies over the place it comes to; with no free room, the one that hides least of it */
const besideCovers = (
  element: Rect,
  view: View,
  viewport: Size,
  covers: readonly Rect[],
): View => {
  const seen = seenIn(element, view);
  const steps = covers
    .filter((cover) => isOn(seen, cover, 0))
    .flatMap(({ h, w, x, y }) => [
      { x: 0, y: y + h + SIGHT_PAD - seen.y },
      { x: 0, y: y - SIGHT_PAD - seen.h - seen.y },
      { x: x + w + SIGHT_PAD - seen.x, y: 0 },
      { x: x - SIGHT_PAD - seen.w - seen.x, y: 0 },
    ]);
  const window = { ...viewport, x: 0, y: 0 };
  const [ best = { x: 0, y: 0 } ] = [{ x: 0, y: 0 }, ...steps ]
    .map((step) => {
      const at = { ...seen, x: seen.x + step.x, y: seen.y + step.y };
      const covered = covers.reduce((sum, one) => sum + sharedOf(at, one), 0);

      return {
        ...step,
        far:    Math.abs(step.x) + Math.abs(step.y),
        hidden: Math.round(at.w * at.h - sharedOf(at, window) + covered),
      };
    })
    .toSorted((a, b) => a.hidden - b.hidden || a.far - b.far);

  return { ...view, x: view.x + best.x, y: view.y + best.y };
};

/** the area two rects have in common */
const sharedOf = (a: Rect, b: Rect) =>
  Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) *
  Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));

/** the desk a framed element's screen may leave at an edge, in window px: more than the minimap is high */
const EDGE = 160;
/** from this zoom on a screen's words can be read */
const READABLE = 0.5;
/** nearer to the edge than this is not in sight, in window px */
const SIGHT_PAD = 16;

/** a rect in the middle, as large as the window has room for */
export const fillView = (rect: Rect, viewport: Size): View =>
  middleOf(
    rect,
    viewport,
    Math.min(MAX_SCALE, Math.max(MIN_SCALE, fitOf(rect, viewport))),
  );

/** a whole drawing in the middle, never larger than life */
export const frameDrawing = (all: Rect, viewport: Size): View =>
  middleOf(
    all,
    viewport,
    Math.max(MIN_SCALE, Math.min(1, fitOf(all, viewport))),
  );

/**
 * The view that shows a part of a drawing at a zoom of `least` or more. null
 * when it is in sight and large enough. His own zoom stays while the part can be
 * read and seen whole at it.
 */
export const showPart = (
  part: Rect,
  all: Rect,
  view: View | undefined,
  viewport: Size,
  least: number,
  /** of one larger than the window he sees a piece already, and that is enough */
  isPieceEnough = false,
): View | null => {
  const fit = fitOf(part, viewport);
  if (!view || view.scale < least || view.scale > Math.max(least, fit))
    return middleOf(
      part,
      viewport,
      Math.max(least, Math.min(1, fit)),
      // a comment may stand on the empty desk beside the drawing
      boundsOf([ all, part ]),
    );

  return panTo(part, view, viewport, padOf(viewport), isPieceEnough);
};

/** the smallest pan that brings a rect in at this zoom; null when it is in already */
const panTo = (
  rect: Rect,
  view: View,
  viewport: Size,
  pad: Pad,
  isPieceEnough = false,
): View | null => {
  const shift = (start: number, size: number, room: number, edge: number) => {
    if (size > room - 2 * edge)
      return isPieceEnough && start < room - edge && start + size > edge
        ? 0
        : edge - start;
    if (start < edge) return edge - start;

    return Math.min(0, room - edge - (start + size));
  };
  const dx = shift(
    view.x + rect.x * view.scale,
    rect.w * view.scale,
    viewport.w,
    pad.x,
  );
  const dy = shift(
    view.y + rect.y * view.scale,
    rect.h * view.scale,
    viewport.h,
    pad.y,
  );

  return dx === 0 && dy === 0
    ? null
    : { scale: view.scale, x: view.x + dx, y: view.y + dy };
};

/**
 * In the middle, but with no empty desk beside it while the drawing has more to
 * show. What is larger than the window starts at its left top edge, so its first
 * words are the ones he sees; an element of a screen stays in the middle.
 */
const middleOf = (
  rect: Rect,
  viewport: Size,
  scale: number,
  all: Rect = rect,
  pad: Pad = padOf(viewport),
  isFromItsTop = true,
): View => {
  const place = (
    [ start, size ]: readonly [number, number],
    [ from, whole ]: readonly [number, number],
    room: number,
    edge: number,
  ) => {
    if (whole * scale <= room - 2 * edge)
      return room / 2 - (from + whole / 2) * scale;
    if (isFromItsTop && size * scale > room - 2 * edge)
      return edge - start * scale;

    return Math.min(
      edge - from * scale,
      Math.max(
        room - edge - (from + whole) * scale,
        room / 2 - (start + size / 2) * scale,
      ),
    );
  };

  return {
    scale,
    x: place([ rect.x, rect.w ], [ all.x, all.w ], viewport.w, pad.x),
    y: place([ rect.y, rect.h ], [ all.y, all.h ], viewport.h, pad.y),
  };
};
/** a window narrower than its own pad (a phone's) still gets a positive zoom, never a mirror */
export const fitOf = (rect: Rect, viewport: Size, pad: Pad = padOf(viewport)) =>
  Math.min(
    Math.max(1, viewport.w - 2 * pad.x) / rect.w,
    Math.max(1, viewport.h - 2 * pad.y) / rect.h,
  );
/** room for the page's own bars above and below; a phone gives its sides to the drawing */
const padOf = ({ w }: Size): Pad => ({ x: Math.min(48, w / 24), y: 76 });

/**
 * Where round marks of one size go so that none covers another: each keeps its
 * own point when that is free, else it takes the nearest free spot to the right,
 * then the rows below. The first of the list keeps its place.
 */
export const spreadPoints = (
  points: readonly Point[],
  size: number,
): Point[] => {
  const placed: Point[] = [];
  const isFree = (spot: Point) =>
    placed.every(
      (other) => Math.hypot(other.x - spot.x, other.y - spot.y) >= size,
    );

  for (const point of points) {
    const spots = Array.from({ length: placed.length + 1 }, (_, index) => ({
      x: point.x + (index % ROW) * size,
      y: point.y + Math.floor(index / ROW) * size,
    }));
    placed.push(
      spots.find(isFree) ?? {
        x: point.x,
        y: Math.max(...placed.map(({ y }) => y)) + size,
      },
    );
  }

  return placed;
};
/** marks side by side before a new row starts */
const ROW = 6;

export interface Point {
  x: number;
  y: number;
}

/** air at the sides, and above and below */
interface Pad {
  x: number;
  y: number;
}

export interface Size {
  h: number;
  w: number;
}

export interface View {
  scale: number;
  x:     number;
  y:     number;
}

export interface Wheel {
  ctrlKey:   boolean;
  deltaMode: number;
  deltaX:    number;
  deltaY:    number;
  metaKey:   boolean;
  /** the pointer, relative to the surface's top left */
  pointX:    number;
  pointY:    number;
}
