import { LED_HERE } from '../../wire/index.ts';
// by its file: the keys' own door reads this folder
import { goesOutOfScreen, isKeyOf } from '@/keys/table.ts';
import { isTyping, letterOf, UNREAD_MS } from '@/nav/keys.ts';

/**
 * A screen can end its own turn or step to another decision while he types in it, and
 * his next key would then answer here what he never read. So once a screen had his
 * keys, one that answers counts only after a press on the page, or a second of rest.
 */
let held: { at: number; isLive: boolean } | undefined;

/**
 * A live screen has the keys: until he presses on the page none of them answers. `leave` ends it: once he is on the page again, by a
 * press or by Tab, a screen that ran on could take the focus back out of the line he writes in.
 */
export const giveKeysToScreen = (screen?: Used) => {
  held = { at: performance.now(), isLive: true };
  if (!screen) return;
  used = screen;
};

/** a step may be the screen's and not his: nothing counts as looked at till he presses or rests on the page */
export const hasScreenKeys = () => held !== undefined;

interface Used {
  frame: HTMLIFrameElement;
  leave: () => void;
}
/** the one he is in; the browser lets one he was in before take the focus for a while */
let used: Used | undefined;
const endScreen = () => {
  if (!used) return;
  const { leave } = used;
  used = undefined;
  leave();
};

/** a line was left: by him, or did a screen take the focus? then his words are not finished, and nothing is saved */
export const onceLeft = (field: Element, save: () => void) => {
  if (isLeaving) return save();
  const lostAt = performance.now();
  setTimeout(() => {
    if (takenAt < lostAt && document.activeElement !== field) save();
  }, TAKEN_MS);
};
/** while a press or a key of his moves the focus: it does so at once or not at all, so a press that leaves it in the line is none */
let isLeaving = false;
const leaveNow = () => {
  isLeaving = true;
  setTimeout(() => {
    isLeaving = false;
  });
};
let takenAt = Number.NEGATIVE_INFINITY;
/** a screen he is not in took the focus: its page ends here and now and a new one starts, and his line has the focus back */
const takeBack = (frame: HTMLIFrameElement, field: HTMLElement | undefined) => {
  takenAt = performance.now();
  // it said that he left, and took his keys again: what he types may be meant for it however long he waits, until he presses here
  held = { at: takenAt, isLive: true };
  // a frame put in its place again has no moment in which the old page still runs, as a new address would leave it
  frame.parentNode?.insertBefore(frame, frame.nextSibling);
  setTimeout(() => {
    if (field?.isConnected) field.focus({ preventScroll: true });
  });
};
/** the browser tells of the screen a moment after it tells of the line */
const TAKEN_MS = 60;
/** a screen put another decision or a panel there: what lies under his hand now he has not read */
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
  // his Enter in a screen in a tab can lead that tab here, and his next one would answer what he never read
  const [ arrival ] = performance.getEntriesByType(
    'navigation',
  ) as PerformanceNavigationTiming[];
  if (arrival?.serverTiming.some(({ name }) => name === LED_HERE)) {
    held = { at: performance.now(), isLive: false };
    holdPresses();
  }
  window.addEventListener(
    'pointerdown',
    ({ isTrusted }) => {
      isPressHeld = performance.now() - steppedAt < UNREAD_MS;
      if (!isTrusted) return;
      if (!isPressHeld) held = undefined;
      // a button that keeps the focus where it is would leave it in the screen
      if (document.activeElement instanceof HTMLIFrameElement)
        document.activeElement.blur();
      endScreen();
    },
    true,
  );

  // what he presses next may send what is in the line, so its words are saved before that
  for (const name of [ 'pointerdown', 'mousedown' ])
    window.addEventListener(
      name,
      ({ isTrusted }) => {
        if (isTrusted) leaveNow();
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
    if (!(target instanceof HTMLIFrameElement)) endScreen();
  });
  // his press back into a screen that still runs is told to nobody but by this
  window.addEventListener('blur', () => {
    const { activeElement: frame } = document;
    if (!(frame instanceof HTMLIFrameElement)) return;
    if (frame.inert || frame !== used?.frame)
      takeBack(
        frame,
        field && performance.now() - field.at < TAKEN_MS ? field.on : undefined,
      );
    else giveKeysToScreen();
  });
  window.addEventListener(
    'keydown',
    (event) => {
      // Enter on a button is a click with no pointer before it
      if (event.isTrusted) {
        isPressHeld = false;
        if (canLeave(event)) leaveNow();
      }
      if (!held || isTyping(event.target)) return;
      if (event.isTrusted && (event.key === 'Tab' || event.key === 'Escape')) {
        held = undefined;

        return;
      }
      const now = performance.now();
      if (!held.isLive && now - held.at > REST_MS) {
        held = undefined;

        return;
      }
      // any key says that his hands do not rest yet
      held.at = now;
      if (goesOutOfScreen(letterOf(event)) || !canAnswer(event)) return;
      event.preventDefault();
      event.stopImmediatePropagation();
    },
    true,
  );
};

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
/** Enter, or a sign typed alone, and what changes a drawing: a browser's own ⌘R and an arrow answer nothing */
const canAnswer = (event: KeyboardEvent) => {
  const { ctrlKey, key, metaKey } = event;

  return (
    key === 'Enter' ||
    isKeyOf(event, 'remove') ||
    isKeyOf(event, 'nudge') ||
    (metaKey || ctrlKey
      ? isKeyOf(event, 'undo') || isKeyOf(event, 'redo')
      : key.length === 1)
  );
};
