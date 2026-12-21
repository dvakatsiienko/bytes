import type { AskView } from '../server/job.ts';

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

/** `j` / `k`: the next or previous ask, wrapping; from no ask, the first open one */
export const stepAsk = (
  asks: readonly Pick<AskView, 'id' | 'state'>[],
  currentId: string | undefined,
  direction: 1 | -1,
) => {
  const index = asks.findIndex((ask) => ask.id === currentId);
  if (index === -1)
    return (asks.find((ask) => ask.state === 'open') ?? asks[ 0 ])?.id;

  return asks[ (index + direction + asks.length) % asks.length ]?.id;
};

/** a locked moved ask is not dima's to answer, so it is left out */
export const openCountOf = (
  asks: readonly Pick<AskView, 'isMoved' | 'state'>[],
) => asks.filter((ask) => ask.state === 'open' && !ask.isMoved).length;

export const tabTitle = (job: string, open: number) =>
  open > 0 ? `(${ open }) ${ job } · design loupe` : `${ job } · design loupe`;

/** the lens mark; with open asks a count badge sits on it, «9+» past nine */
export const faviconSvg = (open: number) => {
  const lens =
    '<circle cx="13" cy="13" r="8.5" fill="none" stroke="#e2552b" stroke-width="3.5"/><path d="M19.5 19.5 28 28" stroke="#e2552b" stroke-width="4" stroke-linecap="round"/>';
  // a dark disc with a white edge reads on a light and a dark tab bar alike
  const badge =
    open > 0
      ? `<circle cx="23" cy="9" r="9" fill="#1c1b19" stroke="#fff" stroke-width="1.5"/><text x="23" y="13" font-family="system-ui,sans-serif" font-size="${ open > 9 ? 9 : 12 }" font-weight="700" text-anchor="middle" fill="#fff">${ open > 9 ? '9+' : open }</text>`
      : '';

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">${ lens }${ badge }</svg>`;
};

export interface Rect {
  h: number;
  w: number;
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
