import { createTurns } from '../turns.ts';
import { importOld } from './job-log.ts';

const turns = createTurns();
/**
 * Every write reads the log first and decides from it; two at once would both
 * see the round open. So they run one after another, dima's and the designer's alike.
 */
export const inTurn = <T>(
  jobDir: string,
  write: () => Promise<T>,
): Promise<T> =>
  turns(async () => {
    await importOld(jobDir);

    return write();
  });
