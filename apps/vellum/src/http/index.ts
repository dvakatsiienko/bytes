import {
  queryOptions,
  skipToken,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';

/** what the page asks of its server, and how it says that nobody answered */

/** the job in react-query's store; every write asks for it again */
export const jobKey = (job: string) => [ 'job', job ] as const;

/** all he writes in a job goes in one line, one after another: a «send all» takes what he said just before it, comments too */
export const writesOf = (job: string) => ({ id: `writes/${ job }` });

/**
 * Why the write in front is held up: it holds all that wait behind it, so they
 * share the word. And why one was refused, until he writes again. A write says
 * them, nothing fetches them, and they outlive the page's part that wrote.
 */
export const useWriteNews = (job: string) => {
  const [ held, sayHeld ] = useNews('held', job);
  const [ refused, sayRefused ] = useNews('refused', job);

  return { held, refused, sayHeld, sayRefused };
};

const useNews = (kind: 'held' | 'refused', job: string) => {
  const queryClient = useQueryClient();
  const options = queryOptions<string | null>({
    initialData: null,
    queryFn:     skipToken,
    queryKey:    [ kind, job ],
    // initial data is no news: it must not go stale or be thrown away
    gcTime:      Infinity,
  });
  const { data } = useQuery(options);
  const say = (why: string | null) => {
    queryClient.setQueryData(options.queryKey, why);
  };

  return [ data ?? undefined, say ] as const;
};

/**
 * Sends again until the server has heard it, by a timer of its own, since
 * react-query stops its retries in a tab nobody looks at. A refusal is an
 * answer. `say` hears why it is held up.
 */
export const untilHeard = async <T>(
  send: () => Promise<T>,
  say: (why: string) => void,
): Promise<T> => {
  for (;;) {
    try {
      return await send();
    } catch (error) {
      if (!(error instanceof UnreachableError)) throw error;
      say(error.message);
      await new Promise((resolve) => {
        setTimeout(resolve, RETRY_MS);
      });
    }
  }
};
const RETRY_MS = 2000;

export const api = async <T>(path: string): Promise<T> => {
  const response = await reach(path);
  const body: unknown = await response.json();
  if (response.status === 404) throw new MissingError(errorOf(body, 404));
  if (!response.ok) throw new Error(errorOf(body, response.status));

  return body as T;
};

export const post = async <T = unknown>(
  path: string,
  body: unknown,
): Promise<T> => {
  const response = await reach(path, {
    body:    JSON.stringify(body),
    headers: { 'content-type': 'application/json' },
    method:  'POST',
  });
  const answer: unknown = await response.json().catch(notHeard);
  if (!response.ok) throw new Error(errorOf(answer, response.status));

  return answer as T;
};

const reach = (path: string, init?: RequestInit) =>
  fetch(path, init).catch(notHeard);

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

class UnreachableError extends Error {}

/** the server has no such job, as opposed to one it cannot read */
export const isMissing = (error: unknown) => error instanceof MissingError;
