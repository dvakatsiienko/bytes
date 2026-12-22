import { useEffect, useRef } from 'react';

import { MOVED_EVENT } from '@/board';

/**
 * The hairline from what is open in the panel towards its spot: out of the lamp,
 * along the gap beside the panel, to the edge of the board level with the ring.
 * It crosses no board on its way there, since that is what he judges. It is drawn by hand on every move of the view, so it never lags a frame behind it.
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
      ...(lamp?.closest('[data-list]')?.children ?? []),
    ])
      if (box) panel.observe(box);
    ask();
    window.addEventListener(MOVED_EVENT, ask);
    window.addEventListener('scroll', ask, true);
    // an ask that opens rises a little on its way
    window.addEventListener('animationend', ask, true);

    return () => {
      cancelAnimationFrame(frame);
      panel.disconnect();
      window.removeEventListener(MOVED_EVENT, ask);
      window.removeEventListener('scroll', ask, true);
      window.removeEventListener('animationend', ask, true);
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
  const edge = Math.min(gap, Math.max(sheet.right, to.right + RING_PX));
  // another board lies between: the line stops beside the panel, level with the ring
  const isBarred = [ ...document.querySelectorAll('[data-board]') ].some(
    (one) => {
      const box = one.getBoundingClientRect();

      return (
        box.left < gap - STRIP_PX &&
        box.right > edge + 1 &&
        box.top < y &&
        box.bottom > y
      );
    },
  );
  const x = isBarred ? gap : edge;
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
/** a board this little out from under the panel is no board he looks at */
const STRIP_PX = 40;
