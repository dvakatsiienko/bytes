import { queryOptions, useQueries, useQuery } from '@tanstack/react-query';

import type { DecisionView } from '../../wire/index.ts';
import {
  decisionKeyOf,
  decisionNameOf,
  designApi,
  viewInOurs,
} from '../../wire/index.ts';
import { nextLapse } from '@/clock';
import {
  api,
  homeKey,
  isMissing,
  isUnreachable,
  nextLook,
  numbered,
  queryClient,
  useFollow,
} from '@/http';
import {
  addPress,
  designInForce,
  outboxNow,
  pressSend,
  unsavedOf,
  useOutbox,
} from '@/outbox';

const designOptions = (design: string) =>
  queryOptions({
    enabled:     design !== '',
    // the server is this mac: a dropped wifi changes nothing
    networkMode: 'always',
    queryFn:     () =>
      numbered(async () =>
        viewInOurs(
          await api<Parameters<typeof viewInOurs>[ 0 ]>(designApi(design)),
        ),
      ),
    queryKey: homeKey(design),
    // once more for a half-written file, then say it: the next write to the design asks again anyway
    retry:    (count, error) =>
      count < 1 && !isMissing(error) && !isUnreachable(error),
    refetchIntervalInBackground: true,
  });

/** the design, fetched again whenever the server sees one of its files change */
export const useDesign = (design: string) => {
  const isHidden = useFollow(
    design === '' ? undefined : designApi(design, 'events'),
    () => queryClient.invalidateQueries({ queryKey: homeKey(design) }),
  );

  const outbox = useOutbox();

  return useQuery({
    ...designOptions(design),
    // a tab in the background has no channel, and its title still counts the open decisions
    refetchInterval: ({ state }) =>
      nextLook(state.error, isHidden, nextLapse(state.data?.comments ?? [])),
    select: (view) => designInForce(view, outbox),
  });
};

/** many designs read once, for a glance at each: no channel of their own, so a list of them stays cheap */
export const useDesignGlances = (designs: readonly string[]) => {
  const outbox = useOutbox();

  return useQueries({
    combine: (reads) => ({
      pending: new Set(
        designs.filter((_design, index) => reads[ index ]?.isPending),
      ),
      views: new Map(
        reads.map(({ data }, index) => {
          const design = designs[ index ] ?? '';

          return [ design, data && designInForce(data, outbox) ];
        }),
      ),
    }),
    queries: designs.map((design) => ({
      ...designOptions(design),
      staleTime: 5000,
    })),
  });
};

/** the designs this server holds, by name */
export const useDesigns = () => useQuery(designsOptions);

const designsOptions = queryOptions({
  networkMode: 'always',
  queryFn:     () => api<string[]>('/api/designs'),
  queryKey:    [ 'designs' ],
});

/**
 * The decisions as they stand this very moment, every press on its way included. A key can
 * land before the page has drawn the one before it, so a press never reads what is drawn.
 */
export const useReadDecisions = (design: string) => {
  return () => {
    const view = queryClient.getQueryData(designOptions(design).queryKey);

    return view ? designInForce(view, outboxNow()).decisions : [];
  };
};

/** the decisions with something of his that the server does not have */
export const useUnsavedDecisions = (design: string) => {
  const unsaved = unsavedOf(useOutbox(), design);

  return {
    decisions: new Set(
      unsaved.flatMap((press) =>
        press.call === 'answer' || press.call === 'reopen'
          ? [ decisionKeyOf(press.body.id) ]
          : [],
      ),
    ),
    ids: new Set(unsaved.map(({ id }) => id)),
  };
};

/** takes an answer back that the designer has */
export const reopenDecision = (design: string, decision: DecisionView) => {
  const id = crypto.randomUUID();
  addPress({
    body: { id: decision.id, key: id, sawApplied: decision.applied?.in ?? '' },
    call: 'reopen',
    id,
    design,
    says: `reopen ${ decisionNameOf(decision.id) }`,
  });
};

/** wakes it for all he ticked until now, whatever is still open */
export const sendToDesigner = (design: string) => pressSend(design);
