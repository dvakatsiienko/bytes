import { useEffect, useRef } from 'react';

import type { Rect } from '@/geometry';
import { leaderTo } from '@/geometry';
import { MOVED_EVENT, RING_MOVED_EVENT } from '@/screen';

/**
 * The hairline from what is open in the panel to its spot: it ends on the ring,
 * wherever a drag or a zoom takes it, and at the window's edge with an arrow when
 * the ring is out of sight. Over a screen it is thin and quiet. It is drawn by hand
 * in the very move of the view, so it never lags a frame behind it.
 */
export const Leader = (props: {
  /** a light and a dark edge, so it is seen on any art */
  hasEdges: boolean;
  place:    string;
}) => {
  const groupRef = useRef<SVGGElement>(null);
  const edgesRef = useRef<SVGGElement>(null);
  useEffect(() => {
    let frame = 0;
    let again: ReturnType<typeof setTimeout> | undefined;
    // a screen far out of sight is no live frame, so its ring is gone: it is where it was on the screen
    let last: Seen | undefined;
    const draw = () => {
      cancelAnimationFrame(frame);
      frame = 0;
      const group = groupRef.current;
      if (!group) return;
      last = seenNow(last);
      clearTimeout(again);
      // nothing moves when a screen has loaded and its spot is gone from it
      if (last?.loadsSince) again = setTimeout(draw, AGAIN_MS);
      const line = last && lineTo(last);
      group.toggleAttribute('hidden', !line);
      edgesRef.current?.toggleAttribute('hidden', !line);
      if (!line) return;
      const [ clear, quiet, end, arrow ] = group.children;
      clear?.setAttribute('d', line.clear);
      quiet?.setAttribute('d', line.quiet);

      for (const edge of edgesRef.current?.children ?? [])
        edge.setAttribute('d', line.clear + line.quiet);
      end?.setAttribute('cx', String(line.end.x));
      end?.setAttribute('cy', String(line.end.y));
      end?.setAttribute('r', line.arrow ? '0' : '3');
      arrow?.setAttribute('d', line.arrow ? 'M5 0L-4 -4.5V4.5Z' : '');
      arrow?.setAttribute(
        'transform',
        `translate(${ line.end.x } ${ line.end.y }) rotate(${ ((line.arrow?.angle ?? 0) * 180) / Math.PI })`,
      );
    };
    const ask = () => {
      frame ||= requestAnimationFrame(draw);
    };
    const panel = new ResizeObserver(ask);
    const lamp = document.querySelector('[data-lamp]');

    // the open one grows and shrinks, and so does what stands over it
    for (const box of [
      document.body,
      lamp?.closest('li'),
      lamp?.closest('aside'),
      ...(lamp?.closest('[data-list]')?.children ?? []),
    ])
      if (box) panel.observe(box);
    ask();
    // a glide moves the view inside a frame of its own: asking for the next one would come a frame late
    window.addEventListener(MOVED_EVENT, draw);
    window.addEventListener(RING_MOVED_EVENT, draw);
    window.addEventListener('scroll', ask, true);
    // an ask that opens rises a little on its way
    window.addEventListener('animationend', ask, true);

    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(again);
      panel.disconnect();
      window.removeEventListener(MOVED_EVENT, draw);
      window.removeEventListener(RING_MOVED_EVENT, draw);
      window.removeEventListener('scroll', ask, true);
      window.removeEventListener('animationend', ask, true);
    };
  }, [ props.hasEdges, props.place ]);

  return (
    <svg
      aria-hidden
      className = 'pointer-events-none absolute inset-0 z-30 size-full max-md:hidden'>
      { props.hasEdges ? (
        <g ref = { edgesRef } className = 'lens-tie'>
          <path className = 'lens-edge-dark' />
          <path className = 'lens-edge-light' />
        </g>
      ) : null }
      <g
        ref = { groupRef }
        data-leader
        className = { props.hasEdges ? 'lens-tie lens-leader-plain' : undefined }>
        <path className = 'lens-leader' />
        <path className = 'lens-leader lens-leader-quiet' />
        <circle className = 'fill-lens' />
        <path className = 'fill-lens' />
      </g>
    </svg>
  );
};

/** the ring as a part of its screen; the one seen last while its screen is no live frame */
const seenNow = (last: Seen | undefined): Seen | undefined => {
  const ring = document.querySelector(
    '[data-ring]:not([data-ring="pointed"], [data-ring="writing"])',
  );
  const sheet = ring?.closest('[data-screen]');
  if (!(ring && sheet)) {
    if (!last?.sheet.isConnected) return undefined;
    // on its way back into view the screen loads first, and its ring comes after
    const loadsSince = last.sheet.querySelector('iframe')
      ? (last.loadsSince ?? performance.now())
      : undefined;

    return loadsSince && performance.now() - loadsSince > LOADS_MS
      ? undefined
      : { ...last, loadsSince };
  }
  const screen = sheet.getBoundingClientRect();
  const box = ring.getBoundingClientRect();

  return {
    part: {
      h: box.height / screen.height,
      w: box.width / screen.width,
      x: (box.x - screen.x) / screen.width,
      y: (box.y - screen.y) / screen.height,
    },
    sheet,
  };
};

const lineTo = ({ part, sheet }: Seen) => {
  const lamp = document.querySelector('[data-lamp]');
  const slab = lamp?.closest('aside')?.getBoundingClientRect();
  const list = lamp?.closest('[data-list]')?.getBoundingClientRect();
  if (!(lamp && slab && list)) return undefined;
  const from = lamp.getBoundingClientRect();
  const lampY = from.y + from.height / 2;
  // scrolled away, its row is still up or down there: the line leaves the panel at that end of the list
  const startY = Math.min(
    list.bottom - LAMP_PX,
    Math.max(list.top + LAMP_PX, lampY),
  );
  const screen = rectOf(sheet);

  return leaderTo({
    screens: [ ...document.querySelectorAll('[data-screen]') ]
      .filter((one) => one !== sheet)
      .map(rectOf),
    gap:    slab.x - GAP_PX,
    others: rectsOf('[data-title], .lens-map, [data-over]'),
    sheet:  screen,
    spot:   {
      h: part.h * screen.h + 2 * RING_PX,
      w: part.w * screen.w + 2 * RING_PX,
      x: screen.x + part.x * screen.w - RING_PX,
      y: screen.y + part.y * screen.h - RING_PX,
    },
    start: {
      x: startY === lampY ? from.x + from.width / 2 - LAMP_PX : slab.x,
      y: startY,
    },
    view: { h: innerHeight, w: innerWidth },
  });
};

const rectOf = (element: Element): Rect => {
  const { height, width, x, y } = element.getBoundingClientRect();

  return { h: height, w: width, x, y };
};
const rectsOf = (selector: string) =>
  [ ...document.querySelectorAll(selector) ].map(rectOf);

/** the lamp's edge, its glow included */
const LAMP_PX = 8;
/** the ring's line and the gap it keeps, in the window */
const RING_PX = 5;
/** how far beside the panel the line runs down */
const GAP_PX = 6;

/** a screen that stands this long with no ring has none */
const LOADS_MS = 4000;
const AGAIN_MS = 250;

interface Seen {
  loadsSince?: number | undefined;
  /** its box as shares of the screen's */
  part:        Rect;
  sheet:       Element;
}
