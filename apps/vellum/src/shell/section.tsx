import type { ReactNode } from 'react';
import { Button } from '@ui/kit/components/button';
import { RotateCcwIcon, SearchXIcon } from 'lucide-react';
import type { FallbackProps } from 'react-error-boundary';
import { ErrorBoundary } from 'react-error-boundary';

import { usePath } from '@/nav';
import { devCrash, isDev } from '@/shell/dev-crash.ts';

/** one region that fails alone: its fallback keeps the region's box, the other region keeps working */
export const Section = (props: SectionProps) => {
  return (
    <ErrorBoundary
      // a new ask or screen in the path clears the error by itself
      resetKeys = { [ usePath() ] }
      // fallbackRender is react-error-boundary's render prop: the boundary calls it as a function and it needs this section's name, so it is not a component with state
      // oxlint-disable-next-line react/no-unstable-nested-components
      fallbackRender = { (fallback) => {
        return <SectionFallback { ...fallback } what = { sections[ props.name ] } />;
      } }>
      <DevCrash section = { props.name } />
      { props.children }
    </ErrorBoundary>
  );
};

/** the last net, when a render fails outside both sections */
export const RootFallback = (props: FallbackProps) => {
  return (
    <main className = 'lens-desk grid h-dvh place-items-center p-6'>
      <div
        className = 'slab flex max-w-lg flex-col gap-3 rounded-3xl p-7'
        role = 'alert'>
        <h1 className = 'text-xl font-semibold'>vellum stopped drawing</h1>
        <p className = 'font-mono text-xs text-muted-foreground select-all'>
          { errorText(props.error) }
        </p>
        <Button
          className = 'self-start'
          size = 'sm'
          variant = 'outline'
          onClick = { () => location.reload() }>
          reload vellum
        </Button>
      </div>
    </main>
  );
};

export const errorText = (error: unknown) =>
  error instanceof Error ? error.message : String(error);

const SectionFallback = (props: SectionFallbackProps) => {
  return (
    <div
      className = 'flex h-full min-h-40 w-full flex-col items-center justify-center gap-3 overflow-auto bg-desk p-6 text-center'
      role = 'alert'>
      <span className = 'grid size-10 place-items-center rounded-full bg-muted text-muted-foreground'>
        <SearchXIcon aria-hidden className = 'size-5' />
      </span>
      <div className = 'flex flex-col gap-1'>
        <p className = 'text-base font-semibold'>{ props.what } stopped drawing</p>
        <p className = 'text-sm text-muted-foreground'>
          the rest of vellum still works
        </p>
      </div>
      <Button size = 'sm' variant = 'outline' onClick = { props.resetErrorBoundary }>
        <RotateCcwIcon /> try again
      </Button>
      { isDev ? (
        <details className = 'w-full max-w-md text-left text-muted-foreground'>
          <summary className = 'cursor-pointer text-center text-sm'>
            what broke
          </summary>
          <pre className = 'mt-2 max-h-40 overflow-auto rounded-lg bg-muted p-3 font-mono text-xs whitespace-pre-wrap text-foreground select-all'>
            { errorText(props.error) }
          </pre>
        </details>
      ) : null }
    </div>
  );
};

const DevCrash = (props: { section: SectionName }) => {
  devCrash(props.section);

  return null;
};

const sections = {
  comments: 'the comments',
  drawing:  'the drawing',
  panel:    'the ask panel',
  surface:  'the screens',
} as const;

type SectionName = keyof typeof sections;

interface SectionProps {
  children: ReactNode;
  name:     SectionName;
}

interface SectionFallbackProps extends FallbackProps {
  what: string;
}
