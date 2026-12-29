import { useEffect, useEffectEvent } from 'react';
import { queryOptions, useQuery } from '@tanstack/react-query';
import { Button } from '@ui/kit/components/button';

import type { Health } from '../../wire/index.ts';
import { useNoteDrafts, useNotesKept } from '@/asks';
import { usePartsKept } from '@/blueprint';
import { useLineDrafts, useLinesKept } from '@/comments';
import { api, isTold } from '@/http';
import { useOutbox } from '@/outbox';
import { isInHand } from '@/pictures';
import { errorText } from '@/shell/section';

/**
 * The server hands out a newer page than this one. With no line open it is
 * loaded by itself, in a quiet moment; words in a line are his, so it only says so.
 * A hidden tab waits for no line whose words the browser keeps, but the one with the cursor: they stand in it again.
 */
export const NewBuild = () => {
  const next = useNewerPage(healthOptions);
  const isOld = next !== undefined;
  const drafts = [
    ...Object.values(useNoteDrafts()),
    ...Object.values(useLineDrafts()),
  ];
  const hasWords = drafts.some(({ text }) => text.trim() !== '');

  const pictures = drafts.flatMap((draft) =>
    'pictures' in draft ? (draft.pictures ?? []) : [],
  );
  const areWordsKept = [ useNotesKept(), useLinesKept(), usePartsKept() ].every(
    Boolean,
  );

  // a press the browser had no room for lives as long as this page does
  const { isKept, presses } = useOutbox();
  const isEditing = presses.some(
    (press) => press.call === 'edit' && press.refused === undefined,
  );

  const loadWhenQuiet = useEffectEvent(async (quietSince: () => number) => {
    const isQuiet = () =>
      (!hasWords || document.hidden) &&
      areWordsKept &&
      !pictures.some(isInHand) &&
      isKept &&
      !isEditing &&
      !document.activeElement?.matches('textarea, input') &&
      // his hands in a live screen are never heard out here, what he draws or points at is in no line yet, and how the rest
      // stands aside for a part he put beside an open level is in no file; what he can still undo to, and why a picture was
      // not added, are in this page alone
      !document.querySelector(
        '.lens-screen-live, .lens-pointing, [data-awake], [data-in-hand], [data-tool], [data-pointing], [data-typed], [data-stands-aside], [data-undo] > *, [data-refused]',
      ) &&
      Date.now() - quietSince() >= QUIET_MS;
    // once a build: a page that comes back old would load for ever
    if (!isQuiet() || sessionStorage.getItem(LOADED) === next) return;
    // the build is known from before; the server may be gone since, and a dead one hands out no page
    const now = await api<Health>('/api/health').catch(() => undefined);
    if (now?.page !== next || !isQuiet()) return;
    sessionStorage.setItem(LOADED, next ?? '');
    location.reload();
  });
  useEffect(() => {
    if (!isOld) return;
    let lastTouch = Date.now();
    const touch = () => {
      lastTouch = Date.now();
    };

    for (const name of TOUCHES) window.addEventListener(name, touch, true);

    const timer = setInterval(() => loadWhenQuiet(() => lastTouch), 500);

    return () => {
      clearInterval(timer);

      for (const name of TOUCHES) window.removeEventListener(name, touch, true);
    };
  }, [ isOld ]);

  return isOld ? (
    // under the head and the row below it: nothing there may lie over its button
    <output className = 'slab fixed top-32 left-1/2 z-20 flex -translate-x-1/2 items-center gap-3 rounded-2xl py-1.5 pr-1.5 pl-3.5 text-sm'>
      <span>
        <span className = 'font-medium'>a new version is here</span>
        { hasWords ? '; your words stay in their line' : null }
        { isKept ? null : '; save what is not saved first' }
      </span>
      <Button
        className = 'key h-9 rounded-xl'
        variant = 'ghost'
        onClick = { () => location.reload() }>
        load it
      </Button>
    </output>
  ) : null;
};

/** the build the server hands out, when it is not this page's own */
const useNewerPage = (options: typeof healthOptions) => {
  const { data } = useQuery(options);

  // vite's own server gives a page no code
  return OWN && data?.page && data.page !== OWN ? data.page : undefined;
};

/** why a read failed. A page from before the server's build may not understand what it reads, and a new one does */
export const useReadError = (error: unknown) => {
  // asked for by `NewBuild` alone
  const isOld =
    useNewerPage({ ...healthOptions, refetchInterval: false }) !== undefined;

  return isOld && !isTold(error) ? OLD_PAGE : errorText(error);
};
export const OLD_PAGE = 'this page is older than vellum, load the new one';

const ASK_MS = 10_000;
export const healthOptions = queryOptions({
  networkMode:                 'always',
  queryFn:                     () => api<Health>('/api/health'),
  queryKey:                    [ 'health' ],
  refetchInterval:             ASK_MS,
  refetchIntervalInBackground: true,
  retry:                       false,
});
const OWN: unknown = import.meta.env.VITE_PAGE_CODE;
const LOADED = 'loaded-for-build';
/** nothing is taken from under his hands */
const QUIET_MS = 3000;
const TOUCHES = [ 'keydown', 'pointerdown', 'pointermove', 'wheel' ] as const;
