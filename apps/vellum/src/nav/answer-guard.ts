import { isTyping, letterOf, UNREAD_MS } from '@/nav/keys.ts';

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
/** a board put another ask or a panel there: what lies under his hand now he has not read */
export const holdPresses = () => {
  steppedAt = performance.now();
};
let steppedAt = Number.NEGATIVE_INFINITY;
/** it ended: what he still types was meant for it, unless his own press on the page ended it */
export const takeKeysBack = () => {
  if (held) held = { at: performance.now(), isLive: false };
};

/** before every other listener of the page */
export const guardAnswers = () => {
  let isPressHeld = false;
  window.addEventListener(
    'pointerdown',
    ({ isTrusted }) => {
      isPressHeld = performance.now() - steppedAt < UNREAD_MS;
      if (!isTrusted) return;
      if (!isPressHeld) held = undefined;
      // a board that has the focus could hold his next press too, and a button that keeps the focus where it is would leave it in the board, and a press back into it would then be told by no `blur`
      if (document.activeElement instanceof HTMLIFrameElement)
        document.activeElement.blur();
    },
    true,
  );

  for (const name of PRESS)
    window.addEventListener(
      name,
      (event) => {
        if (!isPressHeld) return;
        event.preventDefault();
        event.stopImmediatePropagation();
        if (name === 'click') isPressHeld = false;
      },
      true,
    );

  // one that ends in no click holds none that comes later
  for (const name of [ 'pointerup', 'pointercancel' ])
    window.addEventListener(
      name,
      () => {
        setTimeout(() => {
          isPressHeld = false;
        }, 50);
      },
      true,
    );
  // his press back into a board that still runs is told to nobody but by this
  window.addEventListener('blur', () => {
    if (document.activeElement instanceof HTMLIFrameElement) giveKeysToBoard();
  });
  window.addEventListener(
    'keydown',
    (event) => {
      // Enter on a button is a click with no pointer before it
      if (event.isTrusted) isPressHeld = false;
      if (!held || isTyping(event.target)) return;
      if (event.isTrusted && (event.key === 'Tab' || event.key === 'Escape')) {
        held = undefined;

        return;
      }
      if (MOVES.test(letterOf(event)) || !canAnswer(event)) return;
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
const PRESS = [
  'pointerdown',
  'mousedown',
  'pointerup',
  'mouseup',
  'click',
] as const;
/** Enter, or a sign typed alone: a browser's own ⌘R and an arrow answer nothing */
const canAnswer = ({ ctrlKey, key, metaKey }: KeyboardEvent) =>
  key === 'Enter' || (key.length === 1 && !metaKey && !ctrlKey);
