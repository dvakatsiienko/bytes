import { createHash } from 'node:crypto';
import {
  cpSync,
  existsSync,
  lstatSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmdirSync,
} from 'node:fs';
import { utimes } from 'node:fs/promises';
import { basename, dirname, join } from 'node:path';

import {
  DECISION_FILES,
  DRAWING_ENDINGS,
  inOldNames,
  PICTURE_FOLDERS,
  STORE_FOLDERS,
} from '../wire/index.ts';
import { FOLDER } from './blueprint/index.ts';
import { InputError } from './errors.ts';
import { isInside } from './inside.ts';
import { holdFolder } from './one-server.ts';
import { besideOf, swapIf, writeWhole } from './write-whole.ts';

/**
 * The files of the build before under the names they have now, or back for that
 * build. No server runs meanwhile; all is copied first; a file goes in one
 * step, so a stop anywhere leaves each under one name and the next run goes on.
 * The way back is the one of the drawings alone: the build before reads a designer's list under either name.
 */
export const renameFiles = async (
  { data, designs, repos, state }: Places,
  isBack: boolean,
  onStep: () => void = () => {},
): Promise<Renamed> => {
  const hold = holdFolder(data, {
    pid: process.pid,
    url: 'renaming the files',
  });
  if ('heldBy' in hold)
    throw new InputError(`${ data } is held by ${ hold.heldBy }: stop it first`);
  try {
    const roots = [
      ...repos.map((repo) => join(repo, FOLDER)),
      ...STORE_FOLDERS.map((folder) => join(data, folder)),
      ...PICTURE_FOLDERS.map((folder) => join(state, folder)),
    ];
    // the build before reads no new name inside a file; the designer's are read by both, and only then are they ours to turn
    const said = isBack ? [ ...roots, ...designs ].flatMap(writtenIn) : [];
    const lists = isBack ? [] : listsIn(designs, OLD_LIST);
    const moves = [
      ...movesOf({ data, repos, state }, isBack),
      ...lists.map((list): Move => [ list, join(dirname(list), LIST) ]),
    ];
    const turns = said.filter((path) => {
      const text = readFileSync(path, 'utf8');

      return oldTextOf(text) !== text;
    });
    const kept = isBack ? listsIn(designs, LIST) : [];
    if (moves.length + turns.length === 0)
      return { kept, left: [], moved: 0, turned: 0 };

    const copy = join(
      data,
      `${ COPIES }${ new Date().toISOString().replaceAll(/[:.]/gu, '-') }`,
    );

    for (const [ index, path ] of [ ...roots, ...turns, ...lists ].entries())
      if (existsSync(path))
        cpSync(
          path,
          join(copy, `${ index + 1 }-${ path.split('/').slice(-3).join('-') }`),
          {
            preserveTimestamps: true,
            recursive:          true,
          },
        );
    // a list is counted under whichever name it stands
    const held = [
      ...roots,
      ...turns,
      ...lists,
      ...lists.map((list) => join(dirname(list), LIST)),
    ];
    const before = sumsOf(held);
    const copied = sumsOf([ ...roots, ...turns, ...lists ]);
    if (sumsOf([ copy ]).length < copied.length)
      throw new Error(`the copy in ${ copy } is not whole: nothing was moved`);

    const left: string[] = [];
    let moved = 0;

    for (const path of turns) {
      onStep();
      // the time of a kept drawing says when it was put away
      const text = oldTextOf(readFileSync(path, 'utf8'));
      await writeWhole(path, text, lstatSync(path));
    }

    for (const [ from, to ] of moves) {
      onStep();
      if (existsSync(to)) {
        left.push(`${ from }: ${ basename(to) } is there too`);
        continue;
      }
      if (basename(to) === LIST) {
        const text = readFileSync(from, 'utf8');
        const next = withTopKey(text, 'asks', 'decisions');
        if (next === undefined) {
          left.push(`${ from }: it has no list of its own to turn`);
          continue;
        }
        if (next !== text) {
          const { atimeMs, mtimeMs } = lstatSync(from);
          // the lock holds no designer: what he saves in this very moment stands
          const isTurned = await swapIf(
            from,
            next,
            () => existsSync(from) && readFileSync(from, 'utf8') === text,
            () => utimes(besideOf(from), atimeMs / 1000, mtimeMs / 1000),
          );
          if (!isTurned)
            throw new InputError(
              `${ from } was saved in this moment, and stays as it was saved: run it again`,
            );
          onStep();
        }
      }
      mkdirSync(dirname(to), { recursive: true });
      renameSync(from, to);
      moved += 1;
    }

    for (const folder of STORE_FOLDERS) dropEmpty(join(data, folder));

    const after = sumsOf(held);
    if (after.join() !== before.join())
      throw new Error(
        `${ before.length } files before and ${ after.length } after do not hold the same: all of it as it was is in ${ copy }`,
      );

    return {
      copy,
      files:  after.length,
      kept,
      left,
      moved,
      turned: turns.length,
    };
  } finally {
    hold.letGo();
  }
};

/** what is inside a folder goes before the folder does, so each path still leads there in its turn */
const movesOf = (
  { data, repos, state }: Omit<Places, 'designs'>,
  isBack: boolean,
): readonly Move[] => {
  const way = <T>([ now, old ]: readonly [T, T]) =>
    isBack ? ([ now, old ] as const) : ([ old, now ] as const);
  const [ ending, newEnding ] = way(DRAWING_ENDINGS);
  const [ store, newStore ] = way(STORE_FOLDERS);
  const [ pictures, newPictures ] = way(PICTURE_FOLDERS);
  const drawingsIn = (dir: string): Move[] =>
    namesIn(dir)
      .filter((name) => name.endsWith(ending) && isFile(join(dir, name)))
      .map((name) => [
        join(dir, name),
        join(dir, name.slice(0, -ending.length) + newEnding),
      ]);
  // one that a stop left half moved has its folder under the new name already
  const stores = [ store, newStore ].flatMap((folder) =>
    namesIn(join(data, folder)).flatMap((repo) =>
      namesIn(join(data, folder, repo)).map((name) => ({ folder, name, repo })),
    ),
  );

  return [
    ...stores.flatMap(({ folder, name, repo }): Move[] => {
      const dir = join(data, folder, repo, name);

      return [
        ...drawingsIn(dir),
        ...drawingsIn(join(dir, 'kept')),
        ...folderMove(join(dir, pictures), join(dir, newPictures)),
        ...(folder === store
          ? folderMove(dir, join(data, newStore, repo, name))
          : []),
      ];
    }),
    ...repos.flatMap((repo) => drawingsIn(join(repo, FOLDER))),
    ...folderMove(join(state, pictures), join(state, newPictures)),
  ];
};

const folderMove = (from: string, to: string): Move[] =>
  existsSync(from) && lstatSync(from).isDirectory() ? [[ from, to ]] : [];

/** a link git brought is no drawing, and is left */
const isFile = (path: string) => lstatSync(path).isFile();

const namesIn = (dir: string) =>
  existsSync(dir) && lstatSync(dir).isDirectory()
    ? readdirSync(dir).filter((name) => name !== '.DS_Store')
    : [];

const filesIn = (path: string): string[] => {
  if (!existsSync(path)) return [];
  const is = lstatSync(path);
  if (is.isFile()) return LEFT_BY_A_STOP.test(basename(path)) ? [] : [ path ];

  return is.isDirectory()
    ? namesIn(path).flatMap((name) => filesIn(join(path, name)))
    : [];
};

/** a file half written beside its own, `write-whole.ts`: nothing reads it, and the next write takes its place */
const LEFT_BY_A_STOP = /^\..+\.new(?:\.[^.]+)?$/u;

/** the files whose fields carry our names */
const writtenIn = (path: string) =>
  filesIn(path).filter(
    (file) =>
      DRAWING_ENDINGS.some((ending) => file.endsWith(ending)) ||
      [ OLD_LIST, 'comments.jsonl', 'edits.jsonl', 'last-round.json' ].includes(
        basename(file),
      ),
  );

/** a line at a time: whether one is about a drawing is said in it */
const oldTextOf = (text: string) => text.split('\n').map(inOldNames).join('\n');

/** what the files hold, under whichever names */
const sumsOf = (paths: readonly string[]) =>
  [ ...new Set(paths.flatMap(filesIn)) ]
    .map((file) => {
      const bytes = readFileSync(file);
      const text = bytes.toString('utf8');
      const said = [ LIST, OLD_LIST ].some((name) => file.endsWith(name))
        ? oldTextOf(withTopKey(text, 'decisions', 'asks') ?? text)
        : /\.jsonl?$/u.test(file)
          ? oldTextOf(text)
          : bytes;

      return createHash('sha256').update(said).digest('hex');
    })
    .toSorted();

/** a json with one key of its outermost object under another name, every other letter as it was; undefined when neither stands there, or both */
const withTopKey = (text: string, from: string, to: string) => {
  const file = objectIn(text);
  if (!file || from in file === to in file) return undefined;
  if (to in file) return text;

  // the same key may stand deeper too, before it
  return [ ...text.matchAll(new RegExp(`"${ from }"(?=\\s*:)`, 'gu')) ]
    .map(
      ({ index }) =>
        `${ text.slice(0, index) }"${ to }"${ text.slice(index + from.length + 2) }`,
    )
    .find((next) => to in (objectIn(next) ?? {}));
};
const objectIn = (text: string) => {
  try {
    const file: unknown = JSON.parse(text);

    return typeof file === 'object' && file !== null ? file : undefined;
  } catch {
    return undefined;
  }
};

const [ LIST, OLD_LIST ] = DECISION_FILES;
/** a design's own, right in its folder; a link that leads out of the folder is no design */
const listsIn = (folders: readonly string[], name: string) =>
  folders
    .flatMap((folder) =>
      namesIn(folder)
        .filter((design) => isInside(folder, join(folder, design)))
        .map((design) => join(folder, design, name)),
    )
    .filter((list) => existsSync(list) && isFile(list));

/** a repo's folder and then the store's own go once nothing is in them */
const dropEmpty = (dir: string) => {
  for (const path of [ ...namesIn(dir).map((name) => join(dir, name)), dir ])
    if (
      existsSync(path) &&
      lstatSync(path).isDirectory() &&
      readdirSync(path).length === 0
    )
      rmdirSync(path);
};

/** in the data folder, beside what it is a copy of */
const COPIES = 'before-rename-';

type Move = readonly [from: string, to: string];

interface Places {
  data:    string;
  /** the folders of designs */
  designs: readonly string[];
  repos:   readonly string[];
  /** where the last round's screens lie */
  state:   string;
}

export interface Renamed {
  copy?:  string;
  /** how many files hold the same before and after */
  files?: number;
  /** on the way back: a designer's list under its new name, which both builds read */
  kept:   readonly string[];
  /** what stands under both names, and so stays */
  left:   readonly string[];
  moved:  number;
  /** files whose fields went back to the old names */
  turned: number;
}
