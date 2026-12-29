'use client';

import { useEffect } from 'react';

/**
 * while one page fades into another, the browser hits nothing that stands in a layer of its own, so a press on the bar would be
 * lost. the control under it is found by its place, and gets the click
 */
export const BarPress = () => {
  useEffect(() => {
    let held: HTMLElement | undefined;

    const handleDown = (event: PointerEvent) => {
      held = [
        ...document.querySelectorAll<HTMLElement>(
          '.part-bar a, .part-bar button',
        ),
      ].find((control) => isOver(control, event));
    };
    const handleClick = (event: MouseEvent) => {
      const control = held;
      held = undefined;
      if (!control || !(event.target instanceof Element)) return;
      // a press the browser brought to the control itself is none of ours
      if (event.target === control || !event.target.contains(control)) return;
      if (isOver(control, event))
        control.dispatchEvent(new MouseEvent('click', event));
    };
    const listeners = new AbortController();
    const how = { capture: true, signal: listeners.signal };
    addEventListener('pointerdown', handleDown, how);
    addEventListener('click', handleClick, how);

    return () => listeners.abort();
  }, []);

  return null;
};

/** a visited page's own bar stays in the document hidden, with no box */
const isOver = (control: HTMLElement, point: MouseEvent) => {
  const box = control.getBoundingClientRect();

  return (
    point.clientX > box.left &&
    point.clientX < box.right &&
    point.clientY > box.top &&
    point.clientY < box.bottom
  );
};
