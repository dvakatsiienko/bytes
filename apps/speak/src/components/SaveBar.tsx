import { useEffect, useEffectEvent, useRef } from 'react';
import { BuildBadge } from '@ui/kit/components/build-badge';
import { ErrorBoundary, type FallbackProps } from 'react-error-boundary';

import { pillButtonClass } from '@/components/Header.tsx';
import { WeekFigures } from '@/components/WeekFigures.tsx';
import { WeekSheet } from '@/components/WeekSheet.tsx';

import type { Week } from '@/api.ts';

// pinned to the bottom: save and reset the draft, «unsaved» while a value waits to be saved, and the daemon's reason when it
// refused the last save, until the next edit; a box holding a number out of its range says so here and keeps save off.
// what happened otherwise is a toast. its right half is the week heard; a click on the strip grows the bar upward
// into the week, which folds back on «fold» and on escape
export const SaveBar = (props: SaveBarProps) => {
  const problem = props.out ?? props.refusal;
  const isOpen = props.isWeekOpen && props.week !== undefined;
  const footer = useRef<HTMLElement>(null);
  // focus goes back to the strip, so the next tab does not start over at the page's top
  const fold = () => {
    props.onWeek(false);
    footer.current?.querySelector<HTMLElement>('[data-week-strip]')?.focus();
  };
  const handleEscape = useEffectEvent((event: KeyboardEvent) => {
    // an escape typed in a field on the page is that field's own
    const isOurs =
      event.target === document.body ||
      (event.target instanceof Node && footer.current?.contains(event.target));
    if (event.key === 'Escape' && !event.defaultPrevented && isOurs) fold();
  });
  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (event: KeyboardEvent) => handleEscape(event);
    window.addEventListener('keydown', handleKey);

    return () => window.removeEventListener('keydown', handleKey);
  }, [ isOpen ]);

  return (
    <footer
      ref = { footer }
      className = { `relative z-30 flex h-14 items-center gap-2 border border-pill-line px-3 text-pill-ink ${ isOpen ? 'rounded-b-[28px] border-t-transparent bg-pill' : 'rounded-[28px] bg-pill/95 has-data-popup-open:bg-pill' }` }>
      <button
        className = { savePillClass }
        disabled = { props.count === 0 || props.out !== undefined }
        type = 'button'
        onClick = { props.onSave }>
        save
      </button>
      <button
        className = { pillButtonClass }
        disabled = { props.count === 0 }
        type = 'button'
        onClick = { props.onReset }>
        reset
      </button>
      <output
        className = { `min-w-0 truncate px-2 text-sm select-text ${ messageClass(problem, props.count) }` }
        title = { problem ?? unsavedOf(props.count) }>
        { problem ?? unsavedOf(props.count) }
      </output>
      { props.week && (
        // the week alone stops on a throw (a page newer than its server); save and reset keep working
        <ErrorBoundary
          FallbackComponent = { WeekFallback }
          resetKeys = { [ props.week ] }
          onError = { () => props.onWeek(false) }>
          <WeekFigures
            isOpen = { isOpen }
            isStripAside = { problem !== undefined }
            isTold = { problem !== undefined || props.count > 0 }
            week = { props.week }
            onOpen = { () => props.onWeek(!isOpen) }
          />
          { isOpen && <WeekSheet week = { props.week } onFold = { fold } /> }
        </ErrorBoundary>
      ) }
      { import.meta.env.DEV && <BuildBadge placement = 'inline' /> }
    </footer>
  );
};

// its own classes, not pillButtonClass plus overrides: two bg utilities on one element resolve by stylesheet order
const savePillClass =
  'h-8 rounded-full border border-pill-accent bg-pill-accent px-3.5 text-sm font-semibold text-pill hover:brightness-110 disabled:opacity-50';

const WeekFallback = (props: FallbackProps) => {
  return (
    <span className = 'ml-auto flex shrink-0 items-center gap-2 text-sm text-pill-muted'>
      the week stopped drawing
      <button
        className = { pillButtonClass }
        type = 'button'
        onClick = { props.resetErrorBoundary }>
        retry
      </button>
    </span>
  );
};

const unsavedOf = (count: number) => {
  if (count === 0) return 'no changes';

  return count === 1 ? 'unsaved' : `${ count } unsaved`;
};

// a phone has no room for «no changes» beside the week, and the dim save says it
const messageClass = (problem: string | undefined, count: number) => {
  if (problem) return 'font-semibold text-pill-bad';

  return count > 0
    ? 'font-semibold text-pill-ink'
    : 'text-pill-muted max-[600px]:hidden';
};

interface SaveBarProps {
  count:      number;
  isWeekOpen: boolean;
  onReset:    () => void;
  onSave:     () => void;
  onWeek:     (isOpen: boolean) => void;
  // a box's number out of its range, in words
  out?:       string | undefined;
  refusal?:   string | undefined;
  // none until the admin answered: the bar never shows a made-up zero
  week?:      Week | undefined;
}
