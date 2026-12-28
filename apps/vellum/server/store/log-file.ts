import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';

import { inJobs } from '../inside.ts';
import { appendLines } from '../lines/index.ts';
import { parseLog } from './log.ts';
import type { Message } from './log.ts';

/** the log on disk: `replies/round-<n>.jsonl` in the job's folder; a file or the whole folder may be deleted by hand */

export const repliesDir = 'replies';
const roundFile = /^round-(?<round>\d+)\.jsonl$/u;

export const roundPath = (jobDir: string, round: number) =>
  inJobs(jobDir, join(jobDir, repliesDir, `round-${ round }.jsonl`));

export const readLog = async (jobDir: string) => {
  const names = await readdir(inJobs(jobDir, join(jobDir, repliesDir))).catch(
    (error: NodeJS.ErrnoException) => {
      if (error.code === 'ENOENT') return undefined;
      throw error;
    },
  );
  if (!names) return undefined;
  const rounds = names
    .flatMap((name) =>
      Number(roundFile.exec(name)?.groups?.round ?? Number.NaN),
    )
    .filter((round) => Number.isInteger(round))
    .toSorted((a, b) => a - b);
  const files = await Promise.all(
    rounds.map(async (round) => ({
      name: `round-${ round }.jsonl`,
      text: await readFile(roundPath(jobDir, round), 'utf8').catch(
        (error: NodeJS.ErrnoException) => {
          // deleted since the folder was listed
          if (error.code === 'ENOENT') return '';
          throw error;
        },
      ),
    })),
  );

  return { ...parseLog(files), rounds: new Set(rounds) };
};

/** adds the lines to the round's file; with no lines it only makes the file */
export const appendLog = (
  jobDir: string,
  round: number,
  messages: readonly Message[],
) => appendLines(roundPath(jobDir, round), messages);
