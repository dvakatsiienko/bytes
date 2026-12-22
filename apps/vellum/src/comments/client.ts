import { useRef, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';

import type { CommentWrite, Written } from '../../wire/index.ts';
import { jobApi } from '../../wire/index.ts';
import type { Draft } from '@/comments/drafts.ts';
import { draftOf, dropDraft, settleDraft } from '@/comments/drafts.ts';
import { jobKey, post, untilHeard } from '@/http';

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
    scope: { id: 'comments' },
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

  /** the words of a line, once it is left; an empty one says nothing */
  const saveLine = (name: string, kind: 'open' | 'reply' | 'reword') => {
    const draft = draftOf(name);
    if (!draft || onTheWay.current.has(draft.key)) return;
    if (draft.text.trim() === '') {
      dropDraft(name);

      return;
    }
    write(writeOf(draft, kind)).then((isSaved) => {
      if (isSaved) settleDraft(name, draft);
    });
  };

  return {
    /** why the last write was refused */
    error:      error?.message,
    /** why the one on its way did not land yet */
    held:       isPending ? held : null,
    /** a line's words are going out already, on their own */
    isOnTheWay: (key: string) => onTheWay.current.has(key),
    isPending,
    saveLine,
    write,
  };
};

const writeOf = (
  { key, text, to }: Draft,
  kind: 'open' | 'reply' | 'reword',
): CommentWrite =>
  'comment' in to
    ? {
        comment: to.comment,
        id:      key,
        kind:    kind === 'reword' ? 'reword' : 'reply',
        text,
      }
    : { address: to.address, board: to.board, id: key, kind: 'open', text };
