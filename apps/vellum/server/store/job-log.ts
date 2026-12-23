import { existsSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import { inJobs } from '../inside.ts';
import { readAsks, stampRounds, writeAsks } from './asks-file.ts';
import { readJson } from './json-file.ts';
import { appendLog, readLog, repliesDir, startLog } from './log-file.ts';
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
  // or the server took the old file in a moment ago
  if (existsSync(importedPath(jobDir)))
    return (await readLog(jobDir)) ?? nothing;
  const old = await readJson(answersPath(jobDir), null);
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
  if (existsSync(importedPath(jobDir)) || !existsSync(answersPath(jobDir)))
    return;

  // a log that is here already: a crash cut the import short, so what is left of it runs again
  const log = (await readLog(jobDir)) ?? (await readOld(jobDir));
  if (!existsSync(inJobs(jobDir, join(jobDir, repliesDir))))
    await startLog(jobDir, log.messages);
  const asks = await readAsks(jobDir);
  await appendLog(jobDir, asks.round, []);
  await writeAsks(jobDir, stampRounds(asks, foldLog(log.messages)));
  await writeFile(
    importedPath(jobDir),
    'answers.json is in replies/ now; while this file is here it is never read again\n',
  );
};

/** beside `answers.json`: outside the folder he may delete and the file the designer rewrites */
const importedPath = (jobDir: string) =>
  inJobs(jobDir, join(jobDir, '.answers-imported'));

const answersPath = (jobDir: string) =>
  inJobs(jobDir, join(jobDir, 'answers.json'));

export type JobLog = Log & {
  /** the lines that cannot be read, by place */
  broken: readonly string[];
  /** the rounds whose file is there */
  rounds: ReadonlySet<number>;
};
