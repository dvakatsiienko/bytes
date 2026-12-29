'use client';

import { useEffect } from 'react';

/**
 * while one page fades into another, the browser hits nothing that stands in a layer of its own, so a press then would be lost.
 * the control under it is found by its place, and gets its click as the pointer goes up: a phone sends no click of its own there
 */
export const FadePress = () => {
  useEffect(() => {
    let held: Held | undefined;
    let last: PointerEvent | undefined;
    let pressed: HTMLElement | undefined;

    const handleDown = (event: PointerEvent) => {
      const control = event.button === 0 ? controlUnder(event) : undefined;
      // the second press of a double click was meant for the page before
      const isAgain =
        last !== undefined &&
        event.timeStamp - last.timeStamp < 400 &&
        Math.hypot(event.clientX - last.clientX, event.clientY - last.clientY) <
          5;
      last = event;
      pressed = undefined;
      held =
        control && !(isAgain && control.closest('main'))
          ? { control, isHit: isIn(control, event) }
          : undefined;
    };
    const handleUp = (event: PointerEvent) => {
      const now = held;
      held = undefined;
      if (!now || !isOver(now.control, event)) return;
      // the browser saw both ends of the press: its own click comes. a finger's `pointerup` names what it went down on, so the place is asked
      const under = document.elementFromPoint(event.clientX, event.clientY);
      if (now.isHit && under && now.control.contains(under)) return;
      // something lies over the page, the list of hotkeys for one
      if (!isUnder(event) && !isIn(now.control, event)) return;
      pressed = now.control;
      now.control.dispatchEvent(new MouseEvent('click', event));
    };
    // the fade may end between the two, and then the browser's click comes as well
    const handleClick = (event: MouseEvent) => {
      // a click by the keyboard has no detail, and is none of this
      if (!event.isTrusted || event.detail === 0) return;
      if (!pressed || !isIn(pressed, event)) return;
      pressed = undefined;
      event.preventDefault();
      event.stopImmediatePropagation();
    };
    const drop = () => {
      held = undefined;
    };
    const listeners = new AbortController();
    const how = { capture: true, signal: listeners.signal };
    addEventListener('pointerdown', handleDown, how);
    addEventListener('pointerup', handleUp, how);
    addEventListener('pointercancel', drop, how);
    addEventListener('click', handleClick, how);

    return () => listeners.abort();
  }, []);

  return null;
};

/** the bar lies over the page, so its controls come first. a visited page stays in the document hidden, with no box */
const controlUnder = (point: PointerEvent) =>
  [ '.part-bar', '.part-plate > main' ]
    .flatMap((place) => [
      ...document.querySelectorAll<HTMLElement>(`${ place } a, ${ place } button`),
    ])
    .find((control) => isOver(control, point));

const isOver = (control: HTMLElement, point: MouseEvent) => {
  const box = control.getBoundingClientRect();

  return (
    point.clientX > box.left &&
    point.clientX < box.right &&
    point.clientY > box.top &&
    point.clientY < box.bottom
  );
};

const isIn = (control: HTMLElement, event: Event) =>
  event.target instanceof Node && control.contains(event.target);

/** nothing in the plate was hit, only what the plate stands on */
const isUnder = (event: Event) =>
  event.target instanceof Element &&
  event.target.querySelector('.part-plate') !== null;

interface Held {
  control: HTMLElement;
  /** the browser itself hit it */
  isHit:   boolean;
}
