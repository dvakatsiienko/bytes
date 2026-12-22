import { useEffect, useRef } from 'react';

import { MOVED_EVENT } from '@/board';

/**
 * The hairline from what is open in the panel towards its spot: out of the lamp,
 * along the gap beside the panel, to the edge of the board level with the ring.
 * It never crosses a board, since that is what he judges. It is drawn by hand on every move of the view, so it never lags a frame behind it.
 */
export const Leader = (props: { place: string }) => {
  const pathRef = useRef<SVGPathElement>(null);
  const endRef = useRef<SVGCircleElement>(null);
  useEffect(() => {
    let frame = 0;
    const draw = () => {
      frame = 0;
      const line = lineNow();
      pathRef.current?.setAttribute('d', line?.d ?? '');
      endRef.current?.setAttribute('r', line ? '3' : '0');
      endRef.current?.setAttribute('cx', String(line?.x ?? 0));
      endRef.current?.setAttribute('cy', String(line?.y ?? 0));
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
    ])
      if (box) panel.observe(box);
    ask();
    window.addEventListener(MOVED_EVENT, ask);
    window.addEventListener('scroll', ask, true);

    return () => {
      cancelAnimationFrame(frame);
      panel.disconnect();
      window.removeEventListener(MOVED_EVENT, ask);
      window.removeEventListener('scroll', ask, true);
    };
  }, [ props.place ]);

  return (
    <svg
      aria-hidden
      className = 'pointer-events-none absolute inset-0 z-30 size-full max-md:hidden'>
      <path ref = { pathRef } className = 'loupe-leader' />
      <circle ref = { endRef } className = 'fill-loupe' r = { 0 } />
    </svg>
  );
};

/** nothing while either end is out of sight: a line to nowhere says nothing */
const lineNow = () => {
  const lamp = document.querySelector('[data-lamp]');
  const ring = document.querySelector('[data-ring]:not([data-ring="pointed"])');
  const slab = lamp?.closest('aside')?.getBoundingClientRect();
  const list = lamp?.closest('[data-list]')?.getBoundingClientRect();
  if (!lamp || !ring || !slab || !list) return null;
  const from = lamp.getBoundingClientRect();
  const to = ring.getBoundingClientRect();
  const startX = from.x + from.width / 2 - LAMP_PX;
  const startY = from.y + from.height / 2;
  const sheet = ring.closest('[data-board]')?.getBoundingClientRect();
  const y = to.y + to.height / 2;
  const gap = slab.x - GAP_PX;
  if (
    !sheet ||
    startY < list.top ||
    startY > list.bottom ||
    y < 0 ||
    y > innerHeight ||
    to.right < 0
  )
    return null;
  // a board that runs on under the panel has no edge to stop at: the line ends level with the ring
  const x = Math.min(gap, Math.max(sheet.right, to.right + RING_PX));
  const drop = y - startY;
  const corner = Math.min(CORNER_PX, Math.abs(drop) / 2);
  const turn = Math.sign(drop) * corner;

  return {
    d:
      x > gap - CORNER_PX
        ? `M${ startX } ${ startY }H${ gap + corner }L${ gap } ${ startY + turn }V${ y }`
        : `M${ startX } ${ startY }H${ gap + corner }L${ gap } ${ startY + turn }V${ y - turn }L${ gap - corner } ${ y }H${ x }`,
    x,
    y,
  };
};

/** the lamp's edge, its glow included */
const LAMP_PX = 8;
/** the ring's line and the gap it keeps, on screen */
const RING_PX = 5;
/** how far beside the panel the line runs down */
const GAP_PX = 6;
const CORNER_PX = 6;
