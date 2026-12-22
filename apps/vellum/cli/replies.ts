import { parseArgs } from 'node:util';

import {
  clearedAsks,
  leftOf,
  readAsks,
  readJobLog,
  threadsOfAsks,
} from '../server/store/index.ts';
import { describeThread, findThreads, warnBroken } from './words.ts';

/** what dima said, one short block an ask */
export const replies = async (jobDir: string, filters: string[]) => {
  const { values } = parseArgs({
    args:    filters,
    options: {
      all:    { type: 'boolean' },
      ask:    { type: 'string' },
      new:    { type: 'boolean' },
      round:  { type: 'string' },
      search: { type: 'string' },
    },
  });
  const round = values.round === undefined ? undefined : Number(values.round);
  if (round !== undefined && !Number.isInteger(round))
    throw new Error('--round takes a number');
  const log = await readJobLog(jobDir);
  warnBroken(log.broken);
  const asks = await readAsks(jobDir);
  const hasFilter = Object.keys(values).length > 0;
  const threads = findThreads(log, {
    ask:  values.ask,
    left: values.new
      ? new Set(
          leftOf(log, threadsOfAsks(asks, log, new Set())).map(
            ({ thread }) => thread,
          ),
        )
      : undefined,
    round:  hasFilter ? round : asks.round,
    search: values.search,
  });
  const gone = clearedAsks(asks, log).find((ask) => ask.id === values.ask);
  if (gone)
    console.log(`${ gone.id }, round ${ gone.round }, cleared — ${ gone.question }`);
  else if (threads.length === 0)
    console.log(
      hasFilter
        ? 'no replies match'
        : `no replies in round ${ asks.round } yet — --all looks through every round`,
    );
  else
    console.log(
      threads.map((thread) => describeThread(log, thread)).join('\n\n'),
    );
};
