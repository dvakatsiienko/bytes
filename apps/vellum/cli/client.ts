import { realpathSync } from 'node:fs';
import { basename, dirname } from 'node:path';

import { InputError } from '../server/store/index.ts';
import { jobApi } from '../wire/index.ts';
import type { JobView } from '../wire/index.ts';
import { ensureServer, origin } from './ensure-server.ts';

/** a change to a job, asked of the server: it alone writes */
export const post = async <T>(
  jobDir: string,
  call: string,
  body: object = {},
): Promise<T> =>
  answerOf(
    await reach(await jobUrl(jobDir, call), {
      body:    JSON.stringify(body),
      headers: { 'content-type': 'application/json' },
      method:  'POST',
    }),
  );

/** the job as the page shows it; a job from before the log has one after this */
export const readFromServer = async (jobDir: string): Promise<JobView> =>
  answerOf(await reach(await jobUrl(jobDir)));

const answerOf = async <T>(response: Response): Promise<T> => {
  const answer: unknown = await response.json().catch(goneAway);
  if (response.ok) return answer as T;
  const error = (answer as { error: string }).error;
  throw response.status === 400 ? new InputError(error) : new Error(error);
};

/** resolves when the server lets go; while it holds, dima's page says that the designer listens */
export const followJob = async (jobDir: string) => {
  const events = await reach(await jobUrl(jobDir, 'events?wait'));
  if (!events.ok) await answerOf(events);

  // the lines say nothing new here, the files are watched
  try {
    for await (const _line of events.body ?? []) continue;
  } catch {
    // it stopped in the middle: gone, like a clean end
  }
};

/** the address of a call; a job the server does not hold, or a server that cannot start, fails here */
const jobUrl = async (jobDir: string, call = '') => {
  const { jobs } = await ensureServer();
  if (realpathSync(dirname(jobDir)) !== realpathSync(jobs))
    throw new Error(
      `${ jobDir } is not one of this server's jobs: ${ origin } holds ${ jobs }`,
    );

  return `${ origin }${ jobApi(basename(jobDir), call) }`;
};

const reach = (url: string, init?: RequestInit) =>
  fetch(url, init).catch(goneAway);

/** before it answered, or in the middle of its answer: a `wait` tries again on both */
const goneAway = (error: unknown): never => {
  throw new Error('the server went away', { cause: error });
};
