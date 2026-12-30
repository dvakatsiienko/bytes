import type { PointerEvent } from 'react';

import type { Kind } from '../../wire/index.ts';
import type { Shown } from '@/blueprint/view.ts';

/** what a press on the drawing is on, and what is kept of it until its release */

/** the part or the arrow under a press; none on the bare desk */
export const idAt = (target: EventTarget) => {
  if (
    !(target instanceof Element) ||
    !target.closest('.react-flow__renderer') ||
    target.closest('[data-bubble], [data-said]')
  )
    return ELSEWHERE;

  return target.closest<HTMLElement>('[data-id]')?.dataset.id;
};
/** on what an open level lies over */
export const isOnVeil = (target: EventTarget) =>
  target instanceof Element && target.closest('[data-veil=on]') !== null;
/** what lies under a handle or a grip */
export const partUnder = ({ clientX, clientY }: PointerEvent) => {
  const under = document
    .elementsFromPoint(clientX, clientY)
    .find((one) => !one.closest('[data-handle], [data-end], [data-tip]'));

  return under && idAt(under);
};
/** on the zoom bar or a comment's mark, say: no press on the drawing */
export const ELSEWHERE = '';

/** what Enter means on each */
export const KEYS_OF = {
  arrow:   'words',
  screen:  'screen',
  box:     'words',
  circle:  'words',
  section: 'part',
  text:    'words',
} as const satisfies Record<Kind, string>;
export type Press =
  | {
      id:           string | undefined;
      /** his pen is on the desk */
      isDrawing:    boolean;
      /** a drag from there draws a frame that picks what it touches */
      isFraming:    boolean;
      /** a drag from there moves the part, and not the desk */
      isHeld:       boolean;
      /** the key of an open level that closes it */
      isOnFold:     boolean;
      isOnTitle:    boolean;
      /** on what an open level lies over */
      isOutside:    boolean;
      /** ⇧ was down: the part comes to the picked ones, or leaves them */
      isMore:       boolean;
      /** the second of two quick ones: with no drag after it, it opens the line of the words */
      isDouble?:    boolean;
      /** the second of two quick ones, and the first was on something else that the drawing took away from under it */
      isStray?:     boolean;
      /** the second press of a double one, on words */
      isSelecting?: boolean;
      /** what the view was on before it */
      shown:        Shown;
      x:            number;
      y:            number;
    }
  | undefined;
