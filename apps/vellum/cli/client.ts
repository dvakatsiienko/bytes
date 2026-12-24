import { realpathSync } from 'node:fs';
import { basename, dirname } from 'node:path';

import { InputError } from '../server/store/index.ts';
import { jobApi } from '../wire/index.ts';
import type { JobView } from '../wire/index.ts';
import { ensureServer, origin } from './ensure-server.ts';

/** a question to the server, or with a body a change: it alone writes */
export const call = async <T>(path: string, body?: object): Promise<T> =>
  answerOf(
    await reach(
      path,
      body && {
        body:    JSON.stringify(body),
        headers: { 'content-type': 'application/json' },
        method:  'POST',
      },
    ),
  );

/** the same to a server that may have gone since: one is there first */
export const callAnew = async <T>(path: string, body?: object): Promise<T> => {
  await ensureServer();

  return call(path, body);
};

/** the same until the file can be written again, or its time went by: a merge ends in a moment, or somebody has to mend it */
export const callUntil = async <T>(
  path: string,
  body: object,
  /** how long, by what holds it up */
  msFor: (error: NotNowError) => number,
  /** told once, as the wait begins */
  onWait: (error: NotNowError) => void = () => {},
): Promise<T> => {
  const began = Date.now();
  let start = began;
  let waits: NotNowError | undefined;

  for (;;)
    try {
      return await call<T>(path, body);
    } catch (error) {
      const why = error instanceof NotNowError ? error : waits;
      // another reason has a time of its own
      const isNew = why !== undefined && why.held !== waits?.held;
      if (waits && isNew && Date.now() < began + MOST_MS) start = Date.now();
      // nothing was done yet, so a server that starts anew meanwhile gets the same call
      if (
        !why ||
        error instanceof InputError ||
        Date.now() + STEP_MS > start + msFor(why)
      )
        throw error;
      if (!waits || isNew) onWait(why);
      waits = why;
      await new Promise((resolve) => {
        setTimeout(resolve, STEP_MS);
      });
    }
};
const STEP_MS = 400;
/** with reasons that take turns too */
const MOST_MS = 60_000;

/** nothing was done, and the same call may do it in a moment */
export class NotNowError extends Error {
  /** the part dima has in his hand, when that is why */
  readonly held: string | undefined;

  constructor(why: string, held?: string) {
    super(why);
    this.held = held;
  }
}

export const post = async <T>(
  jobDir: string,
  what: string,
  body: object = {},
): Promise<T> => call(await jobPath(jobDir, what), body);

/** the job as the page shows it; a job from before the log has one after this */
export const readFromServer = async (jobDir: string): Promise<JobView> =>
  call(await jobPath(jobDir));

/** resolves when the server lets go; while it holds, dima's page says that somebody listens. A line comes for each change, and one at the start */
export const follow = async (path: string, onLine: () => void) => {
  const events = await reach(path);
  if (!events.ok) await answerOf(events);

  try {
    for await (const _line of events.body ?? []) onLine();
  } catch {
    // it stopped in the middle: gone, like a clean end
  }
};

/** the path of a call; a job the server does not hold, or a server that cannot start, fails here */
export const jobPath = async (jobDir: string, what = '') => {
  const { jobs } = await ensureServer();
  if (realpathSync(dirname(jobDir)) !== realpathSync(jobs))
    throw new Error(
      `${ jobDir } is not one of this server's jobs: ${ origin } holds ${ jobs }`,
    );

  return jobApi(basename(jobDir), what);
};

/** a refusal is the caller's to mend; anything else may be over in a moment. A job that has no such call is a server of older code */
const answerOf = async <T>(response: Response): Promise<T> => {
  const answer: unknown = await response.json().catch(goneAway);
  if (response.ok) return answer as T;
  const { error } = answer as { error: string };
  const { held, is } = answer as { held?: string; is?: string };
  if (is === 'not now') throw new NotNowError(error, held);
  const isRefused =
    response.status === 400 ||
    (response.status < 500 &&
      !new URL(response.url).pathname.startsWith(jobApi('')));
  throw isRefused ? new InputError(error) : new Error(error);
};

const reach = (path: string, init?: RequestInit) =>
  fetch(`${ origin }${ path }`, init).catch(goneAway);

/** before it answered, or in the middle of its answer: a `wait` tries again on both */
const goneAway = (error: unknown): never => {
  throw new Error('the server went away', { cause: error });
};
