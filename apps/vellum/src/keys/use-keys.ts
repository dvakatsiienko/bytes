import { useLayoutEffect, useRef } from 'react';

import type { Act, KeyPart, KeyParts, Now, Press } from '@/keys/who-takes.ts';
import { actOf } from '@/keys/who-takes.ts';
import { isTyping, letterOf } from '@/nav';

/** the parts of the page that take keys, while they are on it */
const parts = new Map<KeyPart, () => KeyParts[ KeyPart ]>();

/** this part takes keys: how it stands, and what it does; who has which key is `actOf`'s to say */
export const useKeys = <Name extends KeyPart>(
  name: Name,
  part: KeyParts[ Name ],
) => {
  const partRef = useRef(part);
  useLayoutEffect(() => {
    partRef.current = part;
  });
  useLayoutEffect(() => {
    const read = () => partRef.current;
    parts.set(name, read);

    return () => {
      // the next page's may be there already
      if (parts.get(name) === read) parts.delete(name);
    };
  }, [ name ]);
};

/** the one listener for them all, right after the guard's */
export const listenForKeys = () => {
  /** the key that moved a part last, or made it larger, until it goes down anew */
  let moving: { code: string; does: string | undefined } | undefined;
  window.addEventListener(
    'keydown',
    (event) => {
      const now = Object.fromEntries(
        [ ...parts ].map(([ name, read ]) => [ name, read().is ]),
      ) as Now;
      const act = actOf(pressOf(event), now);
      if (moving?.code === event.code && !event.repeat) moving = undefined;
      // ⌥ or ⇧ was let go of first: what goes on is the end of that press, and no key of its own
      if (moving?.code === event.code && nameOf(act) !== moving.does) {
        event.preventDefault();
        event.stopPropagation();

        return;
      }
      if (!act) return;
      if (!GOES_ON.has(act[ 1 ])) event.preventDefault();
      // it was for this one, and for nothing under it
      event.stopPropagation();
      const [ part, does, ...given ] = act;
      if (GOES_FARTHER.has(does))
        moving = { code: event.code, does: nameOf(act) };
      const acts = parts.get(part)?.().does as
        | Record<string, (...given: unknown[]) => void>
        | undefined;
      acts?.[ does ]?.(...given);
    },
    true,
  );
};

/** the browser goes on with these: what is copied travels with its own clipboard, so words copied since are never taken for parts */
const GOES_ON: ReadonlySet<string> = new Set([ 'copy', 'cut', 'paste' ]);
/** held down, these go on: a part or an end that moves */
const GOES_FARTHER: ReadonlySet<string> = new Set([
  'moveEnd',
  'nudge',
  'stretch',
]);
/** an end is moved in three ways, and each is another key */
const nameOf = (act: Act | undefined) =>
  act?.[ 1 ] === 'moveEnd' ? `moveEnd ${ act[ 2 ] }` : act?.[ 1 ];

/** what a key press is, for whoever asks: the letter whatever his layout, and what had the focus */
const pressOf = (event: KeyboardEvent): Press => ({
  hasAlt:       event.altKey,
  hasCommand:   event.metaKey || event.ctrlKey,
  hasSelection: getSelection()?.isCollapsed === false,
  hasShift:     event.shiftKey,
  isAgain:      event.repeat,
  isInDrawing:
    event.target instanceof Element &&
    event.target.closest('[data-drawing]') !== null,
  isInList:
    event.target instanceof Element &&
    event.target.closest('[data-list]') !== null,
  isUnderHint: document.querySelector('[data-slot=tooltip-content]') !== null,
  key:         letterOf(event),
  on:          placeOf(event.target),
});
const placeOf = (target: EventTarget | null): Press[ 'on' ] => {
  if (!(target instanceof Element)) return 'page';
  // the keys of the page are not for what lies under it
  if (target.closest('[role=dialog]')) return 'dialog';
  if (isTyping(target)) return 'line';

  if (target.closest('[data-panel]')) return 'panel';

  return target.closest('a, button, [role=switch]') ? 'button' : 'page';
};
