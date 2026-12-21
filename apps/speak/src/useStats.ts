import { queryOptions, useQuery } from '@tanstack/react-query';

import { api } from '@/api.ts';

// the week, asked on load, every few seconds while the tab shows and when it comes back: a read as short as a word
// ends between two status polls, so no edge of `speaking` can be trusted to see it. the server sums the records again
// only when they changed
export const useStats = () => useQuery(statsOptions).data;

const STATS_POLL_MS = 5000;

const statsOptions = queryOptions({
  queryFn:              () => api.stats(),
  queryKey:             [ 'stats' ],
  refetchInterval:      STATS_POLL_MS,
  refetchOnWindowFocus: 'always',
  retry:                false,
  staleTime:            Number.POSITIVE_INFINITY,
});
