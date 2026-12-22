import { randomUUID } from 'node:crypto';
import {
  mkdir,
  open,
  readdir,
  readFile,
  rename,
  rm,
  writeFile,
} from 'node:fs/promises';
import { join } from 'node:path';

import { parseLog } from './log.ts';
import type { Message } from './log.ts';

/** the log on disk: `replies/round-<n>.jsonl` in the job's folder; a file or the whole folder may be deleted by hand */

export const repliesDir = 'replies';
const roundFile = /^round-(?<round>\d+)\.jsonl$/u;

export const roundPath = (jobDir: string, round: number) =>
  join(jobDir, repliesDir, `round-${ round }.jsonl`);

export const readLog = async (jobDir: string) => {
  const names = await readdir(join(jobDir, repliesDir)).catch(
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

/**
 * Adds the lines in one write, which the system never mixes with another
 * process's, and returns once they are on the disk itself. A line a crash cut
 * short gets its line end first, so it spoils nothing but itself. With no
 * lines it only makes the round's file.
 */
export const appendLog = async (
  jobDir: string,
  round: number,
  messages: readonly Message[],
) => {
  await mkdir(join(jobDir, repliesDir), { recursive: true });
  const handle = await open(roundPath(jobDir, round), 'a+');
  try {
    const { size } = await handle.stat();
    const last = Buffer.alloc(1);
    if (size > 0) await handle.read(last, 0, 1, size - 1);
    const isCut = size > 0 && last.toString() !== '\n';
    await handle.appendFile(`${ isCut ? '\n' : '' }${ linesOf(messages) }`);
    await handle.sync();
  } finally {
    await handle.close();
  }
};

/** starts the log with these lines, all files or none; a log another process started first stays */
export const startLog = async (
  jobDir: string,
  messages: readonly Message[],
) => {
  const temp = join(jobDir, `.${ repliesDir }-${ randomUUID() }`);
  await mkdir(temp);

  for (const [ round, lines ] of Map.groupBy(messages, ({ round }) => round))
    await writeFile(join(temp, `round-${ round }.jsonl`), linesOf(lines));
  await rename(temp, join(jobDir, repliesDir)).catch(async (error: unknown) => {
    await rm(temp, { force: true, recursive: true });
    throw error;
  });
};

const linesOf = (messages: readonly Message[]) =>
  messages.map((message) => `${ JSON.stringify(message) }\n`).join('');
