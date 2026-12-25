import { newsFetch } from './news.ts';
import { gameDetailFetch, libraryFetch, profileFetch } from './psn.ts';
import { resolverExplain, resolverInstall } from './resolver.ts';
import { statsFetch, statsSync } from './stats.ts';
import {
  gameDetailFetch as steamGameDetailFetch,
  gamesFetch as steamGamesFetch,
  profileFetch as steamProfileFetch,
  wishlistFetch as steamWishlistFetch,
} from './steam.ts';

const [ command = 'games', arg ] = process.argv.slice(2);

const commands: Record<string, () => Promise<unknown>> = {
  game:  () => gameDetailFetch(String(arg)),
  games: async () => {
    const { games } = await libraryFetch();

    return arg ? games.slice(0, Number(arg)) : games;
  },
  news:         () => newsFetch({ commit: false }),
  profile:      profileFetch,
  snapshot:     () => newsFetch({ commit: true }),
  stats:        async () => (await statsFetch()).archive,
  // The scan's result is the operation, not the payload — `stats` prints rows.
  'stats-sync': async () => {
    const archive = await statsSync();

    return { ...archive, trophies: archive.trophies.length };
  },
  'steam-game':     () => steamGameDetailFetch(String(arg)),
  'steam-games':    steamGamesFetch,
  'steam-profile':  steamProfileFetch,
  'steam-wishlist': steamWishlistFetch,
};

const run = commands[ command ];
if (!run) {
  console.error(
    `unknown command "${ command }" — one of: ${ Object.keys(commands).join(', ') }`,
  );
  process.exit(1);
}

resolverInstall();

try {
  console.log(JSON.stringify(await run(), null, 2));
} catch (error) {
  const explained = resolverExplain(error);
  if (!explained) throw error;
  console.error(explained);
  process.exit(1);
}
