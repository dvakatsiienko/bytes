import { useLayoutEffect, useRef } from 'react';

import type { KeyPart, KeyParts, Now, Press } from '@/keys/who-takes.ts';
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
  /** the key that moved a part last, until it goes down anew */
  let nudging: string | undefined;
  window.addEventListener(
    'keydown',
    (event) => {
      if (nudging === event.code && !event.repeat) nudging = undefined;
      // ⌥ was let go of first: what goes on is the end of that press, and no key of its own
      if (nudging === event.code && !event.altKey) {
        event.preventDefault();
        event.stopPropagation();

        return;
      }
      const now = Object.fromEntries(
        [ ...parts ].map(([ name, read ]) => [ name, read().is ]),
      ) as Now;
      const act = actOf(pressOf(event), now);
      if (!act) return;
      event.preventDefault();
      // it was for this one, and for nothing under it
      event.stopPropagation();
      const [ part, does, ...given ] = act;
      if (does === 'nudge') nudging = event.code;
      const acts = parts.get(part)?.().does as
        | Record<string, (...given: unknown[]) => void>
        | undefined;
      acts?.[ does ]?.(...given);
    },
    true,
  );
};

/** what a key press is, for whoever asks: the letter whatever his layout, and what had the focus */
const pressOf = (event: KeyboardEvent): Press => ({
  hasAlt:      event.altKey,
  hasCommand:  event.metaKey || event.ctrlKey,
  hasShift:    event.shiftKey,
  isAgain:     event.repeat,
  isUnderHint: document.querySelector('[data-slot=tooltip-content]') !== null,
  key:         letterOf(event),
  on:          placeOf(event.target),
});
const placeOf = (target: EventTarget | null): Press[ 'on' ] => {
  if (!(target instanceof Element)) return 'page';
  // the keys of the page are not for what lies under it
  if (target.closest('[role=dialog]')) return 'dialog';
  if (isTyping(target)) return 'line';

  return target.closest('a, button') ? 'button' : 'page';
};
