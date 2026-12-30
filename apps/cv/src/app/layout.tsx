import { ViewTransition } from 'react';
import type { Metadata } from 'next';
import { ThemeProvider } from 'next-themes';
import localFont from 'next/font/local';

import { content } from '@/content';
import { DevBadge } from '@/parts/DevBadge';
import { TabIcon } from '@/parts/TabIcon';
import '@/theme/site.css';

const figtree = localFont({
  src:      '../theme/fonts/figtree.woff2',
  variable: '--font-figtree',
  weight:   '300 900',
});

export default function RootLayout(props: React.PropsWithChildren) {
  return (
    <html suppressHydrationWarning className = { figtree.variable } lang = 'en'>
      <body>
        <ThemeProvider enableSystem attribute = 'class'>
          { /* it starts the fade between two pages; `fade.css` says what fades and what stands still */ }
          <ViewTransition>{ props.children }</ViewTransition>
          <TabIcon />
        </ThemeProvider>
        <DevBadge />
      </body>
    </html>
  );
}

export const metadata: Metadata = {
  description:  content.summary,
  metadataBase: new URL(content.site),
  title:        {
    default:  `${ content.name }, ${ content.role }`,
    template: `%s, ${ content.name }`,
  },
  twitter: { card: 'summary_large_image' },
};
