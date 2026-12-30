import type { ReactNode, RefObject } from 'react';
import { useEffect, useEffectEvent, useState } from 'react';
import { useViewportStore } from '@xyflow/react';
import { cn } from 'cn';
import { createPortal } from 'react-dom';

import { cardRect } from '@/blueprint/card-spot.ts';
import { withHandles } from '@/blueprint/panel-spot.ts';
import type { CardPlace } from '@/blueprint/use-card.ts';
import type { Rect } from '@/geometry';

/** what the picked part is about, beside it, or in the corner where there is no room; out of the drawing, whose wheel would take its scroll */
export const CardBeside = (props: CardBesideProps) => {
  const { box, cardRef, children, isAway, place } = props;
  const [ x, y, zoom ] = useViewportStore(({ transform }) => transform);
  const [ room, setRoom ] = useState<Element>();
  const handleSize = useEffectEvent(props.onSize);
  useEffect(() => {
    const card = cardRef.current;
    if (!card) return;
    const size = new ResizeObserver(() => handleSize());
    size.observe(card);
    // the drawing under it goes on: a pinch there would zoom the browser's page
    const handleWheel = (event: WheelEvent) => {
      const isZoom = event.ctrlKey || event.metaKey;
      if (!isZoom && scrolls(event.target, card)) return;
      event.preventDefault();
      room
        ?.querySelector('.react-flow__pane')
        ?.dispatchEvent(new WheelEvent('wheel', event));
    };
    card.addEventListener('wheel', handleWheel, { passive: false });

    return () => {
      size.disconnect();
      card.removeEventListener('wheel', handleWheel);
    };
  }, [ cardRef, room ]);
  if (!room)
    return (
      <span
        ref = { (mark) => {
          const around = mark?.closest('[data-drawing]')?.parentElement;
          if (around) setRoom(around);
        } }
        hidden
      />
    );
  const at =
    place?.spot &&
    box &&
    cardRect(
      place.spot,
      withHandles({
        h: box.h * zoom,
        w: box.w * zoom,
        x: box.x * zoom + x,
        y: box.y * zoom + y,
      }),
      place.size,
    );

  return createPortal(
    <aside
      ref = { cardRef }
      data-about = { at ? 'beside' : 'corner' }
      className = { cn(
        'slab absolute z-10 flex max-h-[calc(100dvh-10rem)] w-80 flex-col overflow-hidden rounded-3xl',
        at
          ? 'top-0 left-0'
          : 'top-18 right-3 max-md:inset-x-3 max-md:top-auto max-md:bottom-41 max-md:max-h-[32dvh] max-md:w-auto',
        (isAway || !place) && 'invisible',
      ) }
      style = {
        at && {
          transform: `translate(${ Math.round(at.x) }px, ${ Math.round(at.y) }px)`,
        }
      }>
      { children }
    </aside>,
    room,
  );
};

/** its words are longer than it is, right where the mouse is */
const scrolls = (target: EventTarget | null, card: Element) => {
  let one = target instanceof Element ? target : null;

  while (one && card.contains(one)) {
    if (
      one.scrollHeight > one.clientHeight + 1 &&
      [ 'auto', 'scroll' ].includes(getComputedStyle(one).overflowY)
    )
      return true;
    one = one.parentElement;
  }

  return false;
};

interface CardBesideProps {
  /** the picked part on the drawing */
  box:      Rect | undefined;
  cardRef:  RefObject<HTMLElement | null>;
  children: ReactNode;
  /** a part is in his hand */
  isAway:   boolean;
  onSize:   () => void;
  /** none until it is worked out */
  place:    CardPlace | undefined;
}
