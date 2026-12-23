import { queryOptions, useQuery, useQueryClient } from '@tanstack/react-query';

import type {
  BoardOnCanvas,
  CanvasEntry,
  CanvasView,
  Theme,
} from '../../wire/index.ts';
import { canvasApi, canvasHome } from '../../wire/index.ts';
import { nextLapse } from '@/clock';
import {
  api,
  HIDDEN_MS,
  homeKey,
  isMissing,
  isUnreachable,
  post,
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

const boardsOptions = (name: string) =>
  queryOptions({
    networkMode: 'always',
    queryFn:     () =>
      api<Record<string, BoardOnCanvas>>(canvasApi(name, 'boards')),
    // under the drawing's own key, so it is read again with it
    queryKey: [ ...homeKey(canvasHome(name)), 'boards' ],
  });

/** the design boards of a drawing, by the id of the part */
export const useBoards = (name: string, hasAny: boolean) =>
  useQuery({ ...boardsOptions(name), enabled: hasAny }).data;

/** he sees these boards now: the server takes their pictures, and hears it again while he looks */
export const tellInView = (
  name: string,
  ids: readonly string[],
  theme: Theme,
) =>
  post(canvasApi(name, 'boards/in-view'), { ids, theme }).catch(() => {
    // a server that is away is said elsewhere, and this is told again soon
  });

const canvasesOptions = queryOptions({
  networkMode: 'always',
  queryFn:     () => api<CanvasEntry[]>('/api/canvases'),
  queryKey:    [ 'canvases' ],
});

/** the canvases of all repos, by name */
export const useCanvases = () => useQuery(canvasesOptions);
