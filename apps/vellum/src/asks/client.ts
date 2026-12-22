import { useEffect, useSyncExternalStore } from 'react';
import {
  queryOptions,
  skipToken,
  useMutation,
  useMutationState,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';

import type {
  AnswerInput,
  AskView,
  CommentView,
  JobView,
} from '../../wire/index.ts';
import { jobApi } from '../../wire/index.ts';
import { api, isMissing, jobKey, post, untilHeard, WRITES } from '@/http';

const jobOptions = (job: string) =>
  queryOptions({
    enabled:     job !== '',
    // the server is this mac: a dropped wifi changes nothing
    networkMode: 'always',
    // a server older than this page knows no comments; it runs until somebody restarts it
    queryFn:     async () => ({
      brokenComments: [],
      comments:       [],
      unsentComments: 0,
      ...(await api<ServedJob>(jobApi(job))),
    }),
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

  const pending = usePending(job);

  return useQuery({
    ...jobOptions(job),
    // a tab in the background has no channel, and its title still counts the open asks
    refetchInterval: ({ state }) =>
      isHidden ? HIDDEN_MS : nextLapse(state.data?.comments ?? []),
    select: (view) => withPending(view, pending),
  });
};

/** how long the first claim on a comment still holds: no file changes when it lapses */
const nextLapse = (comments: readonly CommentView[]) => {
  const ends = comments.flatMap(({ claim }) =>
    claim ? [ Date.parse(claim.until) ] : [],
  );

  return ends.length > 0
    ? Math.max(1000, Math.min(...ends) - Date.now() + 500)
    : false;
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
/** why the save in front is held up; the save writes it, nothing fetches it */
const heldOptions = (job: string) =>
  queryOptions<string | null>({
    initialData: null,
    queryFn:     skipToken,
    queryKey:    [ 'held', job ],
  });

/**
 * Every save, one after another. One that ticks or picks is sent again until the
 * server has it: by a timer of its own, since react-query stops its retries in a
 * tab nobody looks at.
 */
export const useAnswer = (job: string) => {
  const queryClient = useQueryClient();
  const say = (why: string | null) =>
    queryClient.setQueryData(heldOptions(job).queryKey, why);

  return useMutation({
    mutationFn: ({ input, isInsistent }: Save) => {
      const send = () => post(jobApi(job, 'answer'), input);

      return isInsistent ? untilHeard(send, say) : send();
    },
    mutationKey: answerKey(job),
    networkMode: 'always',
    // the server can go away before the job is read again, and the next tick must still mean this pick
    onSuccess:   (_nothing, { input }) => {
      queryClient.setQueryData(
        jobOptions(job).queryKey,
        (view) => view && withPending(view, [ input ]),
      );
    },
    // awaited: a tick counts as on its way until the job is read again
    onSettled: () => {
      say(null);

      return queryClient.invalidateQueries({ queryKey: jobKey(job) });
    },
    // so a pick lands after the note it follows
    scope: WRITES,
  });
};

/**
 * The job as it stands this very moment, every pick on its way included. A key can
 * land before the page has drawn the one before it, so a press never reads what is drawn.
 */
export const useReadJob = (job: string) => {
  const queryClient = useQueryClient();

  return () => {
    const view = queryClient.getQueryData(jobOptions(job).queryKey);
    const pending = queryClient
      .getMutationCache()
      .findAll({ mutationKey: answerKey(job), status: 'pending' })
      .map(({ state }) => (state.variables as Save).input);

    return {
      asks:      view ? withPending(view, pending).asks : [],
      isTicking: (ask: AskView) =>
        pending.some(({ id, isReady }) => id === ask.id && isReady === true),
    };
  };
};

/** the job with the picks still on their way: whatever is read meanwhile, the next key sees what he picked */
const withPending = (view: JobView, pending: readonly AnswerInput[]) =>
  pending.reduce(
    (job, input) =>
      input.pick === null
        ? job
        : {
            ...job,
            asks: job.asks.map((ask) =>
              ask.id === input.id ? withChoice(ask, input.pick) : ask,
            ),
          },
    view,
  );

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

const usePending = (job: string) =>
  useMutationState({
    filters: { mutationKey: answerKey(job), status: 'pending' },
    select:  ({ state }) => (state.variables as Save).input,
  });

/**
 * The asks with a save still on its way: whether it ticks, and why it did not
 * land yet. The saves go one after another, so what holds the first holds them all.
 */
export const useSaving = (job: string) => {
  const { data: why } = useQuery(heldOptions(job));

  return new Map(
    usePending(job).map((input) => [
      input.id,
      { isTick: input.isReady === true, why: why ?? undefined },
    ]),
  );
};

export const useReopen = (job: string) => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn:  (id: string) => post(jobApi(job, 'reopen'), { id }),
    scope:       WRITES,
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
    scope:       WRITES,
    networkMode: 'always',
    onSettled:   () => {
      // not awaited: the save is over once the server has it
      queryClient.invalidateQueries({ queryKey: jobKey(job) });
    },
  });
};

/** a tab in the background asks this often */
const HIDDEN_MS = 15_000;
/** how soon a channel the server refused is asked for again */
const REOPEN_MS = 2000;

type NewFields = 'brokenComments' | 'comments' | 'unsentComments';
type ServedJob = Omit<JobView, NewFields> & Partial<Pick<JobView, NewFields>>;

interface Save {
  input:       AnswerInput;
  /** sent again until the server has it; words alone wait in their line instead */
  isInsistent: boolean;
}
