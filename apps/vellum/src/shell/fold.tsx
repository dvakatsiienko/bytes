import type { MouseEvent } from 'react';
import { useEffect, useEffectEvent, useState } from 'react';
import { Button } from '@ui/kit/components/button';
import { PanelRightCloseIcon, PanelRightOpenIcon } from 'lucide-react';

import { hintOf, KeyCaps, useKeys } from '@/keys';
import { REFRAME_EVENT } from '@/nav';

/**
 * The panel put away with `p`, for what it stands beside alone; whatever he opens
 * in it next brings it back. With no `place` nothing of it is open, and it stays as it is.
 */
export const useFold = (
  place: string | undefined,
  startsFolded = false,
  /** Esc put it away, with whatever was open in it */
  onPutAway?: () => void,
) => {
  const [ foldedAt, setFoldedAt ] = useState(startsFolded ? '' : undefined);
  const isFolded = foldedAt !== undefined;
  if (isFolded && foldedAt !== (place ?? ''))
    setFoldedAt(place === undefined ? '' : undefined);
  const toggle = () => setFoldedAt(isFolded ? undefined : (place ?? ''));

  useKeys('panel', {
    does: {
      putAway: () => {
        toggle();
        onPutAway?.();
      },
      toggle,
    },
    is: { isAway: isFolded },
  });
  const unfold = () => setFoldedAt(undefined);
  const openAgain = useEffectEvent(() => {
    if (place !== undefined) unfold();
  });
  useEffect(() => {
    const reframe = () => openAgain();
    window.addEventListener(REFRAME_EVENT, reframe);

    return () => window.removeEventListener(REFRAME_EVENT, reframe);
  }, []);

  return { isFolded, toggle, unfold };
};

export const FoldButton = (props: { onFold: () => void }) => {
  return (
    <Button
      data-panel-fold
      aria-label = 'hide the panel'
      className = 'size-7 shrink-0 rounded-lg p-0'
      title = { `hide the panel (${ hintOf('panel') })` }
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
      data-panel-fold
      className = 'key h-9 rounded-xl px-3'
      title = { `show the panel (${ hintOf('panel') })` }
      variant = 'ghost'
      onClick = { (event) => pressFold(event, props.onUnfold) }>
      <PanelRightOpenIcon aria-hidden /> { props.children ?? 'panel' }
      { props.count > 0 ? (
        <span className = 'min-w-4.5 rounded-full bg-primary px-1.5 text-center text-xs/4.5 font-semibold text-primary-foreground tabular-nums'>
          { props.count }
          <span className = 'sr-only'> wait for you</span>
        </span>
      ) : null }
      <KeyCaps of = 'panel' />
    </Button>
  );
};

/** by keyboard the focus goes on to the button that undoes it; the pressed one is gone */
const pressFold = (event: MouseEvent, toggle: () => void) => {
  toggle();
  if (event.detail === 0)
    requestAnimationFrame(() =>
      document
        .querySelector<HTMLElement>('[data-panel-fold]')
        ?.focus({ preventScroll: true }),
    );
};
