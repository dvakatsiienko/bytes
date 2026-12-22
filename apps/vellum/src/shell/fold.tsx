import type { MouseEvent } from 'react';
import { useEffect, useEffectEvent, useState } from 'react';
import { Button } from '@ui/kit/components/button';
import { Kbd } from '@ui/kit/components/kbd';
import { PanelRightCloseIcon, PanelRightOpenIcon } from 'lucide-react';

import { isTyping, letterOf, REFRAME_EVENT } from '@/nav';

/** the panel put away with `p`, for the boards alone; whatever he opens next brings it back */
export const useFold = (place: string) => {
  const [ foldedAt, setFoldedAt ] = useState<string | undefined>();
  if (foldedAt !== undefined && foldedAt !== place) setFoldedAt(undefined);
  const isFolded = foldedAt === place;
  const toggle = () => setFoldedAt(isFolded ? undefined : place);

  const handleKey = useEffectEvent((event: KeyboardEvent) => {
    if (
      event.repeat ||
      event.metaKey ||
      event.ctrlKey ||
      event.altKey ||
      isTyping(event.target)
    )
      return;
    const letter = letterOf(event);
    // the list steps nowhere unseen: with the panel away its keys show it first
    if (letter === 'p' || (isFolded && (letter === 'j' || letter === 'k')))
      toggle();
  });
  useEffect(() => {
    const unfold = () => setFoldedAt(undefined);
    window.addEventListener('keydown', handleKey);
    window.addEventListener(REFRAME_EVENT, unfold);

    return () => {
      window.removeEventListener('keydown', handleKey);
      window.removeEventListener(REFRAME_EVENT, unfold);
    };
  }, []);

  return { isFolded, toggle };
};

export const FoldButton = (props: { onFold: () => void }) => {
  return (
    <Button
      data-fold
      aria-label = 'hide the panel'
      className = 'size-7 shrink-0 rounded-lg p-0'
      title = 'hide the panel (p)'
      variant = 'ghost'
      onClick = { (event) => pressFold(event, props.onFold) }>
      <PanelRightCloseIcon aria-hidden />
    </Button>
  );
};

/** in the panel's place: the way back to it, and how much waits in there */
export const UnfoldButton = (props: {
  count:    number;
  onUnfold: () => void;
}) => {
  return (
    <Button
      data-fold
      className = 'key h-9 rounded-xl px-3'
      title = 'show the panel (p)'
      variant = 'ghost'
      onClick = { (event) => pressFold(event, props.onUnfold) }>
      <PanelRightOpenIcon aria-hidden /> panel
      { props.count > 0 ? (
        <span className = 'min-w-4.5 rounded-full bg-primary px-1.5 text-center text-xs/4.5 font-semibold text-primary-foreground tabular-nums'>
          { props.count }
          <span className = 'sr-only'> wait for you</span>
        </span>
      ) : null }
      <Kbd>p</Kbd>
    </Button>
  );
};

/** by keyboard the focus goes on to the button that undoes it; the pressed one is gone */
const pressFold = (event: MouseEvent, toggle: () => void) => {
  toggle();
  if (event.detail === 0)
    requestAnimationFrame(() =>
      document.querySelector<HTMLElement>('[data-fold]')?.focus(),
    );
};
