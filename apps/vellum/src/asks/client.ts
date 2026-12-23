import { useEffect, useSyncExternalStore } from 'react';
import {
  queryOptions,
  useQueries,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';

import type {
  Answer,
  AskView,
  CommentView,
  JobView,
} from '../../wire/index.ts';
import { jobApi } from '../../wire/index.ts';
import { api, isMissing, isUnreachable, jobKey } from '@/http';
import {
  addPress,
  isStopped,
  outboxNow,
  unsavedOf,
  useOutbox,
  useSending,
} from '@/outbox';
import type { Press } from '@/outbox';

const jobOptions = (job: string) =>
  queryOptions({
    enabled:     job !== '',
    // the server is this mac: a dropped wifi changes nothing
    networkMode: 'always',
    // a server older than this page knows no comments; it runs until somebody restarts it
    queryFn:     async () => ({
      brokenComments: [],
      comments:       [],
      movedAt:        '',
      stuck:          [],
      unsentComments: 0,
      ...(await api<ServedJob>(jobApi(job))),
    }),
    queryKey: jobKey(job),
    // once more for a half-written file, then say it: the next write to the job asks again anyway
    retry:    (count, error) =>
      count < 1 && !isMissing(error) && !isUnreachable(error),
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
        // the server went away: asked at once, so the page says so
        queryClient.invalidateQueries({ queryKey: jobKey(job) });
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

  const outbox = useOutbox();

  return useQuery({
    ...jobOptions(job),
    // a tab in the background has no channel, and its title still counts the open asks
    refetchInterval: ({ state }) =>
      isHidden ? HIDDEN_MS : nextLapse(state.data?.comments ?? []),
    select: (view) => withPresses(view, pressesOf(outbox, job)),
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

/** many jobs read once, for a glance at each: no channel of their own, so a list of them stays cheap */
export const useJobGlances = (jobs: readonly string[]) => {
  const outbox = useOutbox();

  return useQueries({
    combine: (reads) => ({
      pending: new Set(jobs.filter((_job, index) => reads[ index ]?.isPending)),
      views:   new Map(
        reads.map(({ data }, index) => {
          const job = jobs[ index ] ?? '';

          return [ job, data && withPresses(data, pressesOf(outbox, job)) ];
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
      (view) => view && withPresses(view, [ press ]),
    );

    return queryClient.invalidateQueries({ queryKey: jobKey(press.job) });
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

    return view ? withPresses(view, pressesOf(outboxNow(), job)).asks : [];
  };
};

const pressesOf = (
  { landed, presses }: ReturnType<typeof outboxNow>,
  job: string,
) => [ ...landed, ...presses ].filter((press) => press.job === job);

/** the job with what he pressed since it was read */
const withPresses = (view: JobView, presses: readonly Press[]) =>
  presses.reduce((job, press) => {
    if (press.call !== 'answer' && press.call !== 'reopen') return job;

    const { id } = press.body;
    const asks = job.asks.map((ask) =>
      ask.id === id ? withPress(ask, press) : ask,
    );
    const now = asks.find((ask) => ask.id === id);
    const isReady = now?.isStaged === true && now.state === 'answered';
    // the designer was given an answer, and has not heard yet that he took it back
    const isTakenBack =
      now?.state === 'open' &&
      now.answer?.sentPick !== undefined &&
      (view.unsent.includes(id) ||
        view.asks.some((ask) => ask.id === id && ask.state !== 'open'));

    return {
      ...job,
      asks,
      unsent:
        isReady || isTakenBack
          ? [ ...new Set([ ...job.unsent, id ]) ]
          : // ticked and unticked before the server heard of either
            job.unsent.filter((one) => one !== id),
    };
  }, view);

const withPress = (
  ask: AskView,
  press: Extract<Press, { call: 'answer' | 'reopen' }>,
): AskView => {
  const before = ask.answer ?? NOTHING_SAID;
  if (press.call === 'reopen')
    return isStopped(press)
      ? ask
      : {
          ...ask,
          answer: {
            ...NOTHING_SAID,
            notes:    before.notes,
            sentPick: before.sentPick,
          },
          isStaged: true,
          state:    'open',
        };
  const { isReady, note, pick, question } = press.body;
  if (question !== ask.question) return ask;
  const notes =
    note.trim() === '' || before.notes.some(({ id }) => id === press.id)
      ? before.notes
      : [ ...before.notes, { at: press.at, id: press.id, text: note }];
  // refused, it changed nothing; its words are still shown where he wrote them
  if (isStopped(press))
    return notes === before.notes
      ? ask
      : { ...ask, answer: { ...before, notes } };
  const index = typeof pick === 'number' ? pick : null;
  const choice =
    pick === null
      ? before
      : {
          pick:      index,
          picked:    index === null ? null : (ask.options[ index ] ?? null),
          youDecide: pick === 'you decide',
        };
  const isTicked = ask.state !== 'open';
  const isSame =
    notes === before.notes &&
    choice.picked === before.picked &&
    choice.youDecide === before.youDecide;
  const ready = isReady ?? (isTicked && isSame);

  return isSame && ready === isTicked
    ? ask
    : {
        ...ask,
        answer:   { ...choice, notes, sentPick: before.sentPick },
        isStaged: true,
        state:    ready ? 'answered' : 'open',
      };
};
const NOTHING_SAID: Answer = {
  notes:     [],
  pick:      null,
  picked:    null,
  youDecide: false,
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
export const sendToDesigner = (job: string) => {
  const id = crypto.randomUUID();
  addPress({
    body: { key: id },
    call: 'send',
    id,
    job,
    says: 'send what was ready',
  });
};

/** a tab in the background asks this often */
const HIDDEN_MS = 15_000;
/** how soon a channel the server refused is asked for again */
const REOPEN_MS = 2000;

type NewFields =
  | 'brokenComments'
  | 'comments'
  | 'movedAt'
  | 'stuck'
  | 'unsentComments';
type ServedJob = Omit<JobView, NewFields> & Partial<Pick<JobView, NewFields>>;
