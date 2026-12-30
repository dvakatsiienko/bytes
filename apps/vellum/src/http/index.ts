/** what the page asks of its server, and how it says that nobody answered */

import { HIDDEN_MS } from './follow.ts';
export { useFirstRead } from './first-read.ts';
export { useFollow } from './follow.ts';
export {
  homeKey,
  homeReads,
  nextStep,
  numbered,
  queryClient,
} from './home-reads.ts';
export type { Numbered } from './home-reads.ts';

export const api = async <T>(path: string): Promise<T> => {
  const response = await reach(path);
  const body: unknown = await response.json().catch(notHeard);
  if (response.status === 404) throw new MissingError(errorOf(body, 404));
  if (!response.ok) throw new ToldError(errorOf(body, response.status));

  return body as T;
};

export const post = async <T = unknown>(
  path: string,
  body: unknown,
  init?: { headers?: Record<string, string>; keepalive?: boolean },
): Promise<T> => {
  const response = await reach(path, {
    ...init,
    body:    JSON.stringify(body),
    headers: { 'content-type': 'application/json', ...init?.headers },
    method:  'POST',
  });

  return heard<T>(response);
};

/** a file as it is, by its own type */
export const put = async (
  path: string,
  body: Blob,
  headers?: Record<string, string>,
) => {
  const response = await reach(path, {
    body,
    headers: { 'content-type': body.type, ...headers },
    method:  'PUT',
  });
  // it has the design and can't keep this one, a full disk perhaps: what waits behind it must not wait for that
  if (response.status === 500) throw new Error('vellum’s server can’t keep it');

  return heard(response);
};

/** what became of a write */
const heard = async <T>(response: Response): Promise<T> => {
  const answer: unknown = await response.json().catch(notHeard);
  // a file somebody is writing right now, a full disk, a design folder that is away: nothing was refused
  if (response.status >= 500 || response.status === 404)
    throw new UnreachableError(errorOf(answer, response.status));
  if (!response.ok) {
    const why = errorOf(answer, response.status);
    throw isTakenIn(answer) ? new TakenError(why) : new Error(why);
  }

  return answer as T;
};

const reach = (path: string, init?: RequestInit) =>
  fetch(path, { ...init, signal: AbortSignal.timeout(ANSWER_MS) }).catch(
    notHeard,
  );
/** a server that hangs is as good as a dead one */
const ANSWER_MS = 10_000;

/** said once on a page */
export const SERVER_AWAY = 'the local server does not answer';

/** nobody there, or gone in the middle of its answer */
const notHeard = (error: unknown): never => {
  throw new UnreachableError(SERVER_AWAY, {
    cause: error,
  });
};

const errorOf = (body: unknown, status: number) =>
  typeof body === 'object' && body !== null && 'error' in body
    ? String(body.error)
    : `the server answered ${ status }`;

const isTakenIn = (body: unknown) =>
  typeof body === 'object' && body !== null && 'isTaken' in body;

/** the name he asks for is another's */
class TakenError extends Error {}
export const isTakenError = (error: unknown) => error instanceof TakenError;

class MissingError extends Error {}

/** the server can't read it either, and says why */
class ToldError extends Error {}

/** no answer yet, and there may be one in a moment */
export class UnreachableError extends Error {}

/** the server has no such design, as opposed to one it cannot read */
export const isMissing = (error: unknown) => error instanceof MissingError;

/** the reason is about what is read, and not about this page */
export const isTold = (error: unknown) =>
  error instanceof ToldError ||
  error instanceof MissingError ||
  error instanceof UnreachableError;

/** nobody answered, so nobody knows whether it was heard */
export const isUnreachable = (error: unknown) =>
  error instanceof UnreachableError;

/** when a drawing or a design is read again with no word from its stream: a read can fail while that one lives, and no line comes then */
export const nextLook = (
  error: unknown,
  isHidden: boolean,
  lapse: number | false,
) => {
  if (isHidden) return HIDDEN_MS;

  return isUnreachable(error) ? LOOK_AGAIN_MS : lapse;
};
const LOOK_AGAIN_MS = 2000;
