import { Button } from '@ui/kit/components/button';

import { endOffer, holdOffer, runOut, useOffers } from '@/undo/offers.ts';

/** one line for each thing he can still have back */
export const UndoLines = () => {
  const offerListJSX = useOffers().map(({ id, says, undo }) => {
    return (
      <li
        key = { id }
        className = 'well arrive flex items-center gap-2 rounded-2xl py-1.5 pr-1.5 pl-3.5 text-sm'>
        <span className = 'min-w-0 flex-1 truncate' title = { says }>
          { says }
        </span>
        <Button
          aria-label = { `undo: ${ says }` }
          className = 'key h-8 rounded-xl px-3'
          size = 'sm'
          variant = 'ghost'
          onBlur = { () => runOut(id) }
          onClick = { () => {
            endOffer(id);
            undo();
          } }
          onFocus = { () => holdOffer(id) }
          onPointerEnter = { () => holdOffer(id) }
          onPointerLeave = { () => runOut(id) }>
          undo
        </Button>
      </li>
    );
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
