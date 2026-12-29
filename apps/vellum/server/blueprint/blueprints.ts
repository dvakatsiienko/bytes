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
import { createVersions } from './versions.ts';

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
    if (found[ 0 ]) {
      endRecover(found[ 0 ], name);

      return open(found[ 0 ], name);
    }
    // its file went with a branch: what it was is still here. One he deleted is not to turn into an older one of another repo; in its own a delete leaves none, so what stands there is a later one
    const gone = allDeleted().filter((one) => one.name === name);
    const isLater = ({ repo }: Repo) =>
      gone.length === 0 ||
      gone.some((one) => one.place.repo === repo) ||
      workedOnAt(dirOf(repo, name)) > (gone[ 0 ]?.at ?? 0);
    const place = places.find(
      (one) =>
        isStore(dirOf(one.repo, name)) && !deletedAt(name) && isLater(one),
    );
    if (place) return open(place, name);
    const deleted = deletedAt(name);

    return {
      isGone: true,
      why:    deleted ? sayArchived(deleted) : noBlueprint(name),
    };
  };
  /** its file is back, and a full disk kept the notes of that from going: they would say later that he deleted it */
  const endRecover = (place: Repo, name: string) => {
    const ids = idIn(place, name);
    if (!ids.isOnItsWay()) return;
    try {
      ids.takeBack();
    } catch {
      // still full: the next look tries again
    }
  };
  /** every one he deleted, the last one first. Each is a whole store in a folder nothing else can have, so its name is free */
  const allDeleted = () =>
    places
      .flatMap((place) => {
        const there = new Set(namesIn(join(place.path, FOLDER)));
        const folders = new Set(
          storesOf(place.repo).map((dir) => basename(dir)),
        );

        return [ ...folders ].flatMap((folder): Deleted[] => {
          const ids = idIn(place, folder);
          const at = ids.deletedAt();
          // one that stands in its repo is on its way there or from there
          if (at === undefined || there.has(folder)) return [];

          return [
            {
              at,
              folder,
              name:   ids.deletedName() ?? folder,
              place,
              undoes: ids.deleted()?.undoes ?? '',
            },
          ];
        });
      })
      .toSorted((one, other) => other.at - one.at);
  const storesOf = (repo: string) =>
    data === undefined
      ? []
      : STORE_FOLDERS.flatMap((folder) =>
          foldersIn(join(data, folder, repo)),
        ).filter((dir) => blueprintName.safeParse(basename(dir)).success);
  /** by the folder it lies in */
  const deletedAt = (folder: string) =>
    allDeleted().find((one) => one.folder === folder);
  /** by its folder, or by the name it had, the last one of that name first. `undoes` says which one is meant, wherever it lies */
  const findDeleted = (name: string, undoes?: string) => {
    const all = allDeleted();
    const own = all.find((one) => one.folder === name);
    // a damaged note names none, so only its folder does
    if (undoes) return all.find((one) => one.undoes === undoes);

    return (
      own ??
      (undefined === undoes ? all.find((one) => one.name === name) : undefined)
    );
  };
  /** why no drawing of that repo can have this name; a store with no file is one a branch took */
  const whyTaken = (
    { path, repo }: Repo,
    name: string,
    /** its store lies there already */
    isOwn = false,
  ) => {
    const [ there ] = inRepos(name);
    if (there) return `${ name } is in ${ there.repo } already`;
    if (isHidden(fileIn(path, name)) || isLinked(path, fileIn(path, name)))
      return `${ name } is in ${ repo } already`;
    if (isOwn) return undefined;
    const deleted = deletedAt(name);
    if (deleted) return sayArchived(deleted);

    // an empty folder too: a rename would go over it with no word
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
      const taken = whyTaken(place, to);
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

  /** a delete or a recover that was cut off, or a deleted one as the build before the archive left it: under its own name */
  const settleDeleted = async (place: Repo, name: string) => {
    const ids = idIn(place, name);
    const isDeleted = ids.deletedAt() !== undefined;
    const file = fileIn(place.path, name);
    const isThere = namesIn(join(place.path, FOLDER)).includes(name);
    if (!isDeleted) return ids.arrived();
    if (!isThere)
      return ids.deletedName() === undefined
        ? putAway(
            place,
            name,
            ids.isOnItsWay() ? ids.calledBefore() : undefined,
          )
        : ids.arrived();
    const text = isLinked(place.path, file)
      ? undefined
      : textIn(place.path, file);
    const his = ids.deleted();
    if (ids.isOnItsWay() || (his && his.text === text)) {
      // a hand may have changed the file since, or git brought another: what he deleted is kept then
      if (his && his.text !== text)
        await createVersions(dirOf(place.repo, name)).keep(his.text);

      return ids.takeBack();
    }
    // what is there can't be told from what he deleted
    if (!his || !text) return;
    // git's own: from now on it has a store and an id for itself
    const own = ids.kept();
    putAway(place, name);
    if (own !== undefined && own !== his.storeId) ids.begin(own);
  };

  /** it leaves its name with all that was said and done, and its last drawing */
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
      const ids = idIn(place, name);
      const text = readFileSync(file, 'utf8');
      ids.setOut();
      try {
        undoes = ids.goes(text);
        // every note is there before the file goes: a full disk stops it here, and nothing went
        ids.callDeleted(name);
        unlinkSync(file);
      } catch (error) {
        if (existsSync(file)) ids.stays();
        throw error;
      }
      putAway(place, name);

      return undefined;
    });

    return why === undefined ? { undoes } : { why };
  };
  /** the whole store goes into the archive, called `as`; what stood under way ends there */
  const putAway = (place: Repo, name: string, as = name) => {
    const dir = dirOf(place.repo, name);
    const folder = archiveName(as, idIn(place, name).callDeleted(as));
    renameSync(dir, join(dirname(dir), folder));
    idIn(place, folder).arrived();
  };
  /** in the archive alone: no repo hears of it, and two there can have one name */
  const renameDeleted = (
    name: string,
    to: string,
    undoes?: string,
  ): { name: string; repo: string } | { why: string } => {
    const found = findDeleted(name, undoes);
    if (!found) return { why: noDeleted(name) };
    const [ there ] = inRepos(to);
    if (there) return { why: `${ to } is in ${ there.repo } already` };
    idIn(found.place, found.folder).callDeleted(to);

    return { name: found.name, repo: found.place.repo };
  };
  /** a deleted one stands in its repo again, whole, under the name it had or under `to`; what is live is never touched */
  const recoverDeleted = async (
    name: string,
    undoes?: string,
    to?: string,
  ): Promise<Recovered> => {
    const found = findDeleted(name, undoes);
    if (!found) {
      // another tab was first, and he has what he asks for
      const back = undoes ? backBy(undoes) : undefined;

      return back
        ? { ...back, parts: undefined }
        : { why: undoes ? isAnother(name) : noDeleted(name) };
    }
    const { folder, place } = found;
    const next = to ?? found.name;
    const { repo } = place;
    const dir = dirOf(repo, folder);
    let isTaken = false;
    const why = await (
      await open(place, folder)
    ).goes(() => {
      // one whose folder could not be moved lies under its own name still
      const taken = whyTaken(place, next, next === folder);
      if (taken !== undefined) {
        isTaken = true;

        return taken;
      }
      idIn(place, folder).setOut();
      if (next !== folder) renameSync(dir, join(dirname(dir), next));
      // one opened for a drawing that was never made looks in a folder of its own
      stores.delete(fileIn(place.path, next));

      return undefined;
    }, false);
    if (why !== undefined) return isTaken ? { isTaken: true, why } : { why };
    const ids = idIn(place, next);
    /** nothing is lost by a try that fails */
    const back = async () => {
      const move = () => {
        renameSync(dirOf(repo, next), dir);
        idIn(place, folder).arrived();

        return undefined;
      };
      const opened = await stores
        .get(fileIn(place.path, next))
        ?.catch(() => undefined);
      await (opened ? opened.goes(move, false) : move());
    };
    let isIn = false;
    try {
      const { store } = await open(place, next);
      const given = await store.giveBack('last', {
        isNew:  true,
        onBack: () => {
          isIn = true;
          ids.takeBack();
        },
        ownNow: () => ids.deleted()?.text,
      });
      if (!('refused' in given))
        return { name: next, parts: given.parts, repo };
      await back();

      return { why: given.refused };
    } catch (error) {
      // with its file there it is live, and what is noted of it the next start ends
      if (!isIn && ids.isOnItsWay()) await back();
      throw error;
    }
  };
  /** the live drawing whose delete this one was */
  const backBy = (undoes: string) =>
    places
      .flatMap((place) =>
        namesIn(join(place.path, FOLDER)).map((name) => ({ name, place })),
      )
      .filter(({ name, place }) => idIn(place, name).returned() === undoes)
      .map(({ name, place }) => ({ name, repo: place.repo }))
      .at(0);
  const recoverKept = async (
    name: string,
    kept: string,
    {
      to,
      undoes,
    }: { to?: string | undefined; undoes?: string | undefined } = {},
  ): Promise<Recovered> => {
    const there = await find(name);
    const deleted = findDeleted(name);
    // a name for it means the deleted one, whatever is live
    if (
      undoes !== undefined ||
      to !== undefined ||
      ('why' in there && deleted)
    ) {
      // looked for first, or a slip would bring it back all the same
      if (kept !== 'last' && deleted) {
        const { store } = await open(deleted.place, deleted.folder);
        const its = (await store.versions()).find((one) => one.name === kept);
        if (its?.parts === undefined)
          return {
            why: its
              ? `${ kept } was broken when it was put away`
              : `there is no kept drawing ${ kept }`,
          };
      }
      const back = await recoverDeleted(name, undoes, to);
      if ('why' in back || kept === 'last') return back;
      const given = await recoverKept(back.name, kept);

      return 'why' in given
        ? {
            why: `${ back.name } is back as it was, without ${ kept }: ${ given.why }`,
          }
        : given;
    }
    if ('why' in there) return there;
    // «last» of a live one is what git or a hand replaced there; with none of it he means the deleted one
    if (
      deleted &&
      kept === 'last' &&
      // of one a branch took it would put a drawing here that git has elsewhere
      (inRepos(name).length === 0 ||
        !(await there.store.versions()).some((one) => one.name === kept))
    )
      return { why: sayBoth(name, deleted.folder) };
    const given = await there.store.giveBack(kept);

    return 'refused' in given
      ? { why: given.refused }
      : { name, parts: given.parts, repo: there.repo };
  };
  /** newest first; `last` of a deleted one is what a recover brings */
  const keptOf = async (name: string) => {
    const blueprint = await find(name);
    if (!('why' in blueprint))
      return { kept: await blueprint.store.versions() };
    const deleted = findDeleted(name);
    if (!deleted) return blueprint;
    const { at, folder, place } = deleted;
    const kept = await (await open(place, folder)).store.versions();
    const his = idIn(place, folder).deleted();
    if (!his) return { kept };
    const read = readBlueprint(his.text);

    return {
      kept: [
        {
          at:    new Date(at).toISOString(),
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
    const deleted = deletedAt(name);
    if (deleted) return { why: sayArchived(deleted) };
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
    /** it is gone into the archive, and `recover` of `last` brings it back; or why it can't be */
    delete:  (name: string, meant?: string) => inTurn(() => remove(name, meant)),
    /** however old */
    deleted: (): DeletedBlueprint[] =>
      allDeleted().map(({ at, folder, name, place, undoes }) => {
        const his = idIn(place, folder).deleted();
        const read = his && readBlueprint(his.text);

        return {
          at:      new Date(at).toISOString(),
          folder,
          name,
          outline: read?.is === 'good' ? outlineOf(read.blueprint) : undefined,
          repo:    place.repo,
          undoes,
        };
      }),
    find,
    /** one that was replaced, or with `last` a deleted one, under `to` when it is said */
    recover: (
      name: string,
      kept: string,
      how?: { to?: string | undefined; undoes?: string | undefined },
    ) => inTurn(() => recoverKept(name, kept, how)),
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
      inTurn(() => Promise.resolve(renameDeleted(name, to, undoes))),
    /** when the server starts: a rename, a delete, a recover or an edit a death cut off ends now, not when somebody looks */
    start: async () => {
      if (data === undefined) return;

      // before any call can open one by the name it has no more
      for (const place of places) {
        for (const folder of STORE_FOLDERS)
          for (const dir of foldersIn(join(data, folder, place.repo)))
            settleRename(place, dir);

        // one that can't be settled, on a full disk, stops no other
        for (const dir of storesOf(place.repo))
          await settleDeleted(place, basename(dir)).catch((error: unknown) =>
            console.error(
              `vellum: blueprint ${ basename(dir) }: ${ String(error) }`,
            ),
          );
      }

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
const isStore = (dir: string) => workedOnAt(dir) > 0;
/** the last time a drawing was read, edited or talked about there */
const workedOnAt = (dir: string) =>
  Math.max(
    0,
    ...[
      ...DRAWING_ENDINGS.map((ending) => `last${ ending }`),
      'edits.jsonl',
      'comments.jsonl',
    ].map(
      (name) =>
        lstatSync(join(dir, name), { throwIfNoEntry: false })?.mtimeMs ?? 0,
    ),
  );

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
const noDeleted = (name: string) => `no deleted blueprint has the name ${ name }`;
const sayArchived = ({ folder, name }: Deleted) =>
  `${ folder } is the deleted ${ name }: «blueprint ${ folder } recover last» brings it back`;
const sayBoth = (name: string, folder: string) =>
  `${ name } is there, and so is a deleted one of that name: «blueprint ${ folder } recover last <new name>» brings that one back`;
/** a name like any other, for a build that knows no archive: it shows it among its deleted ones and gives it back under that */
const archiveName = (name: string, key: string) =>
  `${ name.slice(0, 43) }-${ key }`;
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

interface Deleted {
  at:     number;
  folder: string;
  name:   string;
  place:  Repo;
  undoes: string;
}
type Recovered =
  | { isGone?: true; isTaken?: true; why: string }
  | { name: string; parts: number | undefined; repo: string };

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
