import { BuildBadge } from '@ui/kit/components/build-badge';

import { pillButtonClass } from '@/components/Header.tsx';

// pinned to the bottom: save and reset the draft, and the line that says what happened
export const SaveBar = (props: SaveBarProps) => {
  return (
    <div className='sticky bottom-3 z-30 mx-auto max-w-[1280px] px-4'>
      <footer className='flex flex-wrap items-center gap-2 rounded-[22px] border border-pill-line bg-pill/95 p-2 text-pill-ink shadow-lg'>
        <button
          className={savePillClass}
          disabled={!props.isDirty}
          onClick={props.onSave}
          type='button'>
          save
        </button>
        <button
          className={pillButtonClass}
          disabled={!props.isDirty}
          onClick={props.onReset}
          type='button'>
          reset
        </button>
        <span
          className={`select-text px-2 text-sm ${props.message.kind ? messageColour[props.message.kind] : 'text-pill-muted'}`}
          role='status'>
          {props.message.text}
        </span>
        {/* biome-ignore lint/suspicious/noUndeclaredEnvVars: vite's own build flag, never read from the shell */}
        {import.meta.env.DEV && <BuildBadge placement='inline' />}
      </footer>
    </div>
  );
};

/* Styles */
// its own classes, not pillButtonClass plus overrides: two bg utilities on one element resolve by stylesheet order
const savePillClass =
  'h-8 rounded-full border border-pill-accent bg-pill-accent px-3.5 text-sm font-semibold text-pill hover:brightness-110 disabled:opacity-50';

const messageColour = {
  error: 'text-pill-bad',
  ok: 'text-pill-ok',
} as const;

/* Types */
export interface Message {
  kind?: keyof typeof messageColour;
  text: string;
}
interface SaveBarProps {
  isDirty: boolean;
  message: Message;
  onReset: () => void;
  onSave: () => void;
}
