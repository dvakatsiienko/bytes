import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  createMemoryHistory,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router';
import { vi } from 'vitest';
import { render } from 'vitest-browser-react';

import { router } from './router.tsx';
import './theme.css';

/** What each api path answers, a `Response` for a status of its own. A path with no entry fails like a bad minute. */
export type Answers = Record<string, () => unknown>;

const quietClient = () =>
  new QueryClient({
    defaultOptions: { queries: { refetchInterval: false, retry: false } },
  });

/** The whole app on one route, over a fake api: no server, and with no client given no retry and no poll. */
export const appRender = (
  path: string,
  answers: Answers,
  client = quietClient(),
) => {
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    const key = `${ init?.method ?? 'GET' } ${ url.replace('/api', '') }`;
    const answer = answers[ key ];
    if (!answer) return Response.json({ error: 'psn is out' }, { status: 500 });

    const body = await answer();

    return body instanceof Response ? body : Response.json(body);
  });

  const history = createMemoryHistory({ initialEntries: [ path ] });

  render(
    <QueryClientProvider client = { client }>
      <RouterProvider
        router = { createRouter({
          history,
          routeTree: router.routeTree,
        }) }
      />
    </QueryClientProvider>,
  );

  return { client, history };
};
