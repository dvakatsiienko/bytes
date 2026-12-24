import {
  queryOptions,
  useQueries,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';

import type { AskView, JobView } from '../../wire/index.ts';
import { jobApi } from '../../wire/index.ts';
import { nextLapse } from '@/clock';
import {
  api,
  HIDDEN_MS,
  homeKey,
  isMissing,
  isUnreachable,
  useFollow,
} from '@/http';
import {
  addPress,
  jobInForce,
  landedIn,
  outboxNow,
  pressSend,
  unsavedOf,
  useOutbox,
  useSending,
} from '@/outbox';

const jobOptions = (job: string) =>
  queryOptions({
    enabled:     job !== '',
    // the server is this mac: a dropped wifi changes nothing
    networkMode: 'always',
    // a server older than this page knows no comments; it runs until somebody restarts it
    queryFn:     async () => ({
      boardFiles:     '',
      brokenComments: [],
      brokenReplies:  [],
      comments:       [],
      movedAt:        '',
      stuck:          [],
      unsentComments: 0,
      ...(await api<ServedJob>(jobApi(job))),
    }),
    queryKey: homeKey(job),
    // once more for a half-written file, then say it: the next write to the job asks again anyway
    retry:    (count, error) =>
      count < 1 && !isMissing(error) && !isUnreachable(error),
    refetchIntervalInBackground: true,
  });

/** the job, fetched again whenever the server sees one of its files change */
export const useJob = (job: string) => {
  const queryClient = useQueryClient();
  const isHidden = useFollow(
    job === '' ? undefined : jobApi(job, 'events'),
    () => queryClient.invalidateQueries({ queryKey: homeKey(job) }),
  );

  const outbox = useOutbox();

  return useQuery({
    ...jobOptions(job),
    // a tab in the background has no channel, and its title still counts the open asks
    refetchInterval: ({ state }) =>
      isHidden ? HIDDEN_MS : nextLapse(state.data?.comments ?? []),
    select: (view) => jobInForce(view, outbox),
  });
};

/** many jobs read once, for a glance at each: no channel of their own, so a list of them stays cheap */
export const useJobGlances = (jobs: readonly string[]) => {
  const outbox = useOutbox();

  return useQueries({
    combine: (reads) => ({
      pending: new Set(jobs.filter((_job, index) => reads[ index ]?.isPending)),
      views:   new Map(
        reads.map(({ data }, index) => {
          const job = jobs[ index ] ?? '';

          return [ job, data && jobInForce(data, outbox) ];
        }),
      ),
    }),
    queries: jobs.map((job) => ({ ...jobOptions(job), staleTime: 5000 })),
  });
};

/** the jobs this server holds, by name */
export const useJobs = () => useQuery(jobsOptions);

const jobsOptions = queryOptions({
  networkMode: 'always',
  queryFn:     () => api<string[]>('/api/jobs'),
  queryKey:    [ 'jobs' ],
});

/** every page sends what is still unsaved; the job shows a press before the outbox lets go of it */
export const useSendPresses = () => {
  const queryClient = useQueryClient();
  useSending((press) => {
    // the server can go away before the job is read again, and the next press must still know this one
    queryClient.setQueryData(
      jobOptions(press.job).queryKey,
      (view) => view && landedIn(view, press),
    );

    return queryClient.invalidateQueries({ queryKey: homeKey(press.job) });
  });
};

/**
 * The asks as they stand this very moment, every press on its way included. A key can
 * land before the page has drawn the one before it, so a press never reads what is drawn.
 */
export const useReadAsks = (job: string) => {
  const queryClient = useQueryClient();

  return () => {
    const view = queryClient.getQueryData(jobOptions(job).queryKey);

    return view ? jobInForce(view, outboxNow()).asks : [];
  };
};

/** the asks with something of his that the server does not have */
export const useUnsavedAsks = (job: string) => {
  const unsaved = unsavedOf(useOutbox(), job);

  return {
    asks: new Set(
      unsaved.flatMap((press) =>
        press.call === 'answer' || press.call === 'reopen'
          ? [ press.body.id ]
          : [],
      ),
    ),
    ids: new Set(unsaved.map(({ id }) => id)),
  };
};

/** takes an answer back that the designer has */
export const reopenAsk = (job: string, ask: AskView) => {
  const id = crypto.randomUUID();
  addPress({
    body: { id: ask.id, key: id, sawApplied: ask.applied?.in ?? '' },
    call: 'reopen',
    id,
    job,
    says: `reopen ${ ask.id }`,
  });
};

/** hands over what he said until now, whatever is still open */
export const sendToDesigner = (job: string) =>
  pressSend(job, 'send what was ready');

type NewFields =
  | 'boardFiles'
  | 'brokenComments'
  | 'brokenReplies'
  | 'comments'
  | 'movedAt'
  | 'stuck'
  | 'unsentComments';
type ServedJob = Omit<JobView, NewFields> & Partial<Pick<JobView, NewFields>>;
