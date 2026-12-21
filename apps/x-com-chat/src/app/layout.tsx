import { ClerkProvider } from '@clerk/nextjs';
import { BuildBadge } from '@ui/kit/components/build-badge';
import { cn } from '@ui/kit/lib/utils';
import { preloadedQueryResult, preloadQuery } from 'convex/nextjs';
import type { Metadata, Viewport } from 'next';
import { Geist, Geist_Mono } from 'next/font/google';

import { AppSidebar } from '@/components/AppSidebar';
import { Header } from '@/components/Header';
import { ConvexClientProvider } from '@/components/service/ConvexClientProvider';
import { JotaiDevtools } from '@/components/service/JotaiDevtools';
import { ThemeProvider } from '@/components/service/ThemeProvider';
import { SidebarProvider, SidebarTrigger } from '@/components/ui/sidebar';

import { api } from '@/convex/_generated/api';
import '@/theme/init.css';

export default async function RootLayout(props: LayoutProps<'/'>) {
  const friendList = preloadedQueryResult(
    await preloadQuery(api.chat.getFriendList),
  );

  return (
    <ConvexClientProvider>
      <ClerkProvider>
        <html
          suppressHydrationWarning
          lang = 'en' // ? next-themes injects «style» prop on the client
          className = { cn(
            `${ geistFontSans.variable } ${ geistFontMono.variable } brand dark overscroll-none bg-background font-sans text-foreground`,
            'brand:bg-linear-to-tl brand:from-gradient-layout-primary-1 brand:to-gradient-layout-primary-2',
          ) }>
          { /* TODO migrate theme bg-gradient-layout */ }
          <body className = 'overscroll-none antialiased'>
            <ThemeProvider>
              <SidebarProvider>
                <AppSidebar />

                <section className = 'page-layout min-h-dvh'>
                  <Header friendList = { friendList }>
                    <SidebarTrigger
                      className = { cn(
                        'sticky top-2 size-13',
                        'rounded-tl-none rounded-bl-none xl:rounded-md',
                        'bg-sidebar',
                        'brand:bg-gradient-layout-secondary-2',
                        'hover:text-link-hover active:text-link-active',
                        'shadow-lg',
                      ) }
                    />
                  </Header>

                  { props.children }
                </section>
              </SidebarProvider>

              <JotaiDevtools open = { false } position = 'top-left' />
              <BuildBadge />
            </ThemeProvider>
          </body>
        </html>
      </ClerkProvider>
    </ConvexClientProvider>
  );
}

const geistFontSans = Geist({
  subsets:  [ 'latin' ],
  variable: '--font-geist-sans',
});

const geistFontMono = Geist_Mono({
  subsets:  [ 'latin' ],
  variable: '--font-geist-mono',
});

export const metadata: Metadata = {
  description: 'A chat with alien friends.',
  title:       {
    default:  '👽 X-COM Chat — Discover Boundaries of Unknown',
    template: '👽 X-COM Chat | %s',
  },
};

export const viewport: Viewport = {
  initialScale: 1,
  maximumScale: 1,
  userScalable: true,
  viewportFit:  'cover',
  width:        'device-width',
};
