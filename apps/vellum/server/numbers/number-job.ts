import { randomUUID } from 'node:crypto';
import { readFileSync, realpathSync } from 'node:fs';
import { mkdir, readdir, readFile, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import type { NumberedBoards } from '../../wire/index.ts';
import { inJobs } from '../inside.ts';
import { besideOf, swapIf } from '../write-whole.ts';
import { copiesOf, inCopies, isBoard } from './copies.ts';
import { numberBoard } from './number-board.ts';

/**
 * Every board of a job gets its numbers, and is copied as it stands then: the
 * next round looks there for a number its file has lost. One copy a board, the
 * last round's. A board that can't be numbered is named, and stops nothing.
 */
export const numberJob = async (
  jobDir: string,
  boardsDir: string,
): Promise<NumberedBoards> => {
  const copies = copiesOf(jobDir);
  await mkdir(copies, { recursive: true });
  const names = (await readdir(boardsDir)).filter(isBoard);
  const written: string[] = [];
  const failed: NumberedBoards[ 'failed' ] = [];

  await Promise.all(
    names.map(async (name) => {
      try {
        const copy = inCopies(join(copies, name));
        const before = await readFile(copy, 'utf8').catch(() => undefined);
        const { isChanged, text } = await writeNumbers(
          inJobs(jobDir, join(boardsDir, name)),
          (now) => numberBoard(now, before),
        );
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

  return { failed, written: written.toSorted() };
};

/** the designer may be saving the board this very moment: a file that changed since it was read is read anew, never written over */
export const writeNumbers = async (
  path: string,
  change: (text: string) => string,
) => {
  const file = realpathSync(path);
  // two boards may be one file, by a link
  const beside = `${ besideOf(file) }.${ randomUUID() }`;

  for (let tries = 0; tries < TRIES; tries += 1) {
    const bytes = await readFile(file);
    const text = bytes.toString('utf8');
    // written back it would not be the same file
    if (!Buffer.from(text).equals(bytes))
      throw new Error('it is not utf-8 text');
    const isStill = () => {
      try {
        return bytes.equals(readFileSync(file));
      } catch {
        return false;
      }
    };
    const next = change(text);
    if (next === text || text.trim() === '') {
      // a program that opened it to write empties it first, and fills it in parts
      await later(LATE_MS);
      if (text !== '' && isStill()) return { isChanged: false, text };
    } else if (await swapIf(file, next, isStill, () => later(LATE_MS), beside))
      return { isChanged: true, text: next };
  }

  throw new Error('it was being saved just then');
};

const later = (ms: number) =>
  new Promise<void>((resolve) => {
    setTimeout(resolve, ms);
  });

const TRIES = 3;
/** a program that had the file open still writes into it for a moment */
const LATE_MS = 150;
