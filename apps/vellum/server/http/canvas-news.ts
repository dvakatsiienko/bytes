import type { ServerResponse } from 'node:http';

import { openStream, tellAll } from './stream.ts';
import { watchCanvases } from './watch-canvases.ts';

/**
 * The pages that listen to a canvas, by its name: a page stays on one whose file
 * went with a branch, and hears when it is back. Nothing is watched before the
 * first page listens.
 */
export const openCanvasNews = (repos: readonly string[]) => {
  const pages = new Map<string, Set<ServerResponse>>();
  let stop: (() => void) | undefined;
  const tell = (name: string | undefined) => {
    for (const [ canvas, listeners ] of pages)
      if (name === undefined || name === canvas) tellAll(listeners);
  };

  return {
    listen: (name: string, res: ServerResponse) => {
      stop ??= watchCanvases(repos, tell);
      const listeners = pages.get(name) ?? new Set();
      pages.set(name, listeners);
      openStream(listeners, res);
    },
    stop: () => {
      stop?.();

      for (const listeners of pages.values())
        for (const listener of listeners) listener.end();
    },
  };
};
