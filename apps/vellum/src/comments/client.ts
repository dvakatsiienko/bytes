import { useRef, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';

import type { CommentWrite, Written } from '../../wire/index.ts';
import { jobApi } from '../../wire/index.ts';
import type { Draft } from '@/comments/drafts.ts';
import {
  draftOf,
  dropDraft,
  moveDraft,
  settleDraft,
} from '@/comments/drafts.ts';
import { jobKey, post, untilHeard, WRITES } from '@/http';

/**
 * What dima says about comments, one write after another, each sent until the
 * server has it. A write carries its own id, so one that landed unheard adds
 * nothing the second time.
 */
export const useWriteComment = (job: string) => {
  const queryClient = useQueryClient();
  const [ held, setHeld ] = useState<string | null>(null);
  const { error, isPending, mutateAsync } = useMutation({
    mutationFn: async (writes: readonly CommentWrite[]) => {
      const written = await untilHeard(
        () => post<Written[]>(jobApi(job, 'comments'), { by: 'dima', writes }),
        setHeld,
      );
      const refused = written.flatMap((one) => ('why' in one ? one.why : []));
      if (refused.length > 0) throw new Error(refused.join(', '));
    },
    networkMode: 'always',
    // awaited: what he wrote counts as on its way until the list shows it
    onSettled:   () => {
      setHeld(null);

      return queryClient.invalidateQueries({ queryKey: jobKey(job) });
    },
    scope: WRITES,
  });
  // a line is left more than once: by its press, its blur and its end; the words go once
  const onTheWay = useRef(new Set<string>());
  const write = async (...writes: CommentWrite[]) => {
    for (const { id } of writes) onTheWay.current.add(id);
    try {
      await mutateAsync(writes);

      return true;
    } catch {
      // `error` says it
      return false;
    } finally {
      for (const { id } of writes) onTheWay.current.delete(id);
    }
  };

  const send = (name: string, draft: Draft) => {
    if (onTheWay.current.has(draft.key)) return;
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
    /** why the last write was refused */
    error:      error?.message,
    /** why the one on its way did not land yet */
    held:       isPending ? held : null,
    /** these words are going out right now, and nothing holds them up */
    isOnTheWay: (key: string) =>
      isPending && held === null && onTheWay.current.has(key),
    isPending,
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
