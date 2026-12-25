import { useSyncExternalStore } from 'react';

import type { Theme } from '../../wire/index.ts';
import { createRemembered } from '@/remembered';

/** light or dark for the whole page: by his Mac, or as he set it. `index.html` reads the same text before the first paint */

const chosen = createRemembered('vellum');
const NAME = 'theme';

export const THEMES = [ 'by the Mac', 'light', 'dark' ] as const;
export type ThemeChoice = (typeof THEMES)[ number ];
const isTheme = (text: string): text is Theme =>
  text === 'light' || text === 'dark';

export const useThemeChoice = (): ThemeChoice => {
  const text = chosen.useText(NAME);

  return isTheme(text) ? text : 'by the Mac';
};
export const chooseTheme = (choice: ThemeChoice) =>
  chosen.remember(NAME, isTheme(choice) ? choice : '');

export const useTheme = (): Theme => {
  const choice = useThemeChoice();
  const ofMac = useSyncExternalStore(onMac, () =>
    darkQuery.matches ? 'dark' : 'light',
  );

  return choice === 'by the Mac' ? ofMac : choice;
};
const darkQuery = matchMedia('(prefers-color-scheme: dark)');
const onMac = (onChange: () => void) => {
  darkQuery.addEventListener('change', onChange);

  return () => darkQuery.removeEventListener('change', onChange);
};
