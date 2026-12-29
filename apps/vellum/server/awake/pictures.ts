import { createHash, randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';

import type { Theme } from '../../wire/index.ts';
import { browse } from '../browser.ts';
import { createTurns } from '../turns.ts';
import { writeWhole } from '../write-whole.ts';
import { stampOf } from './awake.ts';
import type { Asked, openAwake } from './awake.ts';
import type { FoundScreen } from './find-screen.ts';

/**
 * The pictures of screens of designs, light and dark apart, kept beside a blueprint's
 * edits and never in a repo. One is taken only while its screen is in view: the
 * first at once, a new one when a file the screen asked for was saved and all of
 * them have been still for a while. A picture stays until the new one is whole.
 */
export const openPictures = (awake: ReturnType<typeof openAwake>) => {
  const inTurn = createTurns();
  /** by its file */
  const watched = new Map<string, Watched>();
  let session = newSession();
  let waiting = 0;
  let timer: ReturnType<typeof setInterval> | undefined;

  const take = async (one: Watched) => {
    const { screen, origin, theme } = one;
    const key = awake.wake(screen);
    const made = `${ one.path }.new.png`;
    let asked: Asked = new Map();
    const ask = (args: string[]) => browse(session, args, STEP_MS);
    try {
      // never the blueprint's own folder: it may have a new name by now
      await mkdir(dirname(one.path)).catch(unlessThere);
      const scale = Math.min(1, MOST_PX / Math.max(screen.w, screen.h));
      await ask([
        'set',
        'viewport',
        ...[ Math.round(screen.w), Math.round(screen.h), scale ].map(String),
      ]);
      await ask([ 'set', 'media', theme ]);
      await ask([ 'open', `${ origin }/awake/${ key }/` ]);
      await ask([ 'wait', '[data-screen="drawn"]' ]);
      await ask([ 'screenshot', made ]);
    } catch (error) {
      await rm(made, { force: true });
      // a page that runs on in there would hold up every screen after it
      const stuck = session;
      session = newSession();
      void browse(stuck, [ 'close' ]).catch(() => undefined);
      throw error;
    } finally {
      asked = awake.sleep(key);
      // a try that never got to the screen knows nothing new of its files
      if (asked.size > 0) one.asked = Object.fromEntries(asked);
    }
    const of: Taken = {
      at:    Date.now(),
      asked: Object.fromEntries(asked),
      page:  pageOf(screen),
    };
    if (isGone(screen)) return rm(made, { force: true });
    // a death between the two only has it taken again
    await rename(made, one.path);
    await writeTaken(one.path, of);
    one.taken = of;
  };

  const look = () => {
    const now = Date.now();

    for (const [ path, one ] of watched) {
      if (one.isWaiting) continue;
      if (now > one.until) {
        watched.delete(path);
        continue;
      }
      if (!isDue(one, now)) continue;
      one.isWaiting = true;
      waiting += 1;
      // its turn may come long after he left it
      inTurn(async () => {
        if (Date.now() > one.until) return;
        await take(one);
        one.onNew();
      })
        .catch((error: unknown) => {
          // said once, and tried again when a file changes or after a while
          const { failed } = one;
          const of = asOne(pageOf(one.screen), one.asked);
          one.failed = {
            at:    Date.now(),
            of,
            times: failed?.of === of ? failed.times + 1 : 1,
          };
          console.error(
            `vellum: ${ one.screen.design }/${ one.screen.file }: ${ error instanceof Error ? error.message : String(error) }`,
          );
        })
        .finally(() => {
          one.isWaiting = false;
          waiting -= 1;
          // a screen that never rests would run on in there
          if (waiting === 0)
            inTurn(async () => {
              if (waiting === 0)
                await browse(session, [ 'close' ]).catch(() => undefined);
            });
        });
    }
    if (watched.size === 0) {
      clearInterval(timer);
      timer = undefined;
    }
  };

  return {
    /** he looks at it now, and tells so again while he does */
    inView: async (dir: string, says: string, seen: Seen) => {
      const path = pathOf(dir, says, seen.theme);
      const known = watched.get(path);
      const until = Date.now() + IN_VIEW_MS;
      if (known) Object.assign(known, seen, { until });
      else {
        const taken = await readTaken(path);
        if (!watched.has(path))
          watched.set(path, {
            ...seen,
            asked:     taken?.asked ?? {},
            isWaiting: false,
            now:       '',
            path,
            since:     0,
            taken,
            until,
          });
      }
      timer ??= setInterval(look, LOOK_MS).unref();
      look();
    },
    stop: () => clearInterval(timer),
  };
};

const newSession = () =>
  `vellum-screens-${ process.pid }-${ randomUUID().slice(0, 4) }`;

/** its files, and since when they are as they are; true when the picture shows something older */
const isDue = (one: Watched, now: number) => {
  const { screen, taken } = one;
  if (isGone(screen)) return false;
  const is = asOne(
    pageOf(screen),
    Object.fromEntries(
      Object.keys(one.asked).map((file) => [ file, stampOf(file) ]),
    ),
  );
  if (is !== one.now) {
    one.now = is;
    one.since = now;
  }
  if (
    one.failed?.of === is &&
    now - one.failed.at <
      Math.min(AGAIN_MS * 2 ** (one.failed.times - 1), LATEST_MS)
  )
    return false;
  if (!taken) return true;

  return is !== asOne(taken.page, taken.asked) && now - one.since >= STILL_MS;
};
/** a page and its files, each with its stamp, to compare with another time */
const asOne = (page: string, asked: Taken[ 'asked' ]) =>
  [
    page,
    ...Object.entries(asked).map(([ file, stamp ]) => `${ file } ${ stamp }`),
  ].join('\n');

/** the same file name in another folder is another page */
const pageOf = ({ dir, h, w }: FoundScreen) => `${ w } ${ h } ${ dir }`;
/** what stands under a key once its file is gone is no page: its last picture stays */
const isGone = ({ dir, file }: FoundScreen) => !existsSync(join(dir, file));

/** since when a screen is missed: a file beside its pictures, made the first time it is not found and gone once it is back */
export const goneSince = async (dir: string, says: string, isGone: boolean) => {
  const note = `${ stemOf(dir, says) }.gone`;
  if (!isGone) {
    await rm(note, { force: true });

    return undefined;
  }
  // two looks at once: the first one's stays
  await writeFile(note, '', { flag: 'wx' }).catch(() => undefined);

  return (await stat(note).catch(() => undefined))?.mtimeMs ?? Date.now();
};

/** where a picture lies: by the words of the part, so two parts that show one screen share it, and a screen that is gone keeps it */
export const pathOf = (dir: string, says: string, theme: Theme) =>
  `${ stemOf(dir, says) }-${ theme }.png`;
const stemOf = (dir: string, says: string) =>
  join(dir, createHash('sha1').update(says).digest('hex').slice(0, 16));

/** when each picture of a screen was taken */
export const picturesOf = async (dir: string, says: string) =>
  Object.fromEntries(
    (
      await Promise.all(
        ([ 'dark', 'light' ] as const).map(async (theme) => {
          const taken = await readTaken(pathOf(dir, says, theme));

          return taken ? [ [ theme, taken.at ] as const ] : [];
        }),
      )
    ).flat(),
  );

const unlessThere = (error: NodeJS.ErrnoException) => {
  if (error.code !== 'EEXIST') throw error;
};

/** a picture with no such file, or one nobody can read, is taken again */
const readTaken = async (path: string): Promise<Taken | undefined> => {
  try {
    return JSON.parse(await readFile(`${ path }.json`, 'utf8')) as Taken;
  } catch {
    return undefined;
  }
};
const writeTaken = (path: string, taken: Taken) =>
  writeWhole(`${ path }.json`, JSON.stringify(taken));

/** the long side of a picture; it is shown far smaller */
const MOST_PX = 2400;
/** a screen that never loads is taken as it is after 8 s; one that lets nothing through by now is given up */
const STEP_MS = 12_000;
const LOOK_MS = 1000;
const STILL_MS = 5000;
/** a page tells what he looks at more often than this */
const IN_VIEW_MS = 15_000;
/** and twice as long each time after: a screen that never gives one takes its turn from the others */
const AGAIN_MS = 60_000;
const LATEST_MS = 600_000;

/** what a picture was taken of */
interface Taken {
  asked: Record<string, string>;
  at:    number;
  /** its size and the folder it lay in */
  page:  string;
}

interface Seen {
  screen: FoundScreen;
  /** the blueprint's pages are told */
  onNew:  () => void;
  /** this server, as the browser reaches it */
  origin: string;
  theme:  Theme;
}

interface Watched extends Seen {
  /** the files it asked for the last time it was opened, and what each was then */
  asked:     Taken[ 'asked' ];
  /** the last try that gave no picture, and of which page and files that was */
  failed?:   { at: number; of: string; times: number };
  isWaiting: boolean;
  /** its files and its size, as they were at the last look */
  now:       string;
  path:      string;
  /** since when `now` is so */
  since:     number;
  taken:     Taken | undefined;
  until:     number;
}
