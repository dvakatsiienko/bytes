/** what the page asks of its server, and how it says that nobody answered */

export { HIDDEN_MS, useFollow } from './follow.ts';

/** a job in react-query's store, or a canvas by its home; every write asks for it again */
export const homeKey = (home: string) => [ 'home', home ] as const;

export const api = async <T>(path: string): Promise<T> => {
  const response = await reach(path);
  const body: unknown = await response.json().catch(notHeard);
  if (response.status === 404) throw new MissingError(errorOf(body, 404));
  if (!response.ok) throw new Error(errorOf(body, response.status));

  return body as T;
};

export const post = async <T = unknown>(
  path: string,
  body: unknown,
  init?: Pick<RequestInit, 'keepalive'>,
): Promise<T> => {
  const response = await reach(path, {
    ...init,
    body:    JSON.stringify(body),
    headers: { 'content-type': 'application/json' },
    method:  'POST',
  });

  return heard<T>(response);
};

/** a file as it is, by its own type */
export const put = async (path: string, body: Blob) => {
  const response = await reach(path, {
    body,
    headers: { 'content-type': body.type },
    method:  'PUT',
  });
  // it has the job and can't keep this one, a full disk perhaps: what waits behind it must not wait for that
  if (response.status === 500) throw new Error('vellum’s server can’t keep it');
  // one from before pictures takes json alone; restarted, it takes this too
  if (response.status === 403)
    throw new UnreachableError(
      'vellum’s server is older than this page and takes no pictures until it is started again',
    );

  return heard(response);
};

/** what became of a write */
const heard = async <T>(response: Response): Promise<T> => {
  const answer: unknown = await response.json().catch(notHeard);
  // a file somebody is writing right now, a full disk, a job folder that is away: nothing was refused
  if (response.status >= 500 || response.status === 404)
    throw new UnreachableError(errorOf(answer, response.status));
  if (!response.ok) throw new Error(errorOf(answer, response.status));

  return answer as T;
};

const reach = (path: string, init?: RequestInit) =>
  fetch(path, { ...init, signal: AbortSignal.timeout(ANSWER_MS) }).catch(
    notHeard,
  );
/** a server that hangs is as good as a dead one */
const ANSWER_MS = 10_000;

/** nobody there, or gone in the middle of its answer */
const notHeard = (error: unknown): never => {
  throw new UnreachableError('the local server does not answer', {
    cause: error,
  });
};

const errorOf = (body: unknown, status: number) =>
  typeof body === 'object' && body !== null && 'error' in body
    ? String(body.error)
    : `the server answered ${ status }`;

class MissingError extends Error {}

/** no answer yet, and there may be one in a moment */
export class UnreachableError extends Error {}

/** the server has no such job, as opposed to one it cannot read */
export const isMissing = (error: unknown) => error instanceof MissingError;

/** nobody answered, so nobody knows whether it was heard */
export const isUnreachable = (error: unknown) =>
  error instanceof UnreachableError;
