import {
  focusManager,
  QueryCache,
  QueryClient,
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';

import {
  type Game,
  GAME_UNKNOWN,
  type GameDetail,
  NPSSO_INVALID,
  type NpssoStatus,
  type Profile,
  type Settings,
  type TrophyArchive,
} from '../../shared/types.ts';
import { countTotal } from '../helpers/stats.ts';

/**
 * A renewed NPSSO has to reach a tab that stayed open through the dead one.
 * The paste may happen anywhere — another tab, the phone — so this tab hears
 * about it only from its own next request. Two things make that request happen
 * and make it count:
 *
 * - a PSN-backed success heals every query still holding the dead-token error. Without
 *   it the header kept «PSN sign-in expired» after /campaign had already
 *   refetched the library fine: the profile query sits in the always-mounted
 *   layout, so a route switch never refetched it (reproduced 2026-09-28).
 * - `useProfile` polls once a minute while the token is dead, so an idle tab
 *   recovers with no click at all.
 *
 * staleTime is well under the API's 60s memo so returning to the tab actually
 * refetches; inside that window it answers from our own cache, never PSN.
 * retry is deliberately low: the server cache stores successes only, so every
 * retry replays the full PSN scan against a rate-limited API.
 */
export const queryClientCreate = () => {
  /** An equal answer keeps its object, so another object is a change. */
  let lastGames: unknown;
  const client: QueryClient = new QueryClient({
    defaultOptions: {
      queries: {
        refetchOnWindowFocus: true,
        // Neither a dead token nor a game nobody has is a blip: asked again, they
        // only spend a second PSN call.
        retry:                (failures, error) =>
          failures < 1 &&
          error.message !== NPSSO_INVALID &&
          !isGameUnknown(error),
        staleTime: STALE_MS,
      },
    },
    queryCache: new QueryCache({
      // Only a PSN-backed success proves the token works again: /stats and
      // /settings answer from the store with PSN down, and healing on them
      // spent a refused NPSSO exchange per stuck query on every such fetch.
      // /games can answer from the store too, on a dead token: that costs the
      // profile one refused refetch per library poll, and heals it for real.
      onSuccess: (data, query) => {
        const key = String(query.queryKey[ 0 ]);
        if (PSN_KEYS.has(key))
          client.invalidateQueries({ predicate: isNpssoDead });
        if (key !== 'games') return;
        const hasChanged = query.state.data !== lastGames;
        lastGames = query.state.data;
        libraryFollow(client, data as Game[], hasChanged);
      },
    }),
  });

  return client;
};

/**
 * Refetch on window `focus` as well as on `visibilitychange`, which is all
 * react-query v5 listens to. A tab left visible on a second monitor never fires
 * that one — not on a desktop app switch, not on a url-bar click — so a trophy
 * earned while the tab sat there never showed. Both events can land together;
 * the second finds the first's fetch in flight and joins it.
 */
export const focusListen = (target: EventTarget) => {
  focusManager.setEventListener((handleFocus) => {
    const handleEvent = () => handleFocus();

    for (const type of FOCUS_EVENTS) target.addEventListener(type, handleEvent);

    return () => {
      for (const type of FOCUS_EVENTS)
        target.removeEventListener(type, handleEvent);
    };
  });

  return () => focusManager.setEventListener(() => undefined);
};

/**
 * The pages beside the library follow each read of it, so a tab left open shows
 * a new trophy everywhere. They have no poll of their own: right behind the
 * library the server still remembers the list, and the archive's refresh compares
 * with it for free; on a clock of their own it would ask PSN for the list again.
 *
 * The archive is asked for only after a change or a trophy of the last hour: a
 * title PSN never sends whole costs it two calls at every read, for good.
 *
 * The open game costs three PSN calls a read, so only a change of its own row
 * asks for it.
 */
const libraryFollow = (
  client: QueryClient,
  games: Game[],
  hasChanged: boolean,
) => {
  // A read that began before the tab was hidden may end after it.
  if (!focusManager.isFocused()) return;

  const isStatsDue = hasChanged || games.some(isFresh);

  client.refetchQueries({
    predicate: ({ queryKey: [ key, id ], state }) => {
      if (state.fetchStatus !== 'idle') return false;
      if (key === 'stats')
        return isStatsDue && Date.now() - state.dataUpdatedAt > STALE_MS;
      if (key !== 'game') return false;

      const open = state.data as GameDetail | undefined;
      const row = games.find((game) => game.id === (open?.id ?? id));
      if (!open) return Boolean(row) && isGameUnknown(state.error);
      // A first launch gives a bought game a row under another id. Asking for one with no trophies costs PSN nothing.
      if (!row) return open.source === 'psn-purchased';

      return trophySign(open) !== trophySign(row) || isListBehind(open);
    },
    type: 'active',
  });
};

/** What a trophy moves in a row. The hours are left out: they move, or go missing, with nothing new to read; a game never started has nothing else. */
const trophySign = ({
  defined,
  earned,
  lastPlayedAt,
  playedAt,
  source,
}: Game) =>
  JSON.stringify([
    [ defined, earned ].map(countTotal),
    lastPlayedAt,
    source === 'psn-purchased' ? playedAt : source,
  ]);

/**
 * PSN counts a new trophy before its list has it, so the row alone would call
 * the game read. Asked for again within the hour only: some lists never agree.
 */
const isListBehind = (game: GameDetail) =>
  game.trophies.filter((trophy) => trophy.earned).length <
    countTotal(game.earned) && isFresh(game);

/** PSN's own lists settle well within it. */
const isFresh = ({ lastPlayedAt }: Game) =>
  Date.now() - Date.parse(lastPlayedAt) < 3_600_000;

const STALE_MS = 10_000;

const FOCUS_EVENTS = [ 'focus', 'visibilitychange' ] as const;

/**
 * A visible tab re-asks PSN this often with no event at all — a tab parked on a
 * second monitor gets no focus either. Never under the server's 60s memo: a
 * faster poll would only read the same cached answer back.
 */
const VISIBLE_POLL_MS = 5 * 60_000;

/** The queries whose answer comes from PSN itself. */
const PSN_KEYS = new Set([ 'game', 'games', 'profile' ]);

export const isGameUnknown = (error: Error | null) =>
  error?.message === GAME_UNKNOWN;

const isNpssoDead = (query: { state: { error: Error | null } }) =>
  query.state.error?.message === NPSSO_INVALID;

/** One PSN call a minute while the token is dead; paused in a hidden tab. */
const DEAD_POLL_MS = 60_000;

/**
 * Read as text first, parse second. Our own errors answer in JSON, but a
 * platform failure does not — Vercel's FUNCTION_INVOCATION_FAILED is plain
 * text, and parsing before the `ok` check turned that into a SyntaxError that
 * hid the real cause. Measured against production on 2026-09-04.
 */
const apiCall = async <T>(
  path: string,
  method = 'GET',
  sent?: unknown,
): Promise<T> => {
  const res = await fetch(`/api${ path }`, {
    ...(sent === undefined ? {} : { body: JSON.stringify(sent) }),
    // The admin session is an HttpOnly cookie on this same origin.
    credentials: 'same-origin',
    ...(sent === undefined
      ? {}
      : { headers: { 'content-type': 'application/json' } }),
    method,
  });
  const body = await res.text();

  let payload: unknown;
  try {
    payload = JSON.parse(body);
  } catch {
    payload = null;
  }

  if (!res.ok) throw new Error(errorRead(payload) ?? bodyRead(body, res));
  if (payload === null)
    throw new Error(`${ path } answered ${ res.status } with a non-JSON body`);

  return payload as T;
};

/** The `{ error }` shape every route of ours uses for a failure. */
const errorRead = (payload: unknown) => {
  if (typeof payload !== 'object' || payload === null) return null;
  const { error } = payload as { error?: unknown };

  return typeof error === 'string' ? error : null;
};

/** Whatever the platform said, trimmed to something a toast can hold. */
const bodyRead = (body: string, res: Response) =>
  body.trim().slice(0, 200) || res.statusText || `HTTP ${ res.status }`;

const apiGet = <T>(path: string) => apiCall<T>(path);
const apiPost = <T>(path: string, sent?: unknown) =>
  apiCall<T>(path, 'POST', sent);

export const profileOptions = queryOptions({
  queryFn:         () => apiGet<Profile>('/profile'),
  queryKey:        [ 'profile' ],
  // Both paused in a hidden tab: `refetchIntervalInBackground` stays false.
  refetchInterval: (query) =>
    isNpssoDead(query) ? DEAD_POLL_MS : VISIBLE_POLL_MS,
});

export const useProfile = () => useQuery(profileOptions);

export const gamesOptions = queryOptions({
  queryFn:         () => apiGet<Game[]>('/games'),
  queryKey:        [ 'games' ],
  refetchInterval: VISIBLE_POLL_MS,
});

export const useGames = () => useQuery(gamesOptions);

export const gameOptions = (gameId: string | null) =>
  queryOptions({
    enabled: Boolean(gameId),
    queryFn: () =>
      apiGet<GameDetail>(`/games/${ encodeURIComponent(gameId ?? '') }`),
    queryKey:             [ 'game', gameId ],
    // «Not found» is an answer, so only a new visit asks for it again.
    refetchOnReconnect:   (query) => !isGameUnknown(query.state.error),
    refetchOnWindowFocus: (query) => !isGameUnknown(query.state.error),
  });

export const useGame = (gameId: string | null) => useQuery(gameOptions(gameId));

export const statsOptions = queryOptions({
  queryFn:  () => apiGet<TrophyArchive>('/stats'),
  queryKey: [ 'stats' ],
});

export const useStats = () => useQuery(statsOptions);

/**
 * Public on purpose — the charts read it with no cookie. Only the admin page
 * writes, through `useSettingsSave`.
 */
export const settingsOptions = queryOptions({
  queryFn:  () => apiGet<Settings>('/settings'),
  queryKey: [ 'settings' ],
});

export const useSettings = () => useQuery(settingsOptions);

/* Admin */

/**
 * Never 401s — it answers `{ authed }` either way, so the page picks a screen
 * from data instead of from a thrown error. `staleTime: 0` so signing in or
 * out is reflected the moment the mutation invalidates it.
 */
const adminSessionOptions = queryOptions({
  queryFn:   () => apiGet<{ authed: boolean }>('/admin/session'),
  queryKey:  [ 'admin', 'session' ],
  retry:     false,
  staleTime: 0,
});

export const useAdminSession = () => useQuery(adminSessionOptions);

/** Every title, hidden ones included, each carrying its `hidden` flag. */
const adminGamesOptions = (enabled: boolean) =>
  queryOptions({
    enabled,
    queryFn:  () => apiGet<Game[]>('/games?all=1'),
    queryKey: ADMIN_GAMES_KEY,
  });

export const useAdminGames = (enabled: boolean) =>
  useQuery(adminGamesOptions(enabled));

/**
 * How old the stored NPSSO is, and how long the dead ones lasted. Read-only:
 * the measuring is the server's, and this only reports it.
 */
const npssoStatusOptions = (enabled: boolean) =>
  queryOptions({
    enabled,
    queryFn:  () => apiGet<NpssoStatus>('/admin/token'),
    queryKey: [ 'admin', 'token' ],
  });

export const useNpssoStatus = (enabled: boolean) =>
  useQuery(npssoStatusOptions(enabled));

export const useAdminLogin = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (credentials: { email: string; password: string }) =>
      apiPost<{ ok: true }>('/admin/login', credentials),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ADMIN_KEY }),
  });
};

export const useAdminLogout = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: () => apiPost<{ ok: true }>('/admin/logout'),
    onSuccess:  () => queryClient.invalidateQueries({ queryKey: ADMIN_KEY }),
  });
};

/** The server echoes the saved settings, so the cache takes them directly. */
export const useSettingsSave = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (settings: Settings) =>
      apiPost<Settings>('/admin/settings', settings),
    onSuccess: (saved) =>
      queryClient.setQueryData(settingsOptions.queryKey, saved),
  });
};

/**
 * Takes the rows to flip, never the whole set: the set is derived here, from
 * the cache, at the moment the request fires.
 *
 * ⚠️ Both halves of that are load-bearing. Deriving in the component reads a
 * value from the last render, so two fast toggles both computed from the same
 * starting set and the second silently undid the first. And a failure takes back
 * only the rows its own press moved: restoring a snapshot of the list erases, or
 * brings back, what other presses did — which is how the admin once showed rows
 * hidden that the store never held.
 */
export const useHiddenSave = () => {
  const queryClient = useQueryClient();

  return useMutation({
    // The intent travels, not a finished set: the server owns the auto-hide
    // rule, so only it can tell which of the two lists an id belongs in.
    mutationFn: (flip: HiddenFlip) =>
      apiPost<HiddenLists>('/admin/hidden', flip),
    mutationKey: HIDDEN_KEY,
    // One flip at a time. The server reads both lists and writes them back
    // whole, so two flips in flight on two instances could lose one.
    scope:       { id: 'hidden' },
    onMutate:    async (flip) => {
      await queryClient.cancelQueries({ queryKey: ADMIN_GAMES_KEY });

      const flipping = new Set(flip.ids);
      // Not every id sent: a bulk press also carries rows already in that state.
      const moved = (queryClient.getQueryData<Game[]>(ADMIN_GAMES_KEY) ?? [])
        .filter(
          (game) => flipping.has(game.id) && Boolean(game.hidden) !== flip.hide,
        )
        .map((game) => game.id);

      hiddenPaint(queryClient, moved, flip.hide);

      return { moved };
    },
    onError: (_error, flip, context) =>
      hiddenPaint(queryClient, context?.moved ?? [], !flip.hide),
    // Once, when the last queued flip is done: a refetch between two would bring
    // the waiting row back to its old state.
    onSettled: () => {
      if (queryClient.isMutating({ mutationKey: HIDDEN_KEY }) > 1) return;
      appRefetch(queryClient);
    },
  });
};

/** Marks these rows in the cached list, ahead of the server's answer. */
const hiddenPaint = (
  queryClient: QueryClient,
  ids: string[],
  hidden: boolean,
) => {
  const painted = new Set(ids);

  queryClient.setQueryData<Game[]>(ADMIN_GAMES_KEY, (games) =>
    games?.map((game) => (painted.has(game.id) ? { ...game, hidden } : game)),
  );
};

const HIDDEN_KEY = [ 'admin', 'hidden' ] as const;

export interface HiddenFlip {
  hide: boolean;
  ids:  string[];
}

/** Both halves of the hide state — each holds a deviation from the rule. */
interface HiddenLists {
  hidden: string[];
  shown:  string[];
}

/**
 * A new token invalidates everything, not just the admin keys: repairing the
 * NPSSO is what makes the rest of the app work again, and it should recover
 * without a reload.
 */
export const useNpssoSave = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (npsso: string) =>
      apiPost<{ ok: true }>('/admin/npsso', { npsso }),
    onSuccess: () => appRefetch(queryClient),
  });
};

const ADMIN_KEY = [ 'admin' ] as const;
const ADMIN_GAMES_KEY = [ 'admin', 'games' ] as const;

/**
 * Everything the change could have altered, minus the admin session itself.
 * A bare `invalidateQueries()` also resets that one, and the admin screen
 * flickers back through its pending state — which throws away the filter and
 * the page size the owner was mid-way through using. Measured 2026-09-10.
 */
const appRefetch = (queryClient: QueryClient) =>
  queryClient.invalidateQueries({
    predicate: (query) =>
      !(query.queryKey[ 0 ] === 'admin' && query.queryKey[ 1 ] === 'session'),
  });
