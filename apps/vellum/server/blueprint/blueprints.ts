import { randomUUID } from 'node:crypto';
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
  sayDeleted,
  STORE_FOLDERS,
} from '../../wire/index.ts';
import type { BlueprintEntry, DeletedBlueprint } from '../../wire/index.ts';
import { GoneError, InputError } from '../errors.ts';
import { firstThere } from '../first-there.ts';
import { createTurns } from '../turns.ts';
import { openBlueprintComments } from './blueprint-comments.ts';
import { readBlueprint } from './blueprint-file.ts';
import { createBlueprintStore, shapesOf } from './blueprint-store.ts';
import type { ShapeOf } from './blueprint-store.ts';
import { noteRename, openDrawingId } from './drawing-id.ts';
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

  const idIn = ({ path, repo }: Repo, name: string) =>
    openDrawingId(
      () => dirOf(repo, name),
      () => textIn(path, fileIn(path, name)),
    );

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
    const ids = idIn({ path, repo }, name);
    const store = createBlueprintStore({
      dir:    dirOf(repo, name),
      file,
      isLink: () => isLinked(path, file),
      mustStand,
      onWork: ids.goesOn,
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
      goes: (move: () => string | undefined, hasFile = true) =>
        // what is said on it asks where its parts are, so the comments stop first
        comments.alone(() =>
          store[ hasFile ? 'goes' : 'goesWithNoFile' ](() => {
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
      /** none while nothing is kept of it */
      goesOn:  ids.goesOn,
      storeId: ids.now,
    };
    // it runs before any call: everything of a store is one after another
    await store.start();

    return blueprint;
  };

  /** the blueprint, or why there is none by that name */
  const find = async (
    name: string,
  ): Promise<Blueprint | { isGone?: true; why: string }> => {
    if (data === undefined || repos.length === 0) return { why: NOWHERE };
    if (!blueprintName.safeParse(name).success)
      return { why: `${ name } is no blueprint name` };
    const found = inRepos(name);
    if (found.length > 1) return { why: twice(name, found) };
    // its file went with a branch: what it was is still here
    const [ place ] =
      found.length > 0
        ? found
        : deletedIn(name).length > 0
          ? []
          : places.filter(({ repo }) => isStore(dirOf(repo, name)));

    return place ? open(place, name) : { isGone: true, why: noBlueprint(name) };
  };
  /** the repos he deleted one of that name in, the last one first; none for what is no name, for it is a path below */
  const deletedIn = (name: string) =>
    blueprintName.safeParse(name).success
      ? places
          .flatMap((place) => {
            const at = idIn(place, name).deletedAt();

            return at === undefined ? [] : [{ at, place }];
          })
          .toSorted((a, b) => b.at - a.at)
      : [];
  /** each one he deleted, the last one first, one of a name in each repo; none that git brought back there since */
  const allDeleted = (): DeletedBlueprint[] => {
    if (data === undefined) return [];

    return places
      .flatMap((place) => {
        const there = new Set(namesIn(join(place.path, FOLDER)));
        const names = new Set(
          STORE_FOLDERS.flatMap((folder) =>
            foldersIn(join(data, folder, place.repo)).map((dir) =>
              basename(dir),
            ),
          ),
        );

        return [ ...names ].flatMap((name) => {
          const at = blueprintName.safeParse(name).success
            ? idIn(place, name).deletedAt()
            : undefined;
          if (at === undefined || there.has(name)) return [];
          const his = idIn(place, name).deleted();
          const read = his && readBlueprint(his.text);

          return [
            {
              at: new Date(at).toISOString(),
              name,
              outline:
                read?.is === 'good' ? outlineOf(read.blueprint) : undefined,
              repo:   place.repo,
              undoes: his?.undoes ?? '',
            },
          ];
        });
      })
      .toSorted((one, other) => other.at.localeCompare(one.at));
  };
  /** a deleted one too: its drawings are kept. `undoes` names which */
  const findKept = async (name: string, undoes?: string) => {
    const deleted =
      inRepos(name).length > 0
        ? undefined
        : deletedIn(name).find(
            ({ place }) =>
              undoes === undefined ||
              // a damaged note has none, and is told so in the list
              (idIn(place, name).deleted()?.undoes ?? '') === undoes,
          );
    if (deleted) return open(deleted.place, name);

    return undoes === undefined ? find(name) : { why: isAnother(name) };
  };
  /** why no drawing of that repo can have this name; a store with no file is one a branch took, unless he deleted it */
  const whyTaken = (repo: string, name: string, isDeleted = false) => {
    const [ there ] = inRepos(name);
    if (there) return `${ name } is in ${ there.repo } already`;
    if (
      deletedIn(name).some(
        // two deleted ones can have one name, each in its own repo; so an undo gives a twin its name again
        ({ place }) => !isDeleted || place.repo === repo,
      )
    )
      return sayDeleted(name);

    return existsSync(dirOf(repo, name)) ? wasBefore(name) : undefined;
  };
  const rename = async (
    name: string,
    to: string,
    undoes?: string,
    meant?: string,
  ): Promise<Gone> => {
    const blueprint = await find(name);
    if ('why' in blueprint) return blueprint;
    // it may have waited here while the name went to another
    if (meant !== undefined && blueprint.storeId() !== meant)
      return { why: isAnother(name) };
    const { repo } = blueprint;
    const place = places.find((one) => one.repo === repo);
    if (!place) return { why: noBlueprint(name) };
    const ids = idIn(place, name);
    // told first: another drawing takes no undo of this one's
    ids.now();
    if (undoes !== undefined && ids.renamed()?.undoes !== undoes)
      return { why: isAnother(name) };
    const id = randomUUID();
    const why = await blueprint.goes(() => {
      const taken = whyTaken(repo, to);
      if (taken !== undefined) return taken;
      const file = fileIn(place.path, name);
      const dir = dirOf(repo, name);
      const next = join(dirname(dir), to);
      const text = readFileSync(file, 'utf8');
      const renamed = ids.renamed()?.text;
      // git may have put another one there since
      if (undoes !== undefined && renamed !== undefined && renamed !== text)
        return isAnother(name);
      const nextFile = join(
        dirname(file),
        to + basename(file).slice(name.length),
      );
      if (isHidden(nextFile)) return `${ to } is in ${ repo } already`;
      // the drawing that goes on is another than the one he deleted
      ids.goesOn();
      writeFileSync(join(dir, RENAMING), name);
      try {
        renameSync(dir, next);
        renameSync(file, nextFile);
      } finally {
        for (const one of [ dir, next ]) settleRename(place, one);
      }
      noteRename(next, { text, undoes: id });
      stores.delete(nextFile);

      return undefined;
    });

    return why === undefined ? { undoes: id } : { why };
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
  const remove = async (name: string, meant?: string): Promise<Gone> => {
    const blueprint = await find(name);
    if ('why' in blueprint) return blueprint;
    if (meant !== undefined && blueprint.storeId() !== meant)
      return { why: isAnother(name) };
    const place = places.find(({ repo }) => repo === blueprint.repo);
    if (!place) return { why: noBlueprint(name) };
    const file = fileIn(place.path, name);
    let undoes = '';
    const why = await blueprint.goes(() => {
      // first, or a death between the two leaves one that looks taken by a branch
      undoes = idIn(place, name).goes(readFileSync(file, 'utf8'));
      unlinkSync(file);

      return undefined;
    });

    return why === undefined ? { undoes } : { why };
  };
  /** its name is free then: the store alone moves, for no repo has a file of it. With no `undoes` the last one of that name */
  const renameDeleted = async (
    name: string,
    to: string,
    undoes?: string,
  ): Promise<{ repo: string } | { why: string }> => {
    const found = deletedIn(name).find(
      ({ place }) =>
        !namesIn(join(place.path, FOLDER)).includes(name) &&
        (undoes === undefined ||
          (idIn(place, name).deleted()?.undoes ?? '') === undoes),
    );
    if (!found) return { why: `no deleted blueprint has the name ${ name }` };
    const { place } = found;
    const blueprint = await open(place, name);
    const why = await blueprint.goes(() => {
      const taken = whyTaken(place.repo, to, true);
      if (taken !== undefined) return taken;
      // git may have brought its file this moment, and that one needs the store
      if (namesIn(join(place.path, FOLDER)).includes(name))
        return `${ name } is in ${ place.repo } already`;
      const nextFile = fileIn(place.path, to);
      if (isHidden(nextFile)) return `${ to } is in ${ place.repo } already`;
      const dir = dirOf(place.repo, name);
      renameSync(dir, join(dirname(dir), to));
      // one opened for a drawing that was never made looks in a folder of its own
      stores.delete(nextFile);

      return undefined;
    }, false);

    return why === undefined ? { repo: place.repo } : { why };
  };
  const giveBack = async (name: string, kept: string, undoes?: string) => {
    const [ there ] = inRepos(name);
    if (there && undoes !== undefined) {
      const ids = idIn(there, name);
      const his = ids.deleted();
      // git was first, with the very same
      if (
        his?.undoes === undoes &&
        his.text === textIn(there.path, fileIn(there.path, name))
      ) {
        ids.takeBack();

        return { parts: undefined };
      }
      // another tab was, and he has what he asks for
      if (his?.undoes !== undoes && ids.returned() === undoes)
        return { parts: undefined };
    }
    const blueprint = await findKept(name, undoes);
    if ('why' in blueprint) return blueprint;
    const place = places.find(({ repo }) => repo === blueprint.repo);
    if (!place) return { why: noBlueprint(name) };
    if (!there && isHidden(fileIn(place.path, name)))
      return { why: `${ name } is in ${ place.repo } already` };
    const ids = idIn(place, name);
    // asked for by the command it takes the place of git's too, which is kept then
    let his: ReturnType<typeof ids.deleted>;
    const back = await blueprint.store.giveBack(kept, {
      // after the swap: his text in the file says whose id it is, whatever cuts this off
      onBack: () => {
        if (his) ids.takeBack(his);
      },
      onSwap: () => {
        if (his) return;
        if (there) ids.goesOn();
        else ids.takeBack();
      },
      ownNow: () => {
        his = kept === 'last' ? ids.deleted() : undefined;

        return his?.text;
      },
    });

    return back;
  };
  /** newest first; `last` is what `giveBack` of it brings: the one he deleted, though git had another there since */
  const keptOf = async (name: string) => {
    const blueprint = await findKept(name);
    if ('why' in blueprint) return blueprint;
    const kept = await blueprint.store.versions();
    const place = places.find(({ repo }) => repo === blueprint.repo);
    const ids = place && idIn(place, name);
    const his = ids?.deleted();
    if (
      !place ||
      !his ||
      his.text === textIn(place.path, fileIn(place.path, name))
    )
      return { kept };
    const read = readBlueprint(his.text);

    return {
      kept: [
        {
          at:    new Date(ids?.deletedAt() ?? 0).toISOString(),
          name:  'last',
          parts: read.is === 'good' ? read.blueprint.size : undefined,
        },
        ...kept.filter((one) => one.name !== 'last' && one.text !== his.text),
      ],
    };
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
    // the new one would stand between him and the one he deleted
    if (deletedIn(name).length > 0) return { why: sayDeleted(name) };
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
      idIn(place, name).anew,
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
    /** it is gone, and `giveBack` of `last` brings it back; or why it can't be */
    delete:   (name: string, meant?: string) => inTurn(() => remove(name, meant)),
    /** however old */
    deleted:  allDeleted,
    find,
    findKept,
    giveBack: (name: string, kept: string, undoes?: string) =>
      inTurn(() => giveBack(name, kept, undoes)),
    kept: keptOf,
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
            storeId: idIn({ path, repo }, name).now(),
            ...(found.length > 1 ? { why: twice(name, found) } : {}),
          };
        })
        .toSorted((a, b) => (a.name < b.name ? -1 : 1));
    },
    /** it has the new name, with all that was said and done; or why it can't be */
    rename: (name: string, to: string, undoes?: string, meant?: string) =>
      inTurn(() => rename(name, to, undoes, meant)),
    renameDeleted: (name: string, to: string, undoes?: string) =>
      inTurn(() => renameDeleted(name, to, undoes)),
    /** when the server starts: a rename or an edit a death cut off ends now, not when somebody looks */
    start: async () => {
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

/** something no list shows stands there: this mac's disk takes Map for map, and what is written would go over it */
const isHidden = (file: string) =>
  lstatSync(file, { throwIfNoEntry: false }) !== undefined;

/** git can hold a link as well as a file, and a drawing is never written through one */
const isLinked = (repo: string, file: string) =>
  [ file, join(repo, FOLDER) ].some((path) =>
    lstatSync(path, { throwIfNoEntry: false })?.isSymbolicLink(),
  );

/** none with no file; a link or a folder there is no text of a drawing */
const textIn = (repo: string, file: string) => {
  if (isLinked(repo, file)) return '';
  try {
    return readFileSync(file, 'utf8');
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === 'ENOENT' ? undefined : '';
  }
};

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

export const isAnother = (name: string) => `there is another ${ name } by now`;
const wasBefore = (name: string) =>
  `there was a ${ name } before, and what was said on it is kept: take another name`;
const noBlueprint = (name: string) => `there is no blueprint ${ name }`;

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

/** what an undo names it by, or why nothing was done */
type Gone = { undoes: string } | { why: string };

/** the id each part of a parts file got, by its name there */
type Ids = ReadonlyMap<string, string>;

interface Repo {
  path: string;
  repo: string;
}

export interface Blueprint {
  comments: ReturnType<typeof openBlueprintComments>;
  goes: (
    move: () => string | undefined,
    hasFile?: boolean,
  ) => Promise<string | undefined>;
  name:        string;
  /** of its screens of designs */
  picturesDir: string;
  repo:        string;
  store:       ReturnType<typeof createBlueprintStore>;
  storeId:     () => string | undefined;
  /** somebody works on it, so it is no more the one he deleted */
  goesOn:      () => void;
}
