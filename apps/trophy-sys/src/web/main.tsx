import { StrictMode } from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import { RouterProvider } from '@tanstack/react-router';
import { BuildBadge } from '@ui/kit/components/build-badge';
import { createRoot } from 'react-dom/client';

import { focusListen, queryClientCreate } from './hooks/queries.ts';
import { router } from './router.tsx';
import './theme.css';

const queryClient = queryClientCreate();
focusListen(window);

const root = document.querySelector('#root');
if (!root) throw new Error('#root missing');

createRoot(root).render(
  <StrictMode>
    <QueryClientProvider client = { queryClient }>
      <RouterProvider router = { router } />
    </QueryClientProvider>
    <BuildBadge />
  </StrictMode>,
);
