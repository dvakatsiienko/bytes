import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createRoot } from 'react-dom/client';
import { ErrorBoundary } from 'react-error-boundary';

import { listenForKeys } from '@/keys';
import { guardAnswers } from '@/nav';
import { guardDrops, sweepPictures } from '@/pictures';
import { devCrash } from '@/shell/dev-crash.ts';
import { NewBuild } from '@/shell/new-build';
import { Page } from '@/shell/page';
import { RootFallback } from '@/shell/section';
import { copyWholeLinks } from '@/words';
import '@/theme.css';

// kit themes by the .dark class; loupe follows the system, live
const darkQuery = matchMedia('(prefers-color-scheme: dark)');
const applyTheme = () =>
  document.documentElement.classList.toggle('dark', darkQuery.matches);
applyTheme();
darkQuery.addEventListener('change', applyTheme);

// a store that is blocked or gone has nothing to sweep
sweepPictures().catch(() => {});
guardDrops(window);
guardAnswers();
listenForKeys();
copyWholeLinks();

const RootCrash = () => {
  devCrash('root');

  return null;
};

const rootNode = document.querySelector('#root');
if (rootNode) {
  createRoot(rootNode, {
    onCaughtError: (error, info) =>
      console.error('loupe: a render failed', error, info.componentStack),
    onUncaughtError: (error, info) =>
      console.error(
        'loupe: a render failed outside every section',
        error,
        info.componentStack,
      ),
  }).render(
    <ErrorBoundary FallbackComponent = { RootFallback }>
      <QueryClientProvider client = { new QueryClient() }>
        <RootCrash />
        <Page />
        <NewBuild />
      </QueryClientProvider>
    </ErrorBoundary>,
  );
}
