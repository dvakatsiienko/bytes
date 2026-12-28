import { useRef, useState } from 'react';
import {
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';

import { api, type Config, type Engine, type Settings } from '@/api.ts';
import {
  afterHeart,
  changesOf,
  changesSince,
  type Draft,
  draftAfterHeart,
  draftAfterSave,
  unsavedOf,
} from '@/draft.ts';

// the settings the daemon holds, and this page's unsaved edits over them
export const useSettings = () => {
  const queryClient = useQueryClient();
  const saved = useQuery(settingsOptions);
  // a poll with nothing read yet drops its error while it asks again: the last one stands till the settings come
  const [ lastError, setLastError ] = useState<Error>();
  if (saved.error && saved.error !== lastError) setLastError(saved.error);
  // undefined: nothing edited, the page shows the saved settings
  const [ draft, setDraft ] = useState<Draft>();
  // what an answer or a second edit meets before the next render
  const latest = useRef<Draft>(undefined);
  const resets = useRef(0);
  const put = (next: Draft | undefined) => {
    latest.current = next;
    setDraft(next);
  };
  const changes = unsavedOf(draft);
  // a read that left before this answer knows less than it: it starts again
  const write = async (next: (now?: Settings) => Settings | undefined) => {
    const wasReading = queryClient.isFetching({ queryKey: KEY }) > 0;
    await queryClient.cancelQueries({ queryKey: KEY });
    queryClient.setQueryData<Settings>(KEY, next);
    if (wasReading) await queryClient.refetchQueries({ queryKey: KEY });
  };

  // one at a time: the daemon's answers are taken in the order the writes were asked for
  const save = useMutation({
    // what is on screen at the press; a save or a ♥ may land before its turn comes
    mutationFn: async (pressed: Pressed) => {
      if (pressed.resets !== resets.current) return RESET;
      // an earlier save may have left nothing to save
      if (!latest.current) return undefined;
      const { from } = latest.current;
      const patch = changesSince(pressed.config, from.config);
      if (!patch) return undefined;
      const answer = await api.save(patch, from.version);
      if (answer.error !== undefined) {
        if (!unsavedOf(latest.current)) put(undefined);

        return answer;
      }
      await write(() => answer);
      // edits made after a reset were not made over what this saved: their own save is refused as stale
      if (latest.current && pressed.resets === resets.current)
        put(draftAfterSave(latest.current, answer));

      return undefined;
    },
    mutationKey: SAVE,
    scope:       { id: 'settings' },
  });
  const heart = useMutation({
    mutationFn: async (toggle: Heart) => {
      const { engine, isOn, voice } = toggle;
      const answer = await api.heart(engine, voice, isOn);
      if (answer.error !== undefined) return answer;
      await write((now) => now && afterHeart(now, engine, answer));
      if (latest.current) put(draftAfterHeart(latest.current, engine, answer));

      return undefined;
    },
    scope: { id: 'settings' },
  });

  return {
    // the values the edits changed, each counted once
    changes,
    config: draft?.config ?? saved.data?.config,
    count:  changes ? leavesOf(changes) : 0,
    edit:   (change: (config: Config) => Config) => {
      const from =
        latest.current?.from ?? queryClient.getQueryData<Settings>(KEY);
      if (!from) return;
      const config = change(latest.current?.config ?? from.config);
      // an edit taken back by hand is no draft: the page follows the file again. while a save is on its way it still is
      // one, over what that writes
      const isSaving = queryClient.isMutating({ mutationKey: SAVE }) > 0;
      const isEdit = isSaving || changesOf(from.config, config) !== undefined;
      put(isEdit ? { config, from } : undefined);
    },
    error: lastError,
    heart: heart.mutateAsync,
    // back to the file as it is now: every unsaved edit goes, nothing is written
    reset: () => {
      resets.current += 1;
      put(undefined);
      setLastError(undefined);

      return saved.refetch();
    },
    save: async () =>
      draft && changes
        ? save.mutateAsync({ config: draft.config, resets: resets.current })
        : undefined,
    // what the file holds under the edits: a ringed box says what it was
    saved: draft?.from.config ?? saved.data?.config,
  };
};

const KEY = [ 'config' ];
const SAVE = [ 'save' ];
const settingsOptions = queryOptions({
  queryFn:         () => api.config(),
  queryKey:        KEY,
  // the pill, a ♥ from another tab and a hand edit change the file too; an open draft keeps the settings it began from
  refetchInterval: 5000,
  staleTime:       Number.POSITIVE_INFINITY,
});

// a patch's changed values: an object counts what changed inside it, a list or a value counts once
function leavesOf(patch: object): number {
  return Object.values(patch).reduce<number>(
    (sum, value) =>
      sum +
      (value && typeof value === 'object' && !Array.isArray(value)
        ? leavesOf(value)
        : 1),
    0,
  );
}
// the page's own reset dropped the edits before they were sent: no daemon refused anything
const RESET = {
  error:    'the edits were reset before they were sent',
  wasReset: true,
} as const;

interface Pressed {
  config: Config;
  resets: number;
}

interface Heart {
  engine: Engine;
  isOn:   boolean;
  voice:  string;
}
