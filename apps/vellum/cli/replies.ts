import { parseArgs } from 'node:util';

import {
  clearedAsks,
  InputError,
  leftOf,
  readAsks,
  readDesignLog,
  threadsOfAsks,
  unprintedOf,
} from '../server/store/index.ts';
import type { Log } from '../server/store/index.ts';
import type { HandedOver } from '../wire/index.ts';
import { post } from './client.ts';
import { describeHandedOver, designCall } from './comment-words.ts';
import {
  describeHandover,
  describeThread,
  findThreads,
  warnBroken,
} from './words.ts';

/** what dima said, one short block an ask */
export const replies = async (designDir: string, filters: string[]) => {
  const { values } = parseArgs({
    args:    filters,
    options: {
      all:      { type: 'boolean' },
      ask:      { type: 'string' },
      handover: { multiple: true, type: 'string' },
      new:      { type: 'boolean' },
      round:    { type: 'string' },
      search:   { type: 'string' },
    },
  });
  const round = values.round === undefined ? undefined : Number(values.round);
  if (round !== undefined && !Number.isInteger(round))
    throw new Error('--round takes a number');
  const log = await readDesignLog(designDir);
  warnBroken(log.broken);
  if (values.handover) return printAgain(designDir, log, values.handover);
  const asks = await readAsks(designDir);
  const today = threadsOfAsks(asks, log, new Set());
  const hasFilter = Object.keys(values).length > 0;
  const threads = findThreads(log, {
    ask:  values.ask,
    left: values.new
      ? new Set([
          ...leftOf(log, today).map(({ thread }) => thread),
          ...unprintedOf(log, today),
        ])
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

/** a handover as `wait` printed it, its comments too; it uses up nothing and marks nothing */
const printAgain = async (
  designDir: string,
  log: Log,
  names: readonly string[],
) => {
  const missing: string[] = [];

  for (const name of new Set(names)) {
    const parts = log.handovers.filter(
      ({ handover }) => name.length >= 4 && handover.startsWith(name),
    );
    const [ first ] = parts;
    if (!first) {
      missing.push(name);
      continue;
    }
    const brought = await post<HandedOver>(designDir, 'comments/handed-over', {
      handover: first.handover,
      isAgain:  true,
    });
    console.log(
      [
        ...describeHandover(log, parts, designDir),
        ...describeHandedOver(brought, designCall(designDir)),
      ].join('\n'),
    );
  }
  if (missing.length > 0)
    throw new InputError(`there is no handover ${ missing.join(', ') }`);
};
