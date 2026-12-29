import { useEffect, useMemo } from 'react';
import { Outlet, useNavigate, useParams } from '@tanstack/react-router';

import { GameList } from './components/game-list.tsx';
import { GamePanel } from './components/game-panel.tsx';
import { ReadFailed } from './components/read-failed.tsx';
import {
  GAME_SORT_ORDER,
  gamesArrange,
  type GameSort,
  PLATINUM_MODE_ORDER,
  type PlatinumMode,
} from './helpers/game-sort.ts';
import { isGameUnknown, useGame, useGames } from './hooks/queries.ts';
import { useStored } from './hooks/use-stored.ts';

/**
 * Layout for /library — the list persists while the detail route swaps. The
 * arrangement lives here rather than in GameList because the route needs the
 * top of the list to pick a default game.
 */
export const Library = () => {
  const navigate = useNavigate();
  const games = useGames();
  const params = useParams({ strict: false }) as { gameId?: string };

  const [ sort, setSort ] = useStored<GameSort>(
    'library-sort',
    'played',
    GAME_SORT_ORDER,
  );
  const [ platinum, setPlatinum ] = useStored<PlatinumMode>(
    'library-platinum',
    'mixed',
    PLATINUM_MODE_ORDER,
  );

  const arranged = useMemo(
    () => gamesArrange(games.data ?? [], sort, platinum),
    [ games.data, sort, platinum ],
  );

  // Landing on /library with nothing selected opens the top of the list, so the
  // right panel is never empty on arrival or after a reload. `replace` keeps
  // the bare /library out of history — going back would only redirect again.
  const firstId = arranged[ 0 ]?.id;

  useEffect(() => {
    if (params.gameId || !firstId) return;

    navigate({
      params:  { gameId: firstId },
      replace: true,
      to:      '/library/$gameId',
    });
  }, [ params.gameId, firstId, navigate ]);

  return (
    // One column until lg: the two-column track has a 280px floor on the list
    // alone, so below ~700px the pair cannot fit and the page scrolls sideways.
    <main className = 'grid min-h-0 flex-1 gap-5 lg:grid-cols-[minmax(280px,1fr)_1.4fr]'>
      <GameList
        games = { arranged }
        platinum = { platinum }
        selectedId = { params.gameId ?? null }
        sort = { sort }
        total = { games.data?.length ?? null }
        onPlatinumChange = { setPlatinum }
        onSelect = { (gameId) =>
          navigate({ params: { gameId }, to: '/library/$gameId' })
        }
        onSortChange = { setSort }
      />
      <Outlet />
    </main>
  );
};

/** Only reachable while the library loads, fails, or arranges to nothing. */
export const LibraryEmpty = () => {
  const games = useGames();

  if (games.isLoadingError)
    return <ReadFailed what = 'the library' onRetry = { () => games.refetch() } />;

  return (
    <section className = 'panel grid place-items-center text-dim'>
      { games.isPending ? 'loading library…' : 'no titles to show' }
    </section>
  );
};

export const LibraryGame = () => {
  // The route ID, not the URL: /library sits under the pathless `_shell`
  // layout route now, so the URL stayed put and the ID gained a segment.
  const { gameId } = useParams({ from: '/_shell/library/$gameId' });
  const games = useGames();
  const game = useGame(gameId);

  if (game.isLoadingError && isGameUnknown(game.error))
    return (
      <section className = 'panel grid place-items-center text-dim'>
        { game.error.message }
      </section>
    );

  // Most reloads land here and not on the bare /library, so a list that failed
  // beside the game is said, and asked for again, from this panel.
  if (game.isLoadingError)
    return (
      <ReadFailed
        reason = { game.error.message }
        what = { games.isLoadingError ? 'the library' : 'this game' }
        onRetry = { () => {
          if (games.isLoadingError) games.refetch();
          game.refetch();
        } }
      />
    );

  return (
    // The key empties the filter for each game; a refresh of the same one keeps it.
    <GamePanel
      key = { gameId }
      error = { game.error?.message ?? null }
      game = { game.data ?? null }
    />
  );
};
