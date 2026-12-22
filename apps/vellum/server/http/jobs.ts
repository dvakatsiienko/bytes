import { existsSync, realpathSync } from 'node:fs';
import { readdir } from 'node:fs/promises';
import type { ServerResponse } from 'node:http';
import { join, sep } from 'node:path';

import { restoreBoards } from '../numbers/index.ts';
import { boardsDirOf, readAsks } from '../store/index.ts';
import { watchJob } from './watch-job.ts';

/**
 * The jobs under one folder. A request names a job, so the name is held to what
 * the folder lists, and a link that leads out of the folder is no job.
 */
export const openJobs = (root: string) => {
  /** a job is watched from the first request that names it, until the server stops */
  const open = new Map<string, OpenJob>();
  const names = async () => {
    const real = realpathSync(root);

    return (await readdir(root))
      .filter(
        (name) =>
          existsSync(join(root, name, 'asks.json')) &&
          realpathSync(join(root, name)).startsWith(`${ real }${ sep }`),
      )
      .toSorted();
  };
  const find = async (name: string) => {
    const known = open.get(name);
    if (known && existsSync(known.dir)) return known;
    if (known) drop(known);
    open.delete(name);
    if (!(await names()).includes(name)) return undefined;
    await readAsks(join(root, name))
      .then((asks) => restoreBoards(boardsDirOf(join(root, name), asks)))
      .catch(() => {
        // what is wrong with the job is said when it is read
      });
    // another request opened it while the folder was read
    const raced = open.get(name);
    if (raced) return raced;
    const dir = join(root, name);
    const listeners = new Set<ServerResponse>();
    const stop = watchJob(dir, () => {
      for (const listener of listeners) listener.write(CHANGED);
    });
    const job = { dir, listeners, stop };
    open.set(name, job);

    return job;
  };

  return {
    find,
    names,
    stop: () => {
      for (const job of open.values()) drop(job);
      open.clear();
    },
  };
};

/** its pages are let go too, so they ask again and find the job that took its place */
const drop = (job: OpenJob) => {
  job.stop();

  for (const listener of job.listeners) listener.end();
};

/** keeps the answer open: a line each time the job changes. The browser connects again by itself */
export const streamChanges = (job: OpenJob, res: ServerResponse) => {
  res.writeHead(200, {
    'cache-control': 'no-store',
    'content-type':  'text/event-stream',
  });
  res.write(`retry: 500\n${ CHANGED }`);
  job.listeners.add(res);
  res.on('close', () => job.listeners.delete(res));
};

const CHANGED = 'data: changed\n\n';

export interface OpenJob {
  dir:       string;
  listeners: Set<ServerResponse>;
  stop:      () => void;
}
