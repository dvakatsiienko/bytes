import type { ServerResponse } from 'node:http';

import { openStream, SETTLE_MS, tellAll, whoListens } from './stream.ts';
import { watchBlueprints } from './watch-blueprints.ts';

/**
 * The pages that listen to a blueprint, by its name: a page stays on one whose file
 * went with a branch, and hears when it is back. Nothing is watched before the
 * first page listens.
 */
export const openBlueprintNews = (repos: readonly string[]) => {
  const pages = new Map<string, Set<ServerResponse>>();
  /** each with the drawing it means, by its id: the name may go to another one meanwhile */
  const waits = new Map<string, Map<ServerResponse, string | undefined>>();
  const started = Date.now();
  let stop: (() => void) | undefined;
  const tell = (name: string | undefined) => {
    for (const [ blueprint, listeners ] of pages)
      if (name === undefined || name === blueprint) tellAll(listeners);
  };

  return {
    /** a page, or the `wait` of an agent */
    listen: (
      name: string,
      res: ServerResponse,
      wait?: { storeId: string | undefined },
    ) => {
      if (!stop) {
        stop = watchBlueprints(repos, tell);
        // a page that asked too early hears who listens after all
        setTimeout(
          () => tell(undefined),
          Math.max(0, started + SETTLE_MS - Date.now()),
        ).unref();
      }
      const listeners = pages.get(name) ?? new Set();
      pages.set(name, listeners);
      openStream(listeners, res);
      if (!wait) return;
      const own = waits.get(name) ?? new Map();
      waits.set(name, own);
      own.set(res, wait.storeId);
      tell(name);
      res.on('close', () => {
        own.delete(res);
        tell(name);
      });
    },
    listens: (name: string, storeId: string | undefined) =>
      whoListens(
        [ ...(waits.get(name)?.values() ?? []) ].some(
          (meant) => meant === undefined || meant === storeId,
        ),
        started,
      ),
    stop: () => {
      stop?.();

      for (const listeners of pages.values())
        for (const listener of listeners) listener.end();
    },
    /** what is said on a blueprint lies in no repo, so no watch sees it */
    tell,
  };
};
