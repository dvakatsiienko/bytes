import { readLog } from './log-file.ts';
import { foldLog } from './log.ts';
import type { Log } from './log.ts';

/** the design's log, folded; a read changes nothing on disk */
export const readDesignLog = async (designDir: string): Promise<DesignLog> => {
  const { messages, ...files } = (await readLog(designDir)) ?? {
    broken:   [],
    messages: [],
    rounds:   new Set<number>(),
  };

  return { ...foldLog(messages), ...files };
};

export type DesignLog = Log & {
  /** the lines that cannot be read, by place */
  broken: readonly string[];
  /** the rounds whose file is there */
  rounds: ReadonlySet<number>;
};
