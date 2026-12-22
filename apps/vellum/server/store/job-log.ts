import { existsSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import { readAsks, stampRounds, writeAsks } from './asks-file.ts';
import { readJson } from './json-file.ts';
import { appendLog, readLog, startLog } from './log-file.ts';
import { foldLog } from './log.ts';
import type { Log } from './log.ts';
import { importAnswers } from './old-answers.ts';

/** the job's log, folded; the first read of an older job turns its `answers.json` into one */
export const readJobLog = async (jobDir: string): Promise<JobLog> => {
  const found = await readLog(jobDir);
  // said at every read, so a crash right after the import cannot leave it unsaid
  if (found) await markImported(jobDir);
  const { messages, ...files } = found ?? (await importOld(jobDir));

  return { ...foldLog(messages), ...files };
};

const markImported = async (jobDir: string) => {
  const path = join(jobDir, importedFile);
  if (existsSync(path) || !existsSync(join(jobDir, 'answers.json'))) return;
  await writeFile(
    path,
    'answers.json is in replies/ now; while this file is here it is never read again\n',
  );
};

/** beside `answers.json`: outside the folder he may delete and the file the designer rewrites */
const importedFile = '.answers-imported';

const importOld = async (jobDir: string) => {
  const nothing = { broken: [], messages: [], rounds: new Set<number>() };
  const old = await readJson(join(jobDir, 'answers.json'), null);
  if (old === null) return nothing;
  // the log was here already, and somebody deleted it: it stays gone
  if (existsSync(join(jobDir, importedFile)))
    // or another process read it in a moment ago
    return (await readLog(jobDir)) ?? nothing;
  const asks = await readAsks(jobDir);
  const messages = importAnswers(old, asks.asks, asks.round);
  await startLog(jobDir, messages).catch(async (error: unknown) => {
    // another process started it first
    if (!(await readLog(jobDir))) throw error;
  });
  await markImported(jobDir);
  // the round of today has its file, also when nothing was said in it yet
  await appendLog(jobDir, asks.round, []);
  const log = (await readLog(jobDir)) ?? nothing;
  await writeAsks(
    jobDir,
    stampRounds(await readAsks(jobDir), foldLog(log.messages)),
  );

  return log;
};

export type JobLog = Log & {
  /** the lines that cannot be read, by place */
  broken: readonly string[];
  /** the rounds whose file is there */
  rounds: ReadonlySet<number>;
};
