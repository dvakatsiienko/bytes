import type { Address } from './address.ts';

/**
 * What vellum's page and its own script in a screen say to each other: a screen has
 * no origin (ADR-0007), so the page can't look in, and asks. A screen can say any
 * of its lines falsely, so the page holds each to a shape: `src/screen/heard.ts`.
 */

/** our script, served beside every screen */
export const IN_SCREEN = 'vellum-in-screen.js';

export type ToScreen =
  /** the element at a spot; `isPress` when a comment goes on it, and only then its address is worth its price */
  | { ask: number; is: 'at'; isPress: boolean; x: number; y: number }
  /** say `here` again: the page may have come to listen after the first one */
  | { is: 'who' }
  /** follow these from now on; each `boxes` names the watch it answers */
  | {
      is:    'watch';
      marks: readonly { address: Address; number: number }[];
      pin:   string | undefined;
      watch: number;
    };

export type FromScreen =
  | {
      is:    'boxes';
      /** whether the drawn screen has the comment's element; empty until it is drawn */
      drawn: (readonly [number, boolean])[];
      marks: (readonly [number, ElementBox])[];
      pin:   ElementBox | null;
      watch: number;
    }
  | {
      address?: Address | undefined;
      ask:      number;
      box:      ElementBox | null;
      is:       'element';
    }
  /** he holds files over it, or let go of them there */
  | { is: 'files'; isOver: boolean }
  | { is: 'here'; isLoaded: boolean; path: string }
  | { code: string; is: 'key'; key: string; repeat: boolean };

/** an element's box and corner radius, in the screen's own px */
export interface ElementBox {
  h:      number;
  radius: number;
  w:      number;
  x:      number;
  y:      number;
}
