import type { DOMKeyframesDefinition } from 'motion';
import { animate } from 'motion/mini';

/**
 * one short move by motion.dev, from somewhere to where css has the part already. none for people who ask for less motion, none for a
 * part that is not drawn: motion cannot stop one there
 */
export const move = async (
  part: Element | null | undefined,
  keyframes: DOMKeyframesDefinition,
  how: Move,
) => {
  if (
    !part?.checkVisibility() ||
    matchMedia('(prefers-reduced-motion: reduce)').matches
  )
    return;

  const { duration, isKept, ...rest } = how;
  await animate(part, keyframes, { ...rest, duration: duration / 1000 });
  if (isKept) return;
  // motion leaves its last frame as an inline style; the next state of the part is css's again
  if (part instanceof HTMLElement || part instanceof SVGElement)
    for (const name of Object.keys(keyframes))
      part.style.removeProperty(
        name.replaceAll(/[A-Z]/g, (letter) => `-${ letter.toLowerCase() }`),
      );
};

/** quick off the mark, soft at the stop */
export const SETTLE = [ 0.2, 0.7, 0.3, 1 ] as const;

interface Move {
  /** in ms, 200 at most */
  duration:       number;
  ease:           'easeOut' | 'linear' | readonly [number, number, number, number];
  /** where it came to is the part's own place from now on */
  isKept?:        boolean;
  pseudoElement?: string;
}
