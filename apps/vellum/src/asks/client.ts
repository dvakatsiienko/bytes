import { useEffect, useSyncExternalStore } from 'react';
import {
  queryOptions,
  useMutation,
  useMutationState,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';

import type { AnswerInput, AskView, JobView } from '../../wire/index.ts';
import { jobApi } from '../../wire/index.ts';

const jobKey = (job: string) => [ 'job', job ] as const;

const jobOptions = (job: string) =>
  queryOptions({
    enabled:                     job !== '',
    // the server is this mac: a dropped wifi changes nothing
    networkMode:                 'always',
    queryFn:                     () => api<JobView>(jobApi(job)),
    queryKey:                    jobKey(job),
    // once more for a half-written file, then say it: the next write to the job asks again anyway
    retry:                       (count, error) => count < 1 && !isMissing(error),
    refetchIntervalInBackground: true,
  });

/**
 * The job, fetched again whenever the server sees one of its files change. The
 * browser holds six connections to one address for all its tabs together, so a
 * tab in the background gives its own back.
 */
export const useJob = (job: string) => {
  const queryClient = useQueryClient();
  const isHidden = useSyncExternalStore(onVisibility, () => document.hidden);
  useEffect(() => {
    if (job === '' || isHidden) return;
    let events: EventSource;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const follow = () => {
      events = new EventSource(jobApi(job, 'events'));
      // the first line comes on every connect: a change made before it was never heard
      events.addEventListener('message', () =>
        queryClient.invalidateQueries({ queryKey: jobKey(job) }),
      );
      // the browser connects again after a cut, but gives up on an answer that is no stream
      events.addEventListener('error', () => {
        if (events.readyState === EventSource.CLOSED)
          timer = setTimeout(follow, REOPEN_MS);
      });
    };
    follow();

    return () => {
      clearTimeout(timer);
      events.close();
    };
  }, [ job, isHidden, queryClient ]);

  return useQuery({
    ...jobOptions(job),
    // a tab in the background has no channel, and its title still counts the open asks
    refetchInterval: isHidden ? HIDDEN_MS : false,
  });
};

const onVisibility = (onChange: () => void) => {
  document.addEventListener('visibilitychange', onChange);

  return () => document.removeEventListener('visibilitychange', onChange);
};

/** the jobs this server holds, by name */
export const useJobs = () => useQuery(jobsOptions);

const jobsOptions = queryOptions({
  networkMode: 'always',
  queryFn:     () => api<string[]>('/api/jobs'),
  queryKey:    [ 'jobs' ],
});

const answerKey = (job: string) => [ 'answer', job ] as const;

/** a pick shows at once, so the next key reads it and not the page as it was */
export const useAnswer = (job: string) => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ input, isInsistent }: Save) =>
      post(jobApi(job, 'answer'), input).catch((error: unknown) => {
        throw isInsistent && error instanceof UnreachableError
          ? new RetryError(error.message)
          : error;
      }),
    mutationKey: answerKey(job),
    networkMode: 'always',
    onMutate:    async ({ input }) => {
      if (input.pick === null) return;
      await queryClient.cancelQueries({ queryKey: jobKey(job) });
      queryClient.setQueryData<JobView>(
        jobKey(job),
        (view) =>
          view && {
            ...view,
            asks: view.asks.map((ask) =>
              ask.id === input.id ? withChoice(ask, input.pick) : ask,
            ),
          },
      );
    },
    onSettled: () => {
      // an answer read between two saves would show the first one's page
      if (queryClient.isMutating({ mutationKey: answerKey(job) }) > 1) return;
      // not awaited: the save is over once the server has it
      queryClient.invalidateQueries({ queryKey: jobKey(job) });
    },
    retry:      (_count, error) => error instanceof RetryError,
    retryDelay: RETRY_MS,
    // one after another, so a pick lands after the note it follows
    scope:      { id: 'answers' },
  });
};

const withChoice = (ask: AskView, choice: AnswerInput[ 'pick' ]): AskView => {
  const pick = typeof choice === 'number' ? choice : null;
  const picked = pick === null ? null : (ask.options[ pick ] ?? null);
  const youDecide = choice === 'you decide';
  const isSame =
    picked === (ask.answer?.picked ?? null) &&
    youDecide === (ask.answer?.youDecide ?? false);

  return isSame
    ? ask
    : {
        ...ask,
        answer: { notes: ask.answer?.notes ?? [], pick, picked, youDecide },
        state:  'open',
      };
};

/** the asks with a save still on its way, and why it did not land yet */
export const useSaving = (job: string) => {
  const saves = useMutationState({
    filters: { mutationKey: answerKey(job), status: 'pending' },
    select:  ({ state }) => ({
      id:  (state.variables as Save).input.id,
      why: state.failureReason?.message,
    }),
  });

  return new Map(saves.map(({ id, why }) => [ id, why ]));
};

export const useReopen = (job: string) => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn:  (id: string) => post(jobApi(job, 'reopen'), { id }),
    scope:       { id: 'answers' },
    networkMode: 'always',
    onSettled:   () => {
      // not awaited: the save is over once the server has it
      queryClient.invalidateQueries({ queryKey: jobKey(job) });
    },
  });
};

/** «send to designer»: hands the round's answers to the designer now */
export const useSendToDesigner = (job: string) => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn:  () => post(jobApi(job, 'send'), {}),
    // behind the saves still on their way, so it takes them too
    scope:       { id: 'answers' },
    networkMode: 'always',
    onSettled:   () => {
      // not awaited: the save is over once the server has it
      queryClient.invalidateQueries({ queryKey: jobKey(job) });
    },
  });
};

const api = async <T>(path: string): Promise<T> => {
  const response = await reach(path);
  const body: unknown = await response.json();
  if (response.status === 404) throw new MissingError(errorOf(body, 404));
  if (!response.ok) throw new Error(errorOf(body, response.status));

  return body as T;
};

const post = async (path: string, body: unknown) => {
  const response = await reach(path, {
    body:    JSON.stringify(body),
    headers: { 'content-type': 'application/json' },
    method:  'POST',
  });
  if (!response.ok)
    throw new Error(errorOf(await response.json(), response.status));
};

const reach = (path: string, init?: RequestInit) =>
  fetch(path, init).catch((error: unknown) => {
    throw new UnreachableError('the local server does not answer', {
      cause: error,
    });
  });

const errorOf = (body: unknown, status: number) =>
  typeof body === 'object' && body !== null && 'error' in body
    ? String(body.error)
    : `the server answered ${ status }`;

/** a tab in the background asks this often */
const HIDDEN_MS = 15_000;
/** how soon a channel the server refused is asked for again */
const REOPEN_MS = 2000;

/** how soon a pick or a tick the server did not hear is sent again */
const RETRY_MS = 2000;

class MissingError extends Error {}

class UnreachableError extends Error {}

/** a save that is sent again until the server is back */
class RetryError extends Error {}

interface Save {
  input:       AnswerInput;
  /** sent again until the server has it; words alone wait in their line instead */
  isInsistent: boolean;
}

/** the server has no such job, as opposed to one it cannot read */
export const isMissing = (error: unknown) => error instanceof MissingError;
