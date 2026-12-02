import { BuildBadge } from '@ui/kit/components/build-badge';

import { pillButtonClass } from '@/components/Header.tsx';

// pinned to the bottom: save and reset the draft, how many values wait to be saved, and the daemon's reason when it
// refused the last save, until the next edit; a box holding a number out of its range says so here and keeps save off.
// what happened otherwise is a toast
export const SaveBar = (props: SaveBarProps) => {
  const problem = props.out ?? props.refusal;
  return (
    <footer className='sticky bottom-3 z-30 mt-auto flex h-14 items-center gap-2 rounded-[28px] border border-pill-line bg-pill/95 px-3 text-pill-ink'>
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
        title={problem}>
        {problem ?? countOf(props.count)}
      </span>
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
  onReset: () => void;
  onSave: () => void;
  // a box's number out of its range, in words
  out?: string;
  refusal?: string;
}
