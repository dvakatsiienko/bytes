import { isTyping, letterOf } from '@/nav/keys.ts';

/**
 * A board can end its own turn or step to another ask while he types in it, and
 * his next key would then answer here what he never read. So once a board had his
 * keys, one that answers counts only after a press on the page, or a second of rest.
 */
let held: { at: number; isLive: boolean } | undefined;

/** a live board has the keys: until he presses on the page none of them answers */
export const giveKeysToBoard = () => {
  held = { at: performance.now(), isLive: true };
};
/** it ended, or a board moved him: what he still types was meant for it */
export const takeKeysBack = () => {
  held = { at: performance.now(), isLive: false };
};

/** before every other listener of the page */
export const guardAnswers = () => {
  window.addEventListener(
    'pointerdown',
    ({ isTrusted }) => {
      if (isTrusted) held = undefined;
    },
    true,
  );
  window.addEventListener(
    'keydown',
    (event) => {
      if (!held || isTyping(event.target)) return;
      if (event.isTrusted && (event.key === 'Tab' || event.key === 'Escape')) {
        held = undefined;

        return;
      }
      if (MOVES.test(letterOf(event))) return;
      const now = performance.now();
      if (!held.isLive && now - held.at > REST_MS) {
        held = undefined;

        return;
      }
      held.at = now;
      event.preventDefault();
      event.stopImmediatePropagation();
    },
    true,
  );
};

/** what a key out of a board may do: comment, step, the panel, the keys */
export const MOVES = /^[cjkp?]$/u;
const REST_MS = 1000;
