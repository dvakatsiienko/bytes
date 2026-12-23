import { importOld } from './job-log.ts';
import { checkReplies } from './log-file.ts';

let turn: Promise<unknown> = Promise.resolve();
/**
 * Every write reads the log first and decides from it; two at once would both
 * see the round open. So they run one after another, dima's and the designer's alike.
 */
export const inTurn = <T>(
  jobDir: string,
  write: () => Promise<T>,
): Promise<T> => {
  const next = turn.then(async () => {
    checkReplies(jobDir);
    await importOld(jobDir);

    return write();
  });
  turn = next.catch(() => undefined);

  return next;
};
