import { existsSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import { readAsks, stampRounds, writeAsks } from './asks-file.ts';
import { readJson } from './json-file.ts';
import { appendLog, readLog, startLog } from './log-file.ts';
import { foldLog } from './log.ts';
import type { Log } from './log.ts';
import { importAnswers } from './old-answers.ts';

/** the job's log, folded; a read changes nothing on disk, an older job's `answers.json` included */
export const readJobLog = async (jobDir: string): Promise<JobLog> => {
  const { messages, ...files } =
    (await readLog(jobDir)) ?? (await readOld(jobDir));

  return { ...foldLog(messages), ...files };
};

/** the lines an `answers.json` from before the log would become */
const readOld = async (jobDir: string) => {
  const nothing = { broken: [], messages: [], rounds: new Set<number>() };
  // the log was here already, and somebody deleted it: it stays gone
  if (existsSync(join(jobDir, importedFile))) return nothing;
  const old = await readJson(join(jobDir, 'answers.json'), null);
  if (old === null) return nothing;
  const asks = await readAsks(jobDir);
  // round by round, as the files hold them
  const messages = importAnswers(old, asks.asks, asks.round).toSorted(
    (a, b) => a.round - b.round,
  );

  return {
    ...nothing,
    messages,
    // the round of today has its file, also when nothing was said in it yet
    rounds: new Set([ ...messages.map(({ round }) => round), asks.round ]),
  };
};

/** an older job's `answers.json` becomes its log, once; the server's to do, in one queue with its other writes */
export const importOld = async (jobDir: string) => {
  if (
    existsSync(join(jobDir, importedFile)) ||
    !existsSync(join(jobDir, 'answers.json'))
  )
    return;

  // a log that is here already: a crash came right after the import, before it was said
  if (!(await readLog(jobDir))) {
    const { messages } = await readOld(jobDir);
    await startLog(jobDir, messages);
    const asks = await readAsks(jobDir);
    await appendLog(jobDir, asks.round, []);
    await writeAsks(jobDir, stampRounds(asks, foldLog(messages)));
  }
  await writeFile(
    join(jobDir, importedFile),
    'answers.json is in replies/ now; while this file is here it is never read again\n',
  );
};

/** beside `answers.json`: outside the folder he may delete and the file the designer rewrites */
const importedFile = '.answers-imported';

export type JobLog = Log & {
  /** the lines that cannot be read, by place */
  broken: readonly string[];
  /** the rounds whose file is there */
  rounds: ReadonlySet<number>;
};
