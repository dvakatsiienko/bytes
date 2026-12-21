import { useEffect } from 'react';
import {
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';

import type { AnswerInput, JobView } from '../server/job.ts';

const jobKey = [ 'job' ] as const;

const jobOptions = queryOptions({
  queryFn:  () => api<JobView>('/api/job'),
  queryKey: jobKey,
});

/** the job, fetched again whenever the server sees a job file change */
export const useJob = () => {
  const queryClient = useQueryClient();
  useEffect(() => {
    const refresh = () => queryClient.invalidateQueries({ queryKey: jobKey });
    import.meta.hot?.on('loupe:job', refresh);

    return () => import.meta.hot?.off('loupe:job', refresh);
  }, [ queryClient ]);

  return useQuery(jobOptions);
};

export const useAnswer = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: AnswerInput) => post('/api/answer', input),
    onSettled:  () => queryClient.invalidateQueries({ queryKey: jobKey }),
  });
};

export const useReopen = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: string) => post('/api/reopen', { id }),
    onSettled:  () => queryClient.invalidateQueries({ queryKey: jobKey }),
  });
};

/** «send to designer»: hands the round's answers to the designer now */
export const useSendToDesigner = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: () => post('/api/send', {}),
    onSettled:  () => queryClient.invalidateQueries({ queryKey: jobKey }),
  });
};

const api = async <T>(path: string): Promise<T> => {
  const response = await fetch(path);
  const body: unknown = await response.json();
  if (!response.ok) throw new Error(errorOf(body, response.status));

  return body as T;
};

const post = async (path: string, body: unknown) => {
  const response = await fetch(path, {
    body:    JSON.stringify(body),
    headers: { 'content-type': 'application/json' },
    method:  'POST',
  });
  if (!response.ok)
    throw new Error(errorOf(await response.json(), response.status));
};

const errorOf = (body: unknown, status: number) =>
  typeof body === 'object' && body !== null && 'error' in body
    ? String(body.error)
    : `the server answered ${ status }`;
