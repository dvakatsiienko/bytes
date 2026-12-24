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
import {
  commentsIn,
  drawnIn,
  hasComments,
  isAkin,
  isSameDrawing,
  isStore,
  lastIn,
  moveStore,
  storesIn,
} from './lost-stores.ts';
import { lineOf } from './says.ts';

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
    if (!isStore(dirOf(repo, name))) await takeMoved({ path, repo }, name);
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
    if (canvas) await canvas.comments.view(await canvas.store.read());
    stores.delete(file);
  };
  /** git took its file to another repo: the very same drawing by the same name, so its edits and comments come along */
  const takeMoved = async (place: Repo, name: string) => {
    const file = fileIn(place.path, name);
    // through a link it would be compared with whatever the link names, the lost drawing itself too
    const drawn = isLinked(place.path, file) ? undefined : await drawnIn(file);
    if (!drawn) return;
    const from: Lost[] = [];

    for (const one of withNoFile()) {
      const last = one.name === name ? await lastIn(one.dir) : undefined;
      if (last && isSameDrawing(last, drawn)) from.push(one);
    }
    const [ store, ...others ] = from;
    if (!store || others.length > 0) return;
    await letGo(store, name);
    const dir = dirOf(place.repo, name);
    if (!isLinked(place.path, file)) moveStore(store.dir, dir, existsSync(dir));
  };
  /** the drawings with comments and no file that this one may have been, for somebody to say so: a guess joins nothing */
  const lostFor = async ({ name, repo, store }: Canvas) => {
    const { drawn } = await store.read();
    if (!drawn || (await commentsIn(dirOf(repo, name))) > 0) return [];
    const found: LostDrawing[] = [];

    for (const one of withNoFile()) {
      const comments = await commentsIn(one.dir);
      const last = comments > 0 ? await lastIn(one.dir) : undefined;
      if (last && isAkin(last, drawn))
        found.push({ comments, name: one.name, repo: one.repo });
    }

    return found;
  };
  /** somebody says that this one is that one, renamed: it gets all that was said and done there */
  const joinTo = async (
    canvas: Canvas,
    was: string,
  ): Promise<LostDrawing | { why: string }> => {
    const { name, repo } = canvas;
    const own = await commentsIn(dirOf(repo, name));
    const hasItsOwn = {
      why: `${ name } has comments of its own, so nothing is joined to it`,
    };
    if (own > 0) return hasItsOwn;
    // one that went to the other repo has the same name there
    const there = inRepos(was).find((one) => was !== name || one.repo !== repo);
    if (there)
      return {
        why: `${ was } has its file still, in ${ there.repo }: it is another drawing`,
      };
    const [ store, ...others ] = withNoFile().filter(
      (one) => one.name === was && one.dir !== dirOf(repo, name),
    );
    if (!store)
      return {
        why:
          was === name
            ? `${ was } is this very drawing`
            : `there never was a drawing ${ was } here`,
      };
    if (others.length > 0)
      return {
        why: `there were two drawings ${ was }, in ${ [ store, ...others ].map((one) => one.repo).join(' and in ') }: nobody can tell which is meant`,
      };
    const place = places.find((one) => one.repo === repo) as Repo;
    const comments = await commentsIn(store.dir);
    await letGo(store, was);
    await letGo(place, name);
    const dir = dirOf(repo, name);
    if (hasComments(dir)) return hasItsOwn;
    moveStore(store.dir, dir, existsSync(dir));

    return { comments, name: was, repo: store.repo };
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
    const canvas = await open(place, name);
    let ids: Ids | undefined;
    const shapes = await shapesOf(boardsNamedIn(draw ?? ''), shapeOf);
    const isMade = await canvas.store.create(
      (highest) => {
        if (draw === undefined) return new Map();
        const drawn = drawParts(draw, highest, shapes);
        if ('refused' in drawn) throw new InputError(drawn.refused);
        ({ ids } = drawn);

        return drawn.canvas;
      },
      () => inRepos(name).length === 0,
    );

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

interface Places {
  /** undefined: nowhere to keep an edit, so none is taken */
  data:  string | undefined;
  repos: readonly string[];
}

/** the id each part of a parts file got, by its name there */
type Ids = ReadonlyMap<string, string>;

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
