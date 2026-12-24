'use client';

import { useTheme } from 'next-themes';

import { useIsMounted } from '@/lib/use-is-mounted';

import { Switch } from './Switch';

/** the system's theme on a first visit, then the visitor's own */
export const ThemeSwitch = () => {
  const { resolvedTheme, setTheme } = useTheme();
  // the server can't know the theme; the class on <html> draws the knob meanwhile
  const isMounted = useIsMounted();
  const isDark = isMounted && resolvedTheme === 'dark';

  return (
    <span className = 'inline-flex items-center gap-[10px] text-[15px] leading-none font-semibold text-quiet noscript:invisible'>
      <span className = 'text-ink dark:text-quiet phone:hidden'>Light</span>
      <Switch
        aria-keyshortcuts = 'T'
        aria-label = 'Dark theme'
        data-look = 'theme'
        isOn = { isDark }
        onFlip = { () => setTheme(isDark ? 'light' : 'dark') }>
        <span className = 'column:hidden'>T</span>
      </Switch>
      <span className = 'dark:text-ink phone:hidden'>Dark</span>
    </span>
  );
};
