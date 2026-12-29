import { useEffect, useRef, useState } from 'react';

import { useKeys } from '@/keys';
import { MOVED_EVENT } from '@/screen';

/**
 * The line and the outline that tie an open comment to its spot. He turns them off and on; left on, they rest once the
 * view stood still a while, so nothing lies over what he looks at, and a move shows them again. The next comment has its own.
 */
export const useTie = (comment: number | undefined) => {
  const [ offFor, setOffFor ] = useState<number | undefined>();
  if (offFor !== undefined && offFor !== comment) setOffFor(undefined);
  const isOn = comment !== undefined && offFor !== comment;

  const rootRef = useRef<HTMLElement>(null);
  useEffect(() => {
    const root = rootRef.current;
    if (!root || !isOn) return;
    let rests: ReturnType<typeof setTimeout> | undefined;
    // it is written by hand: a drag moves the view in every frame, and no part of the page has to be drawn for it
    const show = () => {
      delete root.dataset.rests;
      clearTimeout(rests);
      rests = setTimeout(() => {
        root.dataset.rests = '';
      }, REST_MS);
    };
    show();
    window.addEventListener(MOVED_EVENT, show);

    return () => {
      clearTimeout(rests);
      delete root.dataset.rests;
      window.removeEventListener(MOVED_EVENT, show);
    };
  }, [ comment, isOn ]);

  useKeys('tie', {
    does: { hide: () => setOffFor(comment) },
    is:   { isOn },
  });

  return {
    isOn,
    rootRef,
    toggle: () => {
      // it rests, so he sees none: the press asks for it
      if (isOn && rootRef.current?.dataset.rests !== undefined)
        window.dispatchEvent(new Event(MOVED_EVENT));
      else setOffFor(isOn ? comment : undefined);
    },
  };
};

const REST_MS = 5000;
