import type { ReactNode } from 'react';

// the one dark bubble over an icon-only control, 24 px tall at 12 / 500, on hover and on keyboard focus alike: a
// native title never shows on focus. the control's accessible name carries the same words, so the bubble is hidden
// from screen readers
export const Hint = (props: HintProps) => {
  return (
    <span
      className={`group/hint relative inline-flex shrink-0 ${props.className ?? ''}`}>
      {props.children}
      <span
        aria-hidden='true'
        className={`pointer-events-none absolute z-40 hidden h-6 items-center whitespace-nowrap rounded-md bg-pill px-2 text-xs font-medium text-pill-ink shadow-md group-hover/hint:flex group-has-[:focus-visible]/hint:flex ${sideClass[props.side ?? 'below']}`}
        data-hint>
        {props.text}
      </span>
    </span>
  );
};

/* Styles */
const sideClass = {
  below: 'top-full left-1/2 mt-1.5 -translate-x-1/2',
  // inside a scrolling list, where a bubble below the last row would be cut
  right: 'top-1/2 left-full ml-1.5 -translate-y-1/2',
};

/* Types */
interface HintProps {
  children: ReactNode;
  // the wrapper is the flex item: a margin that places the control goes here
  className?: string;
  side?: 'below' | 'right';
  text: string;
}
