import { useEffect, useEffectEvent } from 'react';
import { BuildBadge } from '@ui/kit/components/build-badge';

import { pillButtonClass } from '@/components/Header.tsx';
import { WeekFigures } from '@/components/WeekFigures.tsx';
import { WeekSheet } from '@/components/WeekSheet.tsx';

import type { Week } from '@/api.ts';

// pinned to the bottom: save and reset the draft, how many values wait to be saved, and the daemon's reason when it
// refused the last save, until the next edit; a box holding a number out of its range says so here and keeps save off.
// what happened otherwise is a toast. its right half is the week heard; a click on the strip grows the bar upward
// into the week, which folds back on «fold» and on escape
export const SaveBar = (props: SaveBarProps) => {
  const problem = props.out ?? props.refusal;
  const isOpen = props.isWeekOpen && props.week !== undefined;
  const fold = useEffectEvent(() => props.onWeek(false));
  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !event.defaultPrevented) fold();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen]);

  return (
    <footer
      className={`sticky bottom-3 z-30 mt-auto flex h-14 items-center gap-2 border border-pill-line px-3 text-pill-ink ${isOpen ? 'rounded-b-[28px] border-t-transparent bg-pill' : 'rounded-[28px] bg-pill/95'}`}>
      {isOpen && props.week && (
        <WeekSheet onFold={() => props.onWeek(false)} week={props.week} />
      )}
      <button
        className={savePillClass}
        disabled={props.count === 0 || props.out !== undefined}
        onClick={props.onSave}
        type='button'>
        save
      </button>
      <button
        className={pillButtonClass}
        disabled={props.count === 0}
        onClick={props.onReset}
        type='button'>
        reset
      </button>
      <span
        className={`min-w-0 select-text truncate px-2 text-sm ${problem ? 'font-semibold text-pill-bad' : 'text-pill-muted'}`}
        role='status'
        title={problem ?? countOf(props.count)}>
        {problem ?? countOf(props.count)}
      </span>
      {props.week && (
        <WeekFigures
          isOpen={isOpen}
          isStripAside={problem !== undefined}
          onOpen={() => props.onWeek(!isOpen)}
          week={props.week}
        />
      )}
      {/* biome-ignore lint/suspicious/noUndeclaredEnvVars: vite's own build flag, never read from the shell */}
      {import.meta.env.DEV && <BuildBadge placement='inline' />}
    </footer>
  );
};

/* Styles */
// its own classes, not pillButtonClass plus overrides: two bg utilities on one element resolve by stylesheet order
const savePillClass =
  'h-8 rounded-full border border-pill-accent bg-pill-accent px-3.5 text-sm font-semibold text-pill hover:brightness-110 disabled:opacity-50';

/* Helpers */
const countOf = (count: number) => {
  if (count === 0) return 'no changes';
  return count === 1 ? '1 change' : `${count} changes`;
};

/* Types */
interface SaveBarProps {
  count: number;
  isWeekOpen: boolean;
  onReset: () => void;
  onSave: () => void;
  onWeek: (isOpen: boolean) => void;
  // a box's number out of its range, in words
  out?: string;
  refusal?: string;
  // none until the admin answered: the bar never shows a made-up zero
  week?: Week;
}
