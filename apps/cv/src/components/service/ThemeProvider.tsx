'use client';

import { ThemeProvider as NextThemeProvider } from 'next-themes';

export const ThemeProvider = (props: React.PropsWithChildren) => {
  return (
    <NextThemeProvider enableSystem attribute = 'class' defaultTheme = 'system'>
      { props.children }
    </NextThemeProvider>
  );
};
