'use client';

import { useTheme } from 'next-themes';

import { useIsMounted } from '@/lib/use-is-mounted';

/** the system's theme on a first visit, then the visitor's own */
export const ThemeSwitch = () => {
  const { resolvedTheme, setTheme } = useTheme();
  // the server can't know the theme; the class on <html> draws the knob meanwhile
  const isMounted = useIsMounted();
  const isDark = isMounted && resolvedTheme === 'dark';

  return (
    <span className = 'inline-flex items-center gap-[10px] text-[15px] leading-none font-semibold text-quiet noscript:invisible'>
      <span className = 'text-ink dark:text-quiet phone:hidden'>Light</span>
      <button
        aria-checked = { isDark }
        aria-keyshortcuts = 'T'
        aria-label = 'Dark theme'
        className = 'part-switch'
        data-look = 'theme'
        role = 'switch'
        type = 'button'
        onClick = { () => setTheme(isDark ? 'light' : 'dark') }>
        <span aria-hidden className = 'part-knob'>
          <span className = 'column:hidden'>T</span>
        </span>
      </button>
      <span className = 'dark:text-ink phone:hidden'>Dark</span>
    </span>
  );
};
