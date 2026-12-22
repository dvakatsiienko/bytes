import { link, open, readFile, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import { parseLog } from './log.ts';
import type { Message } from './log.ts';

const logFile = 'messages.jsonl';

export const readLog = async (jobDir: string) => {
  const text = await readFile(join(jobDir, logFile), 'utf8').catch(
    (error: NodeJS.ErrnoException) => {
      if (error.code === 'ENOENT') return undefined;
      throw error;
    },
  );

  return text === undefined ? undefined : parseLog(text);
};

/**
 * Adds the lines in one write, which the system never mixes with another
 * process's, and returns once they are on the disk itself. A line a crash cut
 * short gets its line end first, so it spoils nothing but itself.
 */
export const appendLog = async (
  jobDir: string,
  messages: readonly Message[],
) => {
  const handle = await open(join(jobDir, logFile), 'a+');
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

/** starts the log with these lines, all or none; a log another process started first stays */
export const startLog = async (
  jobDir: string,
  messages: readonly Message[],
) => {
  const path = join(jobDir, logFile);
  const temp = `${ path }.${ process.pid }.${ crypto.randomUUID() }.tmp`;
  await writeFile(temp, linesOf(messages));
  await link(temp, path)
    .catch((error: NodeJS.ErrnoException) => {
      if (error.code !== 'EEXIST') throw error;
    })
    .finally(() => unlink(temp));
};

const linesOf = (messages: readonly Message[]) =>
  messages.map((message) => `${ JSON.stringify(message) }\n`).join('');
