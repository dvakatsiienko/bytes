import { createHash } from 'node:crypto';
import {
  existsSync,
  readdirSync,
  readlinkSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { mkdir, readdir, readFile, unlink, writeFile } from 'node:fs/promises';
import { basename, dirname, join, resolve } from 'node:path';

import type { NumberedBoards } from '../../wire/index.ts';
import { boardCopiesDir } from '../place.ts';
import { numberBoard } from './number-board.ts';
import { putBackLeft, swapFile } from './swap-file.ts';

/**
 * Every board of a job gets its numbers, and is copied as it stands then: the
 * next round looks there for a number its file has lost. One copy a board, the
 * last round's. A board that can't be numbered is named, and stops nothing.
 */
export const numberJob = async (
  jobDir: string,
  boardsDir: string,
): Promise<NumberedBoards> => {
  restoreBoards(boardsDir);
  const copies = copiesOf(jobDir);
  await mkdir(copies, { recursive: true });
  const names = (await readdir(boardsDir)).filter(isBoard);
  const written: string[] = [];
  const failed: NumberedBoards[ 'failed' ] = [];

  await Promise.all(
    names.map(async (name) => {
      try {
        const copy = join(copies, name);
        const before = await readFile(copy, 'utf8').catch(() => undefined);
        let isChanged = false;
        const text = await swapFile(
          join(boardsDir, name),
          (now) => {
            const next = numberBoard(now, before);
            isChanged = next !== now;

            return next;
          },
          () => {
            // what was numbered was half a save: the copy before it is the one to put back from
            if (before === undefined) rmSync(copy, { force: true });
            else writeFileSync(copy, before);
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
  for (const name of await readdir(copies))
    if (!names.includes(name)) await unlink(join(copies, name));

  return { failed, written: written.toSorted() };
};

/** a board whose numbering was cut off half way is as the designer saved it last, and named */
export const restoreBoards = (boardsDir: string) => {
  // a linked board lies in another folder, and so does what a cut left of it
  const linked = readdirSync(boardsDir, { withFileTypes: true })
    .filter((entry) => entry.isSymbolicLink() && isBoard(entry.name))
    .map(({ name }) =>
      dirname(resolve(boardsDir, readlinkSync(join(boardsDir, name)))),
    )
    .filter((dir) => existsSync(dir));

  for (const name of [ ...new Set([ boardsDir, ...linked ]) ].flatMap(putBackLeft))
    console.warn(
      `vellum: put ${ name } back, its numbering was cut off half way`,
    );
};

/** outside the job, so the designer's folder and its git hold only the boards */
const copiesOf = (jobDir: string) => {
  const path = realpathSync(jobDir);
  const hash = createHash('sha1').update(path).digest('hex').slice(0, 8);

  return join(boardCopiesDir(), `${ basename(path) }-${ hash }`);
};

const isBoard = (name: string) =>
  name.endsWith('.dc.html') && !name.startsWith('.');
