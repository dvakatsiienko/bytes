import {
  existsSync,
  lstatSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { basename, dirname, join } from 'node:path';

import { drawParts, outlineOf, screensNamedIn } from '../../layout/index.ts';
import {
  blueprintName,
  DRAWING_ENDINGS,
  PICTURE_FOLDERS,
  STORE_FOLDERS,
} from '../../wire/index.ts';
import type { BlueprintEntry } from '../../wire/index.ts';
import { GoneError, InputError } from '../errors.ts';
import { firstThere } from '../first-there.ts';
import { createTurns } from '../turns.ts';
import { openBlueprintComments } from './blueprint-comments.ts';
import { readBlueprint } from './blueprint-file.ts';
import { createBlueprintStore, shapesOf } from './blueprint-store.ts';
import type { ShapeOf } from './blueprint-store.ts';
import { titleIn } from './says.ts';

/**
 * The blueprints of the repos, `<repo>/vellum/<name>.blueprint.json`. A name is one
 * blueprint in all of them, since a link says no repo; one that two hold opens
 * neither. A request names a blueprint and never a path.
 */
export const openBlueprints = ({
  data,
  repos,
  shapeOf = () => Promise.resolve(undefined),
}: Places & { shapeOf?: ShapeOf }) => {
  const stores = new Map<string, Promise<Blueprint>>();
  const places = repos.map((path) => ({ path, repo: basename(path) }));
  const fileIn = (path: string, name: string) =>
    underNames(DRAWING_ENDINGS, (ending) => join(path, FOLDER, name + ending));
  const dirOf = (repo: string, name: string) =>
    underNames(STORE_FOLDERS, (folder) => join(data ?? '', folder, repo, name));

  const inRepos = (name: string) =>
    // as the folder has it: this mac's disk would open Map for map, and a link says one of them
    places.flatMap((place) =>
      namesIn(join(place.path, FOLDER))
        .filter((one) => one === name)
        .map(() => place),
    );

  const open = (place: Repo, name: string): Promise<Blueprint> => {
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
    /** a call that found it before it went writes nothing any more, or its folder would be there anew */
    let hasGone = false;
    const mustStand = () => {
      if (hasGone) throw new GoneError(noBlueprint(name));
    };
    const store = createBlueprintStore({
      dir:    dirOf(repo, name),
      file,
      isLink: () => isLinked(path, file),
      mustStand,
      shapeOf,
    });
    const comments = openBlueprintComments(
      join(dirOf(repo, name), 'comments.jsonl'),
      () => store.read(),
      (ids) => store.onceThere(ids),
      (between) => store.drawnByHim(between),
      mustStand,
    );
    const blueprint = {
      comments,
      /** `move` takes it away from its name, all at once; why it stays, when it does */
      goes: (move: () => string | undefined) =>
        // what is said on it asks where its parts are, so the comments stop first
        comments.alone(() =>
          store.goes(() => {
            const why = move();
            if (why === undefined) {
              hasGone = true;
              stores.delete(file);
            }

            return why;
          }),
        ),
      name,
      picturesDir: underNames(PICTURE_FOLDERS, (folder) =>
        join(dirOf(repo, name), folder),
      ),
      repo,
      store,
    };
    // it runs before any call: everything of a store is one after another
    await store.start();

    return blueprint;
  };

  /** the blueprint, or why there is none by that name */
  const find = async (name: string): Promise<Blueprint | { why: string }> => {
    if (data === undefined || repos.length === 0) return { why: NOWHERE };
    if (!blueprintName.safeParse(name).success)
      return { why: `${ name } is no blueprint name` };
    const found = inRepos(name);
    if (found.length > 1) return { why: twice(name, found) };

    // git or a hand brought a deleted one back
    for (const { repo } of found)
      rmSync(join(dirOf(repo, name), DELETED), { force: true });
    // its file went with a branch: what it was is still here
    const [ place ] =
      found.length > 0
        ? found
        : places.filter(
            ({ repo }) =>
              isStore(dirOf(repo, name)) &&
              !existsSync(join(dirOf(repo, name), DELETED)),
          );

    return place ? open(place, name) : { why: noBlueprint(name) };
  };
  /** a deleted one too, the last deleted first: its drawings are kept */
  const findKept = async (name: string) => {
    const found = await find(name);
    if (!('why' in found) || inRepos(name).length > 0) return found;
    const [ last ] = places
      .flatMap((place) => {
        const at = lstatSync(join(dirOf(place.repo, name), DELETED), {
          throwIfNoEntry: false,
        })?.mtimeMs;

        return at === undefined ? [] : [{ at, place }];
      })
      .toSorted((a, b) => b.at - a.at);

    return last ? open(last.place, name) : found;
  };

  /** why no drawing can have this name; a store with no file is one a branch took, or one he deleted */
  const whyTaken = (name: string) => {
    const [ there ] = inRepos(name);
    if (there) return `${ name } is in ${ there.repo } already`;

    return places.some(({ repo }) => existsSync(dirOf(repo, name)))
      ? `there was a ${ name } before, and what was said on it is kept: take another name`
      : undefined;
  };
  const rename = async (name: string, to: string) => {
    const blueprint = await find(name);
    if ('why' in blueprint) return blueprint.why;
    const { repo } = blueprint;
    const place = places.find((one) => one.repo === repo);
    if (!place) return noBlueprint(name);

    return blueprint.goes(() => {
      const taken = whyTaken(to);
      if (taken !== undefined) return taken;
      const file = fileIn(place.path, name);
      const dir = dirOf(repo, name);
      const next = join(dirname(dir), to);
      writeFileSync(join(dir, RENAMING), name);
      try {
        renameSync(dir, next);
        renameSync(
          file,
          join(dirname(file), to + basename(file).slice(name.length)),
        );
      } finally {
        for (const one of [ dir, next ]) settleRename(place, one);
      }

      return undefined;
    });
  };
  /** the folder of a rename that was cut off goes where the file is */
  const settleRename = ({ path }: Repo, dir: string) => {
    const note = join(dir, RENAMING);
    if (!existsSync(note)) return;
    const from = readFileSync(note, 'utf8');
    const to = basename(dir);
    const names = namesIn(join(path, FOLDER));
    // with both there, git brought the new one: this store is the old one's still
    const isDone = names.includes(to) && !names.includes(from);
    const before = join(dirname(dir), from);
    if (!isDone && !existsSync(before)) {
      renameSync(dir, before);
      rmSync(join(before, RENAMING));
    } else rmSync(note);
  };

  /** its file goes from the repo; what was said and done, and its last drawing, stay */
  const remove = async (name: string) => {
    const blueprint = await find(name);
    if ('why' in blueprint) return blueprint.why;
    const place = places.find(({ repo }) => repo === blueprint.repo);
    if (!place) return noBlueprint(name);

    return blueprint.goes(() => {
      // first, or a death between the two leaves one that looks taken by a branch; with the file there it says nothing
      writeFileSync(join(dirOf(place.repo, name), DELETED), '');
      unlinkSync(fileIn(place.path, name));

      return undefined;
    });
  };
  const giveBack = async (name: string, kept: string) => {
    const blueprint = await findKept(name);
    if ('why' in blueprint) return blueprint;
    const back = await blueprint.store.giveBack(kept);
    // it stands again, so it is a deleted one no more
    if (!('refused' in back)) await find(name);

    return back;
  };

  const create = async (
    name: string,
    repo: string,
    draw?: string,
  ): Promise<(Blueprint & { ids?: Ids }) | { why: string }> => {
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
    const blueprint = await open(place, name);
    let ids: Ids | undefined;
    const shapes = await shapesOf(screensNamedIn(draw ?? ''), shapeOf);
    const isMade = await blueprint.store.create(
      (highest) => {
        if (draw === undefined) return new Map();
        const drawn = drawParts(draw, highest, shapes);
        if ('refused' in drawn) throw new InputError(drawn.refused);
        ({ ids } = drawn);

        return drawn.blueprint;
      },
      () => inRepos(name).length === 0,
    );

    return isMade
      ? { ...blueprint, ...(ids ? { ids } : {}) }
      : { why: `${ name } is in ${ inRepos(name)[ 0 ]?.repo ?? repo } already` };
  };
  /** the look for the name and the new file, one blueprint after another: two at once would both find it free */
  const inTurn = createTurns();

  return {
    /** `draw` is a parts file: what is wrong with it is thrown, and nothing is made */
    create: (name: string, repo: string, draw?: string) =>
      inTurn(() => create(name, repo, draw)),
    /** why it can't be, or undefined: it is gone, and `giveBack` of `last` brings it back */
    delete:   (name: string) => inTurn(() => remove(name)),
    find,
    findKept,
    giveBack: (name: string, kept: string) =>
      inTurn(() => giveBack(name, kept)),
    list: (): BlueprintEntry[] => {
      const all = places.flatMap(({ path, repo }) =>
        [ ...new Set(namesIn(join(path, FOLDER))) ].map((name) => ({
          name,
          path,
          repo,
        })),
      );

      return all
        .map(({ name, path, repo }) => {
          const found = inRepos(name);

          return {
            name,
            repo,
            ...looksIn(path, fileIn(path, name)),
            ...(found.length > 1 ? { why: twice(name, found) } : {}),
          };
        })
        .toSorted((a, b) => (a.name < b.name ? -1 : 1));
    },
    /** why it can't be, or undefined: it has the new name, with all that was said and done */
    rename: (name: string, to: string) => inTurn(() => rename(name, to)),
    /** when the server starts: a rename or an edit a death cut off ends now, not when somebody looks */
    start:  async () => {
      if (data === undefined) return;

      // before any call can open one by the name it has no more
      for (const place of places)
        for (const folder of STORE_FOLDERS)
          for (const dir of foldersIn(join(data, folder, place.repo)))
            settleRename(place, dir);

      for (const { path, repo } of places)
        for (const name of namesIn(join(path, FOLDER)))
          if (existsSync(dirOf(repo, name)))
            await open({ path, repo }, name).catch((error: unknown) =>
              console.error(`vellum: blueprint ${ name }: ${ String(error) }`),
            );
    },
  };
};

/** git can hold a link as well as a file, and a drawing is never written through one */
const isLinked = (repo: string, file: string) =>
  [ file, join(repo, FOLDER) ].some((path) =>
    lstatSync(path, { throwIfNoEntry: false })?.isSymbolicLink(),
  );

/** a drawing was read or edited there; a picture taken late can leave the folder alone */
const isStore = (dir: string) =>
  [
    ...DRAWING_ENDINGS.map((ending) => `last${ ending }`),
    'edits.jsonl',
    'comments.jsonl',
  ].some((name) => existsSync(join(dir, name)));

/** nothing for a file git takes away or links this moment, or one that holds no drawing: its own page says why */
const looksIn = (
  repo: string,
  file: string,
): Pick<BlueprintEntry, 'outline' | 'says'> | undefined => {
  if (isLinked(repo, file)) return undefined;
  let text = '';
  try {
    text = readFileSync(file, 'utf8');
  } catch {
    return undefined;
  }
  const read = isLinked(repo, file) ? undefined : readBlueprint(text);

  return read && 'blueprint' in read && read.blueprint
    ? { outline: outlineOf(read.blueprint), says: titleIn(read.blueprint) }
    : undefined;
};

/** none where no folder is, or a file has its name; git may take it away this moment */
const namesIn = (dir: string) => {
  try {
    return readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
      entry.isDirectory() ? [] : (blueprintNameOf(entry.name) ?? []),
    );
  } catch (error) {
    const { code = '' } = error as NodeJS.ErrnoException;
    if (![ 'ENOENT', 'ENOTDIR' ].includes(code)) throw error;

    return [];
  }
};

const foldersIn = (dir: string) =>
  existsSync(dir)
    ? readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
        entry.isDirectory() ? [ join(dir, entry.name) ] : [],
      )
    : [];

const noBlueprint = (name: string) => `there is no blueprint ${ name }`;

/** in a store: he deleted the drawing, no branch took it */
const DELETED = 'deleted';
/** in a store on its way to a new name; it holds the old one */
const RENAMING = 'renaming';

/** the blueprint a file of the folder holds, if it holds one */
export const blueprintNameOf = (file: string) => {
  const ending = DRAWING_ENDINGS.find((one) => file.endsWith(one));
  const name = file.slice(0, -(ending ?? '').length);

  return ending && blueprintName.safeParse(name).success ? name : undefined;
};

const twice = (name: string, found: readonly Repo[]) => {
  const repos = [ ...new Set(found.map(({ repo }) => repo)) ];

  return repos.length === 1
    ? `${ name } is in ${ repos.join() } twice, as ${ DRAWING_ENDINGS.map((ending) => name + ending).join(' and ') }: rename one of the two files`
    : `${ name } is in ${ repos.join(' and in ') }: rename one of the two files`;
};

/** its path under the name it has on disk, the old or the new one */
const underNames = (
  [ now, other ]: readonly [string, string],
  pathOf: (name: string) => string,
) => firstThere([ pathOf(now), pathOf(other) ]);

const NOWHERE =
  'this server draws no blueprint: a worktree needs VELLUM_REPOS and VELLUM_DATA, folders of its own';
/** the folder of a repo its drawings lie in */
export const FOLDER = 'vellum';

interface Places {
  /** undefined: nowhere to keep an edit, so none is taken */
  data:  string | undefined;
  repos: readonly string[];
}

/** the id each part of a parts file got, by its name there */
type Ids = ReadonlyMap<string, string>;

interface Repo {
  path: string;
  repo: string;
}

export interface Blueprint {
  comments:    ReturnType<typeof openBlueprintComments>;
  goes:        (move: () => string | undefined) => Promise<string | undefined>;
  name:        string;
  /** of its screens of designs */
  picturesDir: string;
  repo:        string;
  store:       ReturnType<typeof createBlueprintStore>;
}
