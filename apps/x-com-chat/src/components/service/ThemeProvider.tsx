import {
  ThemeProvider as NextThemeProvider,
  type ThemeProviderProps,
} from 'next-themes';

export function ThemeProvider({ children, ...props }: ThemeProviderProps) {
  return (
    <NextThemeProvider
      disableTransitionOnChange
      enableSystem
      attribute = 'class'
      defaultTheme = 'dark'
      themes = { [ 'light', 'dark', 'system' ] }
      { ...props }>
      { children }
    </NextThemeProvider>
  );
}
