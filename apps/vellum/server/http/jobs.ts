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
  const started = Date.now();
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
    const dir = join(root, name);
    await readAsks(dir)
      .then((asks) => restoreBoards(dir, boardsDirOf(dir, asks)))
      .catch(() => {
        // what is wrong with the job is said when it is read
      });
    // another request opened it while the folder was read
    const raced = open.get(name);
    if (raced) return raced;
    const listeners = new Set<ServerResponse>();
    const waits = new Set<ServerResponse>();
    const tell = () => {
      for (const listener of listeners) listener.write(CHANGED);
    };
    const stop = watchJob(dir, tell);
    const job: OpenJob = {
      dir,
      listeners,
      listens: () => {
        if (waits.size > 0) return 'yes';

        return Date.now() - started < SETTLE_MS ? 'unknown' : 'no';
      },
      stop,
      tell,
      waits,
    };
    // a page that asked too early hears who listens after all
    setTimeout(tell, Math.max(0, started + SETTLE_MS - Date.now())).unref();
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
export const streamChanges = (
  job: OpenJob,
  res: ServerResponse,
  isWait: boolean,
) => {
  res.writeHead(200, {
    'cache-control': 'no-store',
    'content-type':  'text/event-stream',
  });
  res.write(`retry: 500\n${ CHANGED }`);
  job.listeners.add(res);
  // a stream with nothing to say for five minutes is cut by node's own fetch, and the page would say that nobody listens
  const pulse = setInterval(() => res.write(':\n\n'), PULSE_MS);
  res.on('close', () => clearInterval(pulse));
  res.on('close', () => job.listeners.delete(res));
  if (!isWait) return;
  job.waits.add(res);
  job.tell();
  res.on('close', () => {
    job.waits.delete(res);
    job.tell();
  });
};

/** a `wait` finds a server that came back within 2 s: nobody is said to be away before that */
const SETTLE_MS = 5000;

const PULSE_MS = 60_000;

const CHANGED = 'data: changed\n\n';

export interface OpenJob {
  dir:       string;
  listeners: Set<ServerResponse>;
  /** whether a `wait` runs for the designer */
  listens:   () => 'no' | 'unknown' | 'yes';
  stop:      () => void;
  /** every page and every `wait` that follows it reads it again */
  tell:      () => void;
  /** the ones of the listeners that are a `wait` */
  waits:     Set<ServerResponse>;
}
