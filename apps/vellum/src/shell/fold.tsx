import type { MouseEvent } from 'react';
import { useEffect, useEffectEvent, useState } from 'react';
import { Button } from '@ui/kit/components/button';
import { Kbd } from '@ui/kit/components/kbd';
import { PanelRightCloseIcon, PanelRightOpenIcon } from 'lucide-react';

import { isTyping, letterOf, REFRAME_EVENT } from '@/nav';

/**
 * The panel put away with `p`, for what it stands beside alone; whatever he opens
 * in it next brings it back. With no `place` nothing of it is open, and it stays as it is.
 */
export const useFold = (place: string | undefined, startsFolded = false) => {
  const [ foldedAt, setFoldedAt ] = useState(startsFolded ? '' : undefined);
  const isFolded = foldedAt !== undefined;
  if (isFolded && foldedAt !== (place ?? ''))
    setFoldedAt(place === undefined ? '' : undefined);
  const toggle = () => setFoldedAt(isFolded ? undefined : (place ?? ''));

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
  const unfold = () => setFoldedAt(undefined);
  const openAgain = useEffectEvent(() => {
    if (place !== undefined) unfold();
  });
  useEffect(() => {
    const reframe = () => openAgain();
    window.addEventListener('keydown', handleKey);
    window.addEventListener(REFRAME_EVENT, reframe);

    return () => {
      window.removeEventListener('keydown', handleKey);
      window.removeEventListener(REFRAME_EVENT, reframe);
    };
  }, []);

  return { isFolded, toggle, unfold };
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
  /** what the panel is called here */
  children?: string;
  count:     number;
  onUnfold:  () => void;
}) => {
  return (
    <Button
      data-fold
      className = 'key h-9 rounded-xl px-3'
      title = 'show the panel (p)'
      variant = 'ghost'
      onClick = { (event) => pressFold(event, props.onUnfold) }>
      <PanelRightOpenIcon aria-hidden /> { props.children ?? 'panel' }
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
