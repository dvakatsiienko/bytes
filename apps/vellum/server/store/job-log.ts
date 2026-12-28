import { readLog } from './log-file.ts';
import { foldLog } from './log.ts';
import type { Log } from './log.ts';

/** the job's log, folded; a read changes nothing on disk */
export const readJobLog = async (jobDir: string): Promise<JobLog> => {
  const { messages, ...files } = (await readLog(jobDir)) ?? {
    broken:   [],
    messages: [],
    rounds:   new Set<number>(),
  };

  return { ...foldLog(messages), ...files };
};

export type JobLog = Log & {
  /** the lines that cannot be read, by place */
  broken: readonly string[];
  /** the rounds whose file is there */
  rounds: ReadonlySet<number>;
};
