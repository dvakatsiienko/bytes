import { queryOptions, useQuery, useQueryClient } from '@tanstack/react-query';

import type { CanvasEntry, CanvasView } from '../../wire/index.ts';
import { canvasApi, canvasHome } from '../../wire/index.ts';
import { nextLapse } from '@/clock';
import {
  api,
  HIDDEN_MS,
  homeKey,
  isMissing,
  isUnreachable,
  useFollow,
} from '@/http';

const canvasOptions = (name: string) =>
  queryOptions({
    // the server is this mac: a dropped wifi changes nothing
    networkMode:                 'always',
    queryFn:                     () => api<CanvasView>(canvasApi(name)),
    queryKey:                    homeKey(canvasHome(name)),
    refetchIntervalInBackground: true,
    retry:                       (count, error) =>
      count < 1 && !isMissing(error) && !isUnreachable(error),
  });

/** a canvas, read again whenever its file changes, comes or goes; the last good one stays while it cannot be read */
export const useCanvas = (name: string) => {
  const queryClient = useQueryClient();
  const { queryKey } = canvasOptions(name);
  const isHidden = useFollow(canvasApi(name, 'events'), () =>
    queryClient.invalidateQueries({ queryKey }),
  );

  return useQuery({
    ...canvasOptions(name),
    refetchInterval: ({ state }) =>
      isHidden ? HIDDEN_MS : nextLapse(state.data?.comments ?? []),
  });
};

const canvasesOptions = queryOptions({
  networkMode: 'always',
  queryFn:     () => api<CanvasEntry[]>('/api/canvases'),
  queryKey:    [ 'canvases' ],
});

/** the canvases of all repos, by name */
export const useCanvases = () => useQuery(canvasesOptions);
