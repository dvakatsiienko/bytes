import { useEffect, useLayoutEffect, useRef } from 'react';
import { Button } from '@ui/kit/components/button';
import { cn } from 'cn';

import type { Offer } from '@/undo/offers.ts';
import { endOffer, holdOffer, runOut, useOffers } from '@/undo/offers.ts';
import { plainWords } from '@/words';

/** one line for each thing he can still have back */
export const UndoLines = () => {
  const offerListJSX = useOffers().map((offer) => {
    return <UndoLine key = { offer.id } offer = { offer } />;
  });

  // it stands empty too, or a screen reader would not hear the first line in it
  return (
    <ul
      data-undo
      aria-live = 'polite'
      className = 'mx-2 mb-2 flex shrink-0 flex-col gap-1.5 empty:hidden'>
      { offerListJSX }
    </ul>
  );
};

const UndoLine = (props: { offer: Offer }) => {
  const { focusAfter, id, says, undo } = props.offer;
  const buttonRef = useRef<HTMLButtonElement>(null);
  // taken away under his pointer, it says nothing of having been left
  useEffect(() => () => runOut(id), [ id ]);
  // a layout effect ends while the button is still on the page, so it can tell where his focus is
  useLayoutEffect(() => {
    const button = buttonRef.current;
    if (!focusAfter || !button) return;
    button.focus({ preventScroll: true });

    return () => {
      if (document.activeElement === button) focusAfter();
    };
  }, [ focusAfter ]);

  return (
    <li className = 'well arrive flex items-center gap-2 rounded-2xl py-1.5 pr-1.5 pl-3.5 text-sm'>
      <span
        className = { cn('min-w-0 flex-1', undo ? 'truncate' : 'wrap-anywhere') }
        title = { says }>
        { plainWords(says) }
      </span>
      <Button
        ref = { buttonRef }
        className = 'key h-8 rounded-xl px-3'
        size = 'sm'
        variant = 'ghost'
        aria-label = {
          undo ? `undo: ${ plainWords(says) }` : `ok: ${ plainWords(says) }`
        }
        onBlur = { () => runOut(id) }
        onClick = { () => {
          endOffer(id);
          undo?.();
        } }
        onFocus = { () => {
          // it was put here, he did not come: the line runs out as any other
          if (!focusAfter) holdOffer(id);
        } }
        onPointerEnter = { () => holdOffer(id) }
        onPointerLeave = { () => runOut(id) }>
        { undo ? 'undo' : 'ok' }
      </Button>
    </li>
  );
};
