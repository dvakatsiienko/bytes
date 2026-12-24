'use client';

import { useTheme } from 'next-themes';

import { useIsMounted } from '@/lib/use-is-mounted';

/** the tab's icon goes by the theme the visitor picked; until the page wakes, `icon.svg` goes by the system's */
export const TabIcon = () => {
  const { resolvedTheme } = useTheme();
  const isMounted = useIsMounted();
  const glass = resolvedTheme === 'dark' ? 'light' : 'dark';
  const href = isMounted ? `/icon-${ glass }-glass.svg` : '/icon.svg';

  return <link href = { href } rel = 'icon' sizes = 'any' type = 'image/svg+xml' />;
};
