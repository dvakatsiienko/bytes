import { LED_HERE } from '../../wire/index.ts';
import { isTyping, letterOf, UNREAD_MS } from '@/nav/keys.ts';

/**
 * A board can end its own turn or step to another ask while he types in it, and
 * his next key would then answer here what he never read. So once a board had his
 * keys, one that answers counts only after a press on the page, or a second of rest.
 */
let held: { at: number; isLive: boolean } | undefined;

/**
 * A live board has the keys: until he presses on the page none of them answers. `leave` ends it: once he is on the page again, by a
 * press or by Tab, a board that ran on could take the focus back out of the line he writes in.
 */
export const giveKeysToBoard = (board?: Used) => {
  held = { at: performance.now(), isLive: true };
  if (!board) return;
  // he went from one board right into another, by Tab
  if (used && used.frame !== board.frame) left.add(used.frame);
  used = board;
  left.delete(board.frame);
};

interface Used {
  frame: HTMLIFrameElement;
  leave: () => void;
}
let used: Used | undefined;
/** each one he used and left, until it runs anew: for a while the browser still lets it take the focus */
const left = new Set<HTMLIFrameElement>();
const endBoard = () => {
  if (!used) return;
  const { frame, leave } = used;
  used = undefined;
  left.add(frame);
  leave();
};

/** a line was left: by him, or did a board he left take the focus? then his words are not finished, and nothing is saved */
export const onceLeft = (field: Element, save: () => void) => {
  if (left.size === 0 || (pressed && !field.contains(pressed.on)))
    return save();
  const lostAt = performance.now();
  setTimeout(() => {
    if (takenAt < lostAt) save();
  }, TAKEN_MS);
};
/** his last press or key that leaves a line, for as long as a line left then was left by it */
let pressed: { on: Node } | undefined;
let takenAt = Number.NEGATIVE_INFINITY;
/** it runs anew, and one that he has not used since takes no focus; his line has the focus back */
const takeBack = (frame: HTMLIFrameElement, field: HTMLElement | undefined) => {
  takenAt = performance.now();
  // it said that he left, and took his keys again: what he types may be meant for it however long he waits, until he presses here
  held = { at: takenAt, isLive: true };
  setTimeout(() => {
    left.delete(frame);
    frame.contentWindow?.location.replace(frame.src);
    if (field?.isConnected) field.focus({ preventScroll: true });
    else frame.blur();
  });
};
/** the browser tells of the board a moment after it tells of the line */
const TAKEN_MS = 60;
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
  const mark = (on: Node, lasts: number) => {
    const now = { on };
    pressed = now;
    setTimeout(() => {
      if (pressed === now) pressed = undefined;
    }, lasts);
  };
  // his Enter in a board in a tab can lead that tab here, and his next one would answer what he never read
  const [ arrival ] = performance.getEntriesByType(
    'navigation',
  ) as PerformanceNavigationTiming[];
  if (arrival?.serverTiming.some(({ name }) => name === LED_HERE)) {
    held = { at: performance.now(), isLive: false };
    holdPresses();
  }
  window.addEventListener(
    'pointerdown',
    ({ isTrusted, target }) => {
      isPressHeld = performance.now() - steppedAt < UNREAD_MS;
      if (!isTrusted) return;
      if (target instanceof Node) mark(target, UNREAD_MS);
      if (!isPressHeld) held = undefined;
      // a button that keeps the focus where it is would leave it in the board
      if (document.activeElement instanceof HTMLIFrameElement)
        document.activeElement.blur();
      endBoard();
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
  let field: { at: number; on: HTMLElement } | undefined;
  window.addEventListener(
    'focusout',
    ({ target }) => {
      if (target instanceof HTMLElement && isTyping(target))
        field = { at: performance.now(), on: target };
    },
    true,
  );
  window.addEventListener('focusin', ({ target }) => {
    if (!(target instanceof HTMLIFrameElement)) endBoard();
  });
  // his press back into a board that still runs is told to nobody but by this
  window.addEventListener('blur', () => {
    const { activeElement: frame } = document;
    if (!(frame instanceof HTMLIFrameElement)) return;
    if (frame.inert || left.has(frame))
      takeBack(
        frame,
        field && performance.now() - field.at < TAKEN_MS ? field.on : undefined,
      );
    else giveKeysToBoard();
  });
  window.addEventListener(
    'keydown',
    (event) => {
      // Enter on a button is a click with no pointer before it
      if (event.isTrusted) {
        isPressHeld = false;
        // a key leaves the line at once or not at all; any other one says that he is still in it
        if (canLeave(event)) mark(document, 0);
        else pressed = undefined;
      }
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
const canLeave = ({ isComposing, key, shiftKey }: KeyboardEvent) =>
  !isComposing &&
  (key === 'Escape' || key === 'Tab' || (key === 'Enter' && !shiftKey));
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
