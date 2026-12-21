import { useState } from 'react';

export const ThemeScope = (props: ThemeScopeProps) => {
  const [ mode, setMode ] = useState<'dark' | 'light'>(
    props.initialMode ?? 'dark',
  );

  return (
    <div
      className = 'rounded-xl px-6 py-8 transition-colors'
      data-mode = { mode }
      data-proto-theme = { props.theme ?? 'memory-viz' }>
      <div className = 'mb-6 flex justify-end'>
        <button
          className = 'rounded-full border px-3 py-1 font-mono text-[0.65rem] tracking-widest text-muted-foreground uppercase hover:text-foreground'
          type = 'button'
          onClick = { () => {
            setMode(mode === 'dark' ? 'light' : 'dark');
          } }>
          { mode === 'dark' ? '☾ dark' : '☀ light' }
        </button>
      </div>
      { props.children }
    </div>
  );
};

interface ThemeScopeProps {
  children:     React.ReactNode;
  initialMode?: 'dark' | 'light';
  theme?:       string;
}
