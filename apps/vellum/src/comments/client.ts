import {
  useMutation,
  useMutationState,
  useQueryClient,
} from '@tanstack/react-query';

import type { CommentWrite, Written } from '../../wire/index.ts';
import { jobApi } from '../../wire/index.ts';
import type { Draft } from '@/comments/drafts.ts';
import {
  draftOf,
  dropDraft,
  moveDraft,
  settleDraft,
} from '@/comments/drafts.ts';
import { jobKey, post, untilHeard, useWriteNews, writesOf } from '@/http';

/**
 * What dima says about comments, one write after another, each sent until the
 * server has it. A write carries its own id, so one that landed unheard adds
 * nothing the second time.
 */
export const useWriteComment = (job: string) => {
  const queryClient = useQueryClient();
  const { held, refused, sayHeld, sayRefused } = useWriteNews(job);
  const mutationKey = [ 'comments', job ];
  const { mutateAsync } = useMutation({
    mutationFn: async (writes: readonly CommentWrite[]) => {
      const written = await untilHeard(
        () => post<Written[]>(jobApi(job, 'comments'), { by: 'dima', writes }),
        sayHeld,
      );
      const refused = written.flatMap((one) => ('why' in one ? one.why : []));
      if (refused.length > 0) throw new Error(refused.join(', '));
    },
    mutationKey,
    networkMode: 'always',
    // awaited: what he wrote counts as on its way until the list shows it
    onSettled:   () => {
      sayHeld(null);

      return queryClient.invalidateQueries({ queryKey: jobKey(job) });
    },
    scope: writesOf(job),
  });
  // asked of the queue itself: it outlives this page's part, and knows what another one put there
  const pending = { mutationKey, status: 'pending' } as const;
  const onTheWay = new Set(
    useMutationState({
      filters: pending,
      select:  ({ state }) => idsOf(state.variables),
    }).flat(),
  );
  // a line is left more than once: by its press, its blur and its end; the words go once
  const isGoing = (key: string) =>
    queryClient
      .getMutationCache()
      .findAll(pending)
      .some(({ state }) => idsOf(state.variables).includes(key));
  const write = async (...writes: CommentWrite[]) => {
    sayRefused(null);
    try {
      await mutateAsync(writes);

      return true;
    } catch (error) {
      // the ones behind it go on, so it is said until he writes again
      sayRefused(error instanceof Error ? error.message : String(error));

      return false;
    }
  };

  const send = (name: string, draft: Draft) => {
    if (isGoing(draft.key)) return;
    write(writeOf(draft)).then((isSaved) => {
      if (isSaved) settleDraft(name, draft);
    });
  };

  /** the words of a line, once it is left; false for an empty one, which says nothing */
  const saveLine = (name: string, kind?: Draft[ 'kind' ]) => {
    const typed = draftOf(name);
    if (!typed) return false;
    if (typed.text.trim() === '') {
      dropDraft(name);

      return false;
    }
    const draft = { ...typed, kind: kind ?? typed.kind };
    const isAnswer = draft.kind === 'reply' || draft.kind === 'resolve';
    const sentName = `${ name }/${ draft.key }`;
    // an answer leaves its line as it is sent: words typed on in there are the next one, not this one again
    if (isAnswer && !name.endsWith(draft.key)) {
      moveDraft(name, sentName, draft);
      send(sentName, draft);
    } else send(name, draft);

    return true;
  };

  return {
    /** why the one on its way did not land yet */
    held:       onTheWay.size > 0 ? held : undefined,
    /** these words go out by themselves, now or once nothing holds them up */
    isOnTheWay: (key: string) => onTheWay.has(key),
    /** why a write was refused */
    refused,
    saveLine,
    write,
  };
};

const writeOf = ({ key, kind, text, to }: Draft): CommentWrite =>
  'comment' in to
    ? {
        comment: to.comment,
        id:      key,
        kind:    kind === 'open' ? 'reply' : kind,
        text,
      }
    : { address: to.address, board: to.board, id: key, kind: 'open', text };

const idsOf = (writes: unknown) =>
  ((writes ?? []) as readonly CommentWrite[]).map(({ id }) => id);
