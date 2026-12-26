import type { Rect } from '../../layout/index.ts';

/** air around a framed board, in screen px */
const FRAME_PAD = 48;
/** how far past the viewport a board still counts as near and stays a live frame, in screen px */
export const NEAR_MARGIN = 480;

/** the box every board fits in, in canvas units; boards are placed relative to its corner */
export const boundsOf = (boards: readonly Rect[]): Rect => {
  if (boards.length === 0) return { h: 1, w: 1, x: 0, y: 0 };
  const left = Math.min(...boards.map((board) => board.x));
  const top = Math.min(...boards.map((board) => board.y));
  const right = Math.max(...boards.map((board) => board.x + board.w));
  const bottom = Math.max(...boards.map((board) => board.y + board.h));

  return { h: bottom - top, w: right - left, x: left, y: top };
};

/** the transform (translate, then scale, origin top left) that centres `rect` in the viewport with `pad` around it */
export const frameRect = (
  rect: Rect,
  viewport: Size,
  pad = FRAME_PAD,
): View => {
  // a surface narrower than its own pad (a phone-wide window) still gets a positive zoom, never a mirror
  const fit = Math.min(
    Math.max(1, viewport.w - 2 * pad) / rect.w,
    Math.max(1, viewport.h - 2 * pad) / rect.h,
  );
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
 * A board reached by Tab must be on screen whole. Already whole → null, the
 * view stays. It fits at this zoom → the smallest pan that brings it in. It
 * cannot fit → it is framed.
 */
export const revealRect = (
  rect: Rect,
  view: View,
  viewport: Size,
  pad = FRAME_PAD,
): View | null => {
  const left = view.x + rect.x * view.scale;
  const top = view.y + rect.y * view.scale;
  const right = left + rect.w * view.scale;
  const bottom = top + rect.h * view.scale;
  const fits =
    rect.w * view.scale <= viewport.w - 2 * pad &&
    rect.h * view.scale <= viewport.h - 2 * pad;
  if (!fits) return frameRect(rect, viewport, pad);
  const shift = (start: number, end: number, size: number) => {
    if (start < pad) return pad - start;
    if (end > size - pad) return size - pad - end;

    return 0;
  };
  const dx = shift(left, right, viewport.w);
  const dy = shift(top, bottom, viewport.h);

  return dx === 0 && dy === 0
    ? null
    : { scale: view.scale, x: view.x + dx, y: view.y + dy };
};

/**
 * The view that shows one element with the board around it, never closer than
 * life size. null when it is in sight and can be read: his own zoom stays. One
 * out of sight at a zoom he can read is brought to him at that zoom. `cover` is
 * what lies over the surface, in screen px: nothing under it is in sight.
 */
export const frameElement = (
  element: Rect,
  board: Rect,
  view: View | undefined,
  viewport: Size,
  cover?: Rect,
): View | null => {
  const pad = Math.min(EDGE, viewport.w / 5, viewport.h / 5);
  const fit = Math.min(1, frameRect(element, viewport, pad).scale);
  const isReadable =
    view !== undefined && view.scale >= Math.min(READABLE, fit);
  if (isReadable) {
    const seen = {
      h: element.h * view.scale,
      w: element.w * view.scale,
      x: view.x + element.x * view.scale,
      y: view.y + element.y * view.scale,
    };
    const isInside =
      seen.x >= SIGHT_PAD &&
      seen.y >= SIGHT_PAD &&
      seen.x + seen.w <= viewport.w - SIGHT_PAD &&
      seen.y + seen.h <= viewport.h - SIGHT_PAD;
    if (isInside && !(cover && isOver(seen, cover))) return null;
  }
  const scale = isReadable && view.scale <= fit ? view.scale : fit;
  // the element in the middle, but no more desk than the pad while the board has more to show
  const place = (
    start: number,
    size: number,
    from: number,
    all: number,
    room: number,
  ) => {
    if (all * scale <= room - 2 * pad)
      return room / 2 - (from + all / 2) * scale;
    const middle = room / 2 - (start + size / 2) * scale;

    return Math.min(
      pad - from * scale,
      Math.max(room - pad - (from + all) * scale, middle),
    );
  };

  return {
    scale,
    x: place(element.x, element.w, board.x, board.w, viewport.w),
    y: place(element.y, element.h, board.y, board.h, viewport.h),
  };
};
/** the desk a framed element's board may leave at an edge, in screen px: more than the minimap is high */
const EDGE = 160;
/** from this zoom on a board's words can be read */
const READABLE = 0.5;
/** nearer to the edge than this is not in sight, in screen px */
const SIGHT_PAD = 16;

const isOver = (one: Rect, other: Rect) =>
  one.x < other.x + other.w &&
  other.x < one.x + one.w &&
  one.y < other.y + other.h &&
  other.y < one.y + one.h;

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
  const pad = padOf(viewport);
  const shift = (start: number, size: number, room: number, edge: number) => {
    if (size > room - 2 * edge)
      return isPieceEnough && start < room - edge && start + size > edge
        ? 0
        : edge - start;
    if (start < edge) return edge - start;

    return Math.min(0, room - edge - (start + size));
  };
  const dx = shift(
    view.x + part.x * view.scale,
    part.w * view.scale,
    viewport.w,
    pad.x,
  );
  const dy = shift(
    view.y + part.y * view.scale,
    part.h * view.scale,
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
 * words are the ones he sees.
 */
const middleOf = (
  rect: Rect,
  viewport: Size,
  scale: number,
  all: Rect = rect,
): View => {
  const pad = padOf(viewport);
  const place = (
    [ start, size ]: readonly [number, number],
    [ from, whole ]: readonly [number, number],
    room: number,
    edge: number,
  ) => {
    if (whole * scale <= room - 2 * edge)
      return room / 2 - (from + whole / 2) * scale;
    if (size * scale > room - 2 * edge) return edge - start * scale;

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
export const fitOf = (rect: Rect, viewport: Size) => {
  const pad = padOf(viewport);

  return Math.min(
    Math.max(1, viewport.w - 2 * pad.x) / rect.w,
    Math.max(1, viewport.h - 2 * pad.y) / rect.h,
  );
};
/** room for the page's own bars above and below; a phone gives its sides to the drawing */
const padOf = ({ w }: Size) => ({ x: Math.min(48, w / 24), y: 76 });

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
