import { randomUUID } from 'node:crypto';
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  readlinkSync,
  renameSync,
  rmSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { mkdir, readdir, readFile, unlink, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';

import type { NumberedBoards } from '../../wire/index.ts';
import { inJobs, isInside } from '../inside.ts';
import { copiesOf, inCopies, isBoard } from './copies.ts';
import { numberBoard, withoutNumbers } from './number-board.ts';
import { hashOf, putBackLeft, swapFile } from './swap-file.ts';

/**
 * Every board of a job gets its numbers, and is copied as it stands then: the
 * next round looks there for a number its file has lost. One copy a board, the
 * last round's. A board that can't be numbered is named, and stops nothing.
 */
export const numberJob = async (
  jobDir: string,
  boardsDir: string,
): Promise<NumberedBoards> => {
  restoreBoards(jobDir, boardsDir);
  const copies = copiesOf(jobDir);
  await mkdir(copies, { recursive: true });
  const found = foundSaves(jobDir, copies, boardsDir);
  const names = (await readdir(boardsDir)).filter(isBoard);
  const written: string[] = [];
  const failed: NumberedBoards[ 'failed' ] = [];

  await Promise.all(
    names.map(async (name) => {
      try {
        const copy = inCopies(join(copies, name));
        const before = await readFile(copy, 'utf8').catch(() => undefined);
        let isChanged = false;
        const text = await swapFile(
          inJobs(jobDir, join(boardsDir, name)),
          (now) => {
            const next = numberBoard(now, before);
            isChanged = next !== now;

            return next;
          },
          keeperOf(copies),
          () => {
            // what was numbered was half a save: the copy before it is the one to put back from
            if (before === undefined) rmSync(copy, { force: true });
            else writeFileSync(inCopies(copy), before);
            console.warn(
              `vellum: ${ name } was saved while its numbers went in; the save stands, the next round puts the numbers back`,
            );
          },
        );
        if (text === undefined) throw new Error('it was being saved just then');
        if (isChanged) written.push(name);
        if (text !== before) await writeFile(copy, text);
      } catch (error) {
        failed.push({
          board: name,
          why:   error instanceof Error ? error.message : String(error),
        });
      }
    }),
  );

  // a board that is gone from the job needs no copy
  for (const name of (await readdir(copies)).filter(isBoard))
    if (!names.includes(name)) await unlink(join(copies, name));

  return { failed, found, written: written.toSorted() };
};

/** a board whose numbering was cut off half way is as the designer saved it last, and named */
export const restoreBoards = (jobDir: string, boardsDir: string) => {
  const keep = keeperOf(copiesOf(jobDir));
  // a linked board lies in another folder, and so does what a cut left of it
  const linked = readdirSync(boardsDir, { withFileTypes: true })
    .filter((entry) => entry.isSymbolicLink() && isBoard(entry.name))
    .map(({ name }) =>
      dirname(resolve(boardsDir, readlinkSync(join(boardsDir, name)))),
    )
    .filter(
      (dir) => existsSync(dir) && isInside(dirname(resolve(jobDir)), dir),
    );

  for (const name of [ ...new Set([ boardsDir, ...linked ]) ].flatMap((dir) =>
    putBackLeft(dir, keep),
  ))
    console.warn(
      `vellum: put ${ name } back, its numbering was cut off half way`,
    );
};

/**
 * A board's file that another one took the place of is put beside the copies
 * until the next round, under what it held then. A program that still had it open
 * may write into it, and that save is in no board: the next round finds it here.
 */
const keeperOf = (copies: string) => {
  return (path: string, name: string, hash: string) => {
    // asked at each file: a slow save is put away seconds after the round
    const dir = inCopies(join(copies, KEPT));
    mkdirSync(dir, { recursive: true });
    const kept = join(dir, `${ hash }.${ randomUUID().slice(0, 8) }.${ name }`);
    try {
      renameSync(path, kept);
    } catch {
      // the job lies on another disk
      copyFileSync(path, kept);
      unlinkSync(path);
    }
  };
};

/** the saves that went into a file after it was put away; they stay, under a name of their own, and the rest go */
const foundSaves = (
  jobDir: string,
  copies: string,
  boardsDir: string,
): NumberedBoards[ 'found' ] => {
  const dir = inCopies(join(copies, KEPT));
  if (!existsSync(dir)) return [];

  // what is kept is a file; a link was put there by somebody else
  const files = readdirSync(dir, { withFileTypes: true }).filter((entry) =>
    entry.isFile(),
  );

  return files.flatMap(({ name: kept }) => {
    const [ , hash, rest = '', board = '' ] =
      /^([\da-f]{8})\.([\da-f]{8}\.(.+))$/u.exec(kept) ?? [];
    if (!hash) return [];
    const path = join(dir, kept);
    const bytes = readFileSync(path);
    const isKnown =
      hashOf(bytes) === hash ||
      isSameBoard(jobDir, bytes.toString('utf8'), join(boardsDir, board));
    if (isKnown) {
      unlinkSync(path);

      return [];
    }
    const lost = inCopies(join(copies, FOUND, rest));
    mkdirSync(join(copies, FOUND), { recursive: true });
    renameSync(path, lost);

    return [{ board, path: lost }];
  });
};
const KEPT = 'kept';
const FOUND = 'found';

const isSameBoard = (jobDir: string, text: string, path: string) =>
  isInside(dirname(resolve(jobDir)), path) &&
  existsSync(path) &&
  withoutNumbers(readFileSync(path, 'utf8')) === withoutNumbers(text);
