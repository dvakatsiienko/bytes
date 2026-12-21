import { cx } from 'cva';
import { BuildBadge } from '@ui/kit/components/build-badge';
import type { Metadata } from 'next';
import { Geist_Mono, Manrope } from 'next/font/google';

import { Browser } from '@/components/Browser';
import { ThemeProvider } from '@/components/service/ThemeProvider';

import '@/theme/init.css';

const fontManrope = Manrope({ subsets: [ 'latin' ], variable: '--font-manrope' });
const fontGeistMono = Geist_Mono({
  subsets:  [ 'latin' ],
  variable: '--font-geist-mono',
});

export default (props: React.PropsWithChildren) => {
  return (
    <html
      suppressHydrationWarning
      lang = 'en'
      className = { cx(
        fontManrope.variable,
        fontGeistMono.variable,
        'font-manrope',
        'bg-linear-to-tl from-gradient-layout-primary-1 to-gradient-layout-primary-2',
        'overflow-y-hidden print:overflow-visible',
      ) }>
      <body className = 'grid min-h-[100dvh]'>
        <ThemeProvider>
          <section
            className = { cx(
              '[--browser-height:90dvh]',
              'grid',
              'grid-rows-[5vh_var(--browser-height)_5vh]',
              'px-4 md:px-8',
              'place-items-center',
              //
            ) }>
            <Browser className = 'row-start-2 self-start'>
              { props.children }
            </Browser>
          </section>
        </ThemeProvider>
        <BuildBadge />
      </body>
    </html>
  );
};

export const metadata: Metadata = {
  description:
    'Dima Vakatsiienko CV, Dima Vakatsiienko, Vakatsiienko Dmytro Viktorovytch',
  title: 'Dima Vakatsiienko',
};
