import { useEffect } from 'react';
import {
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';

import type { AnswerInput, JobView } from '../../server/store/job.ts';

const jobKey = [ 'job' ] as const;

const jobOptions = queryOptions({
  // the server is this mac: a dropped wifi changes nothing
  networkMode: 'always',
  queryFn:     () => api<JobView>('/api/job'),
  queryKey:    jobKey,
  // once more for a half-written file, then say it: the next write to the job asks again anyway
  retry:       1,
});

/** the job, fetched again whenever the server sees a job file change */
export const useJob = () => {
  const queryClient = useQueryClient();
  useEffect(() => {
    const refresh = () => queryClient.invalidateQueries({ queryKey: jobKey });
    import.meta.hot?.on('loupe:job', refresh);
    // a change made before the channel stood was never heard
    import.meta.hot?.on('vite:ws:connect', refresh);

    return () => {
      import.meta.hot?.off('loupe:job', refresh);
      import.meta.hot?.off('vite:ws:connect', refresh);
    };
  }, [ queryClient ]);

  return useQuery(jobOptions);
};

export const useAnswer = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn:  (input: AnswerInput) => post('/api/answer', input),
    // one after another, so a pick lands after the note it follows
    scope:       { id: 'answers' },
    networkMode: 'always',
    onSettled:   () => {
      // not awaited: the save is over once the server has it
      queryClient.invalidateQueries({ queryKey: jobKey });
    },
  });
};

export const useReopen = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn:  (id: string) => post('/api/reopen', { id }),
    scope:       { id: 'answers' },
    networkMode: 'always',
    onSettled:   () => {
      // not awaited: the save is over once the server has it
      queryClient.invalidateQueries({ queryKey: jobKey });
    },
  });
};

/** «send to designer»: hands the round's answers to the designer now */
export const useSendToDesigner = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn:  () => post('/api/send', {}),
    // behind the saves still on their way, so it takes them too
    scope:       { id: 'answers' },
    networkMode: 'always',
    onSettled:   () => {
      // not awaited: the save is over once the server has it
      queryClient.invalidateQueries({ queryKey: jobKey });
    },
  });
};

const api = async <T>(path: string): Promise<T> => {
  const response = await reach(path);
  const body: unknown = await response.json();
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
    throw new Error('the local server does not answer', { cause: error });
  });

const errorOf = (body: unknown, status: number) =>
  typeof body === 'object' && body !== null && 'error' in body
    ? String(body.error)
    : `the server answered ${ status }`;
