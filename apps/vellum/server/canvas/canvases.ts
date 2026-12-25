import { existsSync, lstatSync, readdirSync, readFileSync } from 'node:fs';
import { basename, join } from 'node:path';

import { boardsNamedIn, drawParts } from '../../layout/index.ts';
import { canvasName } from '../../wire/index.ts';
import type { CanvasEntry, LostDrawing } from '../../wire/index.ts';
import { InputError } from '../errors.ts';
import { createTurns } from '../turns.ts';
import { openCanvasComments } from './canvas-comments.ts';
import { readCanvas } from './canvas-file.ts';
import { createCanvasStore, shapesOf } from './canvas-store.ts';
import type { ShapeOf } from './canvas-store.ts';
import { carried, isCarried, isSaidOn } from './carry-comments.ts';
import {
  commentsIn,
  copyPictures,
  drawnIn,
  highestIn,
  isAkin,
  isSameDrawing,
  isStore,
  lastIn,
  linesIn,
  moveStore,
  putAside,
  storesIn,
} from './lost-stores.ts';
import { lineOf } from './says.ts';
import { createVersions } from './versions.ts';

/**
 * The canvases of the repos, `<repo>/vellum/<name>.canvas.json`. A name is one
 * canvas in all of them, since a link says no repo; one that two hold opens
 * neither. A request names a canvas and never a path.
 */
export const openCanvases = ({
  data,
  repos,
  shapeOf = () => Promise.resolve(undefined),
}: Places & { shapeOf?: ShapeOf }) => {
  const stores = new Map<string, Promise<Canvas>>();
  const places = repos.map((path) => ({ path, repo: basename(path) }));
  const fileIn = (path: string, name: string) =>
    join(path, FOLDER, `${ name }${ ENDING }`);
  const dirOf = (repo: string, name: string) =>
    join(data ?? '', 'canvases', repo, name);

  const inRepos = (name: string) =>
    // as the folder has it: this mac's disk would open Map for map, and a link says one of them
    places.filter(({ path }) => namesIn(join(path, FOLDER)).includes(name));

  const isIn = (repo: string, name: string) =>
    inRepos(name).some((one) => one.repo === repo);

  const open = (place: Repo, name: string): Promise<Canvas> => {
    const file = fileIn(place.path, name);
    const known = stores.get(file);
    if (known) return known;
    const opened = openAnew(place, name);
    stores.set(file, opened);
    // the next look tries again
    opened.catch(() => stores.delete(file));

    return opened;
  };
  const openAnew = async ({ path, repo }: Repo, name: string) => {
    const file = fileIn(path, name);
    if (!isStore(dirOf(repo, name))) {
      await takeMoved({ path, repo }, name);
      await skipGiven({ path, repo }, name);
    }
    const store = createCanvasStore({
      dir:    dirOf(repo, name),
      file,
      isLink: () => isLinked(path, file),
      shapeOf,
    });
    const canvas = {
      comments: openCanvasComments(
        join(dirOf(repo, name), 'comments.jsonl'),
        () => store.read(),
        (ids) => store.onceThere(ids),
        (between) => store.drawnByHim(between),
      ),
      name,
      picturesDir: join(dirOf(repo, name), 'boards'),
      repo,
      store,
    };
    // it runs before any call: everything of a store is one after another
    await store.start();

    return canvas;
  };

  /** the stores whose drawing has no file any more */
  const withNoFile = () =>
    places.flatMap((place) => {
      const names = new Set(namesIn(join(place.path, FOLDER)));

      return storesIn(join(data ?? '', 'canvases', place.repo)).flatMap(
        (name) =>
          canvasName.safeParse(name).success &&
          !names.has(name) &&
          isStore(dirOf(place.repo, name))
            ? [{ ...place, dir: dirOf(place.repo, name), name }]
            : [],
      );
    });
  /** nobody has it open while its folder goes elsewhere */
  const letGo = async ({ path }: Repo, name: string) => {
    const file = fileIn(path, name);
    const canvas = await stores.get(file)?.catch(() => undefined);
    await canvas?.comments.letGo();
    // an edit on its way would make a new store there after this one is gone
    await canvas?.store.read();
    stores.delete(file);
  };
  /** git took its file to another repo: the very same drawing by the same name, so its edits and comments come along */
  const takeMoved = async (place: Repo, name: string) => {
    const file = fileIn(place.path, name);
    const lost = withNoFile().filter((one) => one.name === name);
    if (lost.length === 0) return;
    const drawn = await drawnSoon(place, file);
    // one with nothing in it is like any other such one
    if (!drawn || drawn.size === 0) return;
    const from: Lost[] = [];

    for (const one of lost) {
      const last = await lastIn(one.dir);
      if (last && isSameDrawing(last, drawn)) from.push(one);
    }
    const [ store, ...others ] = from;
    if (!store || others.length > 0) return;
    await letGo(store, name);
    const dir = dirOf(place.repo, name);
    if (!isLinked(place.path, file)) moveStore(store.dir, dir, existsSync(dir));
  };
  /** it may be one of the lost ones: what was said there is on a number, so none of theirs is given to another part here */
  const skipGiven = async (place: Repo, name: string) => {
    const file = fileIn(place.path, name);
    const lost = withNoFile();
    if (lost.length === 0 || !existsSync(file)) return;
    const drawn = await drawnSoon(place, file);
    if (!drawn) return;
    const { keepAbove } = createVersions(dirOf(place.repo, name));

    for (const one of lost)
      if (mayBe({ ...one, last: await lastIn(one.dir) }, name, drawn))
        await keepAbove(await highestIn(one.dir));
  };
  /** the drawings with comments and no file, each as it was last */
  const lostOnes = async () => {
    const all = await Promise.all(
      withNoFile().map(async (one) => ({
        ...one,
        comments: await commentsIn(one.dir),
        last:     await lastIn(one.dir),
      })),
    );

    return all.filter(({ comments }) => comments > 0);
  };
  /** one with no part left is told by its name alone */
  const mayBe = (
    { last, name: was }: { last: Drawn; name: string },
    name: string,
    drawn: NonNullable<Drawn>,
  ) =>
    last !== undefined &&
    (last.size === 0 ? was === name : isAkin(last, drawn));
  /** the ones that this drawing may have been, for somebody to say so: a guess joins nothing */
  const lostFor = async ({
    name,
    repo,
    store,
  }: Canvas): Promise<LostDrawing[]> => {
    const { drawn } = await store.read();
    if (!drawn || !isIn(repo, name)) return [];
    const lost = (await lostOnes()).filter((one) => mayBe(one, name, drawn));
    const isTooLate =
      lost.length > 0 && isSaidOn(await linesIn(dirOf(repo, name)));

    return lost.map(({ comments, name: was, repo: there }) => ({
      comments,
      ...(isTooLate ? { isTooLate } : {}),
      name: was,
      repo: there,
    }));
  };
  /** which store is meant by a name, or by `repo/name`: the ones with comments before the ones with none */
  const lostBy = async (was: string) => {
    const isMeant = ({ name, repo }: Lost) =>
      name === was || `${ repo }/${ name }` === was;
    const withComments = (await lostOnes()).filter(isMeant);

    return withComments.length > 0
      ? withComments
      : withNoFile().filter(isMeant);
  };
  /** somebody says that this one is that one, renamed: it gets all that was said there. What was done there stays behind */
  const joinTo = async (
    canvas: Canvas,
    was: string,
  ): Promise<LostDrawing | { why: string }> => {
    const { name, repo } = canvas;
    const dir = dirOf(repo, name);
    if (!isIn(repo, name))
      return { why: `${ name } has no file now, so nothing is joined to it` };
    // git may take its file away this very moment, and it is not lost to itself
    const [ store, ...others ] = (await lostBy(was)).filter(
      (one) => one.dir !== dir,
    );
    if (!store) {
      // one that went to the other repo has the same name there
      const there = inRepos(was).find(
        (one) => was !== name || one.repo !== repo,
      );
      if (there)
        return {
          why: `${ was } has its file still, in ${ there.repo }: it is another drawing`,
        };

      return {
        why:
          was === name
            ? `${ was } is this very drawing`
            : `nothing lies here of a drawing ${ was }`,
      };
    }
    if (others.length > 0)
      return {
        why: `there were ${ others.length + 1 } drawings ${ was }: say which, ${ [ store, ...others ].map((one) => `${ one.repo }/${ one.name }`).join(' or ') }`,
      };
    if ((await commentsIn(store.dir)) === 0)
      return { why: `nothing was said on ${ store.name }` };
    const { why } = await canvas.store.read();
    if (why !== undefined)
      return {
        why: `${ name } can't be told from its file now, so nothing is joined to it yet: ${ why }`,
      };
    const old = await open(store, store.name);
    try {
      // it is still the one of its name, so what comes now is told to come again, and makes no new store of it
      await old.comments.letGo();
      const comments = await commentsIn(store.dir);
      const had = await linesIn(dir);
      // a death may have cut the last one off before the old store was put away
      const isDone = isCarried(await linesIn(store.dir), had);
      const refused = {
        why: `something was said on ${ name } already, so what was said on ${ store.name } stays where it is`,
      };
      if (!isDone && isSaidOn(had)) return refused;
      await copyPictures(store.dir, dir);
      if (!isDone && !(await tellIn(canvas, old, store.dir))) return refused;
      putAside(store.dir, dir);

      return { comments, name: store.name, repo: store.repo };
    } finally {
      stores.delete(fileIn(store.path, store.name));
    }
  };
  /** false when something was said there already */
  const tellIn = async (canvas: Canvas, old: Canvas, dir: string) => {
    const was = await old.store.read();
    const [ is, lines, { comments }] = await Promise.all([
      canvas.store.read(),
      linesIn(dir),
      old.comments.view(was, true),
    ]);
    const { drawn = new Map() } = is;
    const { drawn: before = new Map() } = was;
    await canvas.store.keepAbove(was.given);

    const came = carried(lines, comments, {
      is:  { ...is, drawn },
      was: { ...was, drawn: before },
    });

    // a call with what he drew here may be there, and stays the later one
    return canvas.comments.tellAnew((had) =>
      isSaidOn(had) ? undefined : came + had,
    );
  };

  /** the canvas, or why there is none by that name */
  const find = async (name: string): Promise<Canvas | { why: string }> => {
    if (data === undefined || repos.length === 0) return { why: NOWHERE };
    if (!canvasName.safeParse(name).success)
      return { why: `${ name } is no canvas name` };
    const found = inRepos(name);
    if (found.length > 1) return { why: twice(name, found) };
    // its file went with a branch: what it was is still here
    const [ place ] =
      found.length > 0
        ? found
        : places.filter(({ repo }) => isStore(dirOf(repo, name)));

    return place ? open(place, name) : { why: `there is no canvas ${ name }` };
  };

  /** a new drawing by this name would take what was said on the one that has another name now */
  const renamedFrom = async (repo: string, name: string) => {
    const lost = (await lostOnes()).find(
      (one) => one.name === name && one.repo === repo,
    );
    if (!lost) return undefined;

    for (const { path, repo: there } of places)
      for (const other of namesIn(join(path, FOLDER))) {
        const file = fileIn(path, other);
        const drawn = isLinked(path, file) ? undefined : await drawnIn(file);
        if (other === name || !drawn || !mayBe(lost, other, drawn)) continue;
        const isTaken = isSaidOn(await linesIn(dirOf(there, other)));

        return `${ name } seems to be ${ other } now, and what was said on it still lies under the old name: take another name${ isTaken ? '' : `, or first run bun run vellum canvas ${ other } join ${ name }` }`;
      }

    return undefined;
  };

  const create = async (
    name: string,
    repo: string,
    draw?: string,
  ): Promise<(Canvas & { ids?: Ids }) | { why: string }> => {
    if (data === undefined || repos.length === 0) return { why: NOWHERE };
    const place = places.find((one) => one.repo === repo);
    if (!place)
      return {
        why: `there is no repo ${ repo } here: ${ places.map((one) => one.repo).join(', ') }`,
      };
    if (isLinked(place.path, fileIn(place.path, name)))
      return { why: `${ name } in ${ repo } is a link, or lies behind one` };
    const [ taken ] = inRepos(name);
    if (taken) return { why: `${ name } is in ${ taken.repo } already` };
    const renamed = await renamedFrom(repo, name);
    if (renamed !== undefined) return { why: renamed };
    const canvas = await open(place, name);
    let ids: Ids | undefined;
    const shapes = await shapesOf(boardsNamedIn(draw ?? ''), shapeOf);
    const isMade = await canvas.store
      .create(
        (highest) => {
          if (draw === undefined) return new Map();
          const drawn = drawParts(draw, highest, shapes);
          if ('refused' in drawn) throw new InputError(drawn.refused);
          ({ ids } = drawn);

          return drawn.canvas;
        },
        () => inRepos(name).length === 0,
      )
      .finally(() => {
        // with no file it is no drawing yet, and one that git brings here later has its own store to bring along
        if (!isIn(repo, name)) stores.delete(fileIn(place.path, name));
      });

    return isMade
      ? { ...canvas, ...(ids ? { ids } : {}) }
      : { why: `${ name } is in ${ inRepos(name)[ 0 ]?.repo ?? repo } already` };
  };
  /** the look for the name and the new file, one canvas after another: two at once would both find it free */
  const inTurn = createTurns();

  return {
    /** `draw` is a parts file: what is wrong with it is thrown, and nothing is made */
    create: (name: string, repo: string, draw?: string) =>
      inTurn(() => create(name, repo, draw)),
    find,
    joinTo: (canvas: Canvas, was: string) => inTurn(() => joinTo(canvas, was)),
    lostFor,
    list:   (): CanvasEntry[] => {
      const all = places.flatMap(({ path, repo }) =>
        namesIn(join(path, FOLDER)).map((name) => ({ name, path, repo })),
      );

      return all
        .map(({ name, path, repo }) => {
          const found = inRepos(name);

          return {
            name,
            repo,
            says: saysIn(path, fileIn(path, name)),
            ...(found.length > 1 ? { why: twice(name, found) } : {}),
          };
        })
        .toSorted((a, b) => (a.name < b.name ? -1 : 1));
    },
    /** when the server starts: an edit a death cut off lands now, not when somebody looks */
    start: async () => {
      if (data === undefined) return;

      for (const { path, repo } of places)
        for (const name of namesIn(join(path, FOLDER)))
          if (existsSync(dirOf(repo, name)))
            await open({ path, repo }, name).catch((error: unknown) =>
              console.error(`vellum: canvas ${ name }: ${ String(error) }`),
            );
    },
  };
};

/** git can hold a link as well as a file, and a drawing is never written through one */
const isLinked = (repo: string, file: string) =>
  [ file, join(repo, FOLDER) ].some((path) =>
    lstatSync(path, { throwIfNoEntry: false })?.isSymbolicLink(),
  );

/** it may be half written this moment, and nobody looks again once it has a store here. Through a link it would be compared with whatever the link names, a lost drawing itself too */
const drawnSoon = async ({ path }: Repo, file: string) => {
  let drawn: Drawn;

  for (let waited = 0; !drawn && waited < LATE_MS; waited += STEP_MS) {
    if (waited > 0) await later(STEP_MS);
    if (isLinked(path, file)) return undefined;
    drawn = await drawnIn(file);
  }

  return drawn;
};

/** nothing for a file git takes away or links this moment, or one that holds no drawing: its own page says why */
const saysIn = (repo: string, file: string) => {
  if (isLinked(repo, file)) return undefined;
  let text = '';
  try {
    text = readFileSync(file, 'utf8');
  } catch {
    return undefined;
  }
  const read = isLinked(repo, file) ? undefined : readCanvas(text);

  return read && 'canvas' in read && read.canvas
    ? lineOf(read.canvas)
    : undefined;
};

/** none where no folder is, or a file has its name; git may take it away this moment */
const namesIn = (dir: string) => {
  try {
    return readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
      entry.isDirectory() ? [] : (canvasNameOf(entry.name) ?? []),
    );
  } catch (error) {
    const { code = '' } = error as NodeJS.ErrnoException;
    if (![ 'ENOENT', 'ENOTDIR' ].includes(code)) throw error;

    return [];
  }
};

/** the canvas a file of the folder holds, if it holds one */
export const canvasNameOf = (file: string) => {
  const name = file.slice(0, -ENDING.length);

  return file.endsWith(ENDING) && canvasName.safeParse(name).success
    ? name
    : undefined;
};

const twice = (name: string, found: readonly Repo[]) =>
  `${ name } is in ${ found.map(({ repo }) => repo).join(' and in ') }: rename one of the two files`;

const NOWHERE =
  'this server draws no canvas: a worktree needs VELLUM_REPOS and VELLUM_DATA, folders of its own';
/** the folder of a repo its drawings lie in */
export const FOLDER = 'vellum';
const ENDING = '.canvas.json';
/** so long a file may be half written, looked at so often */
const LATE_MS = 300;
const STEP_MS = 30;
const later = (ms: number) =>
  new Promise((resolve) => {
    setTimeout(resolve, ms);
  });

interface Places {
  /** undefined: nowhere to keep an edit, so none is taken */
  data:  string | undefined;
  repos: readonly string[];
}

/** the id each part of a parts file got, by its name there */
type Ids = ReadonlyMap<string, string>;

type Drawn = Awaited<ReturnType<typeof drawnIn>>;
type Lost = Repo & { dir: string; name: string };

interface Repo {
  path: string;
  repo: string;
}

export interface Canvas {
  comments:    ReturnType<typeof openCanvasComments>;
  name:        string;
  /** of its design boards */
  picturesDir: string;
  repo:        string;
  store:       ReturnType<typeof createCanvasStore>;
}
