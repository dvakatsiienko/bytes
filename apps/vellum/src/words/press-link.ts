import type { PointerEvent } from 'react';

/**
 * A press on a link opens it, and a drag that starts on one selects from there: he selects to have it read aloud, and
 * chrome begins no selection in a link. The focus stays where it was in both.
 */
export const pressLink = (event: PointerEvent<HTMLAnchorElement>) => {
  if (event.button !== 0 || event.pointerType !== 'mouse') return;
  const { clientX, clientY, pointerId } = event;
  const link: HTMLAnchorElement = event.currentTarget;
  const from = document.caretPositionFromPoint(clientX, clientY);
  const around = link.closest('aside');
  const over = new AbortController();
  let isDrag = false;
  // over a board the page would hear of no move
  link.setPointerCapture(pointerId);
  const { signal } = over;
  link.addEventListener(
    'pointermove',
    ({ clientX: x, clientY: y }) => {
      isDrag ||= Math.hypot(x - clientX, y - clientY) >= DRAG_PX;
      const to = isDrag ? document.caretPositionFromPoint(x, y) : null;
      if (from && to && around?.contains(to.offsetNode))
        getSelection()?.setBaseAndExtent(
          from.offsetNode,
          from.offset,
          to.offsetNode,
          to.offset,
        );
    },
    { signal },
  );
  link.addEventListener(
    'click',
    (click) => {
      if (!isDrag && click.detail < 2) {
        pressedAt = Date.now();

        return;
      }
      // no link and no row under it opens
      click.preventDefault();
      click.stopPropagation();
      if (!isDrag) selectWord();
    },
    { signal },
  );
  // its click comes right after it is let go
  link.addEventListener(
    'lostpointercapture',
    () => setTimeout(() => over.abort()),
    { signal },
  );
};
const DRAG_PX = 4;

/** the second press of two takes the word, as anywhere */
const selectWord = () => {
  const selection = getSelection();
  selection?.modify('move', 'backward', 'word');
  selection?.modify('extend', 'forward', 'word');
};

/** he is off to the page of a link, and back soon: what he half typed waits for him */
export const isOffToLink = () => Date.now() - pressedAt < OFF_MS;
let pressedAt = 0;
const OFF_MS = 2000;
