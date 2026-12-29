import { parseArgs } from 'node:util';

import {
  clearedAsks,
  heldOf,
  InputError,
  movedOnDisk,
  readAsks,
  readDesignLog,
  threadsOfAsks,
  unreadOf,
} from '../server/store/index.ts';
import type { Log, Thread } from '../server/store/index.ts';
import { isAskSaid } from '../wire/index.ts';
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
      ask:      { multiple: true, type: 'string' },
      decision: { multiple: true, type: 'string' },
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
  const said =
    values.ask || values.decision
      ? [ ...(values.ask ?? []), ...(values.decision ?? []) ]
      : undefined;
  const hasFilter = Object.keys(values).length > 0;
  // a locked one is his to tick again: it is told with its new pin
  const news =
    values.new &&
    unreadOf(
      log,
      threadsOfAsks(asks, log, await movedOnDisk(designDir, asks, log)),
    );
  const toldOf = (thread: Thread) =>
    (news && news.get(thread)) || heldOf(log, thread);
  const threads = findThreads(log, {
    ask:    said,
    round:  hasFilter ? round : asks.round,
    search: values.search,
    unread: news ? new Set(news.keys()) : undefined,
  });
  const gone = clearedAsks(asks, log).filter(({ id }) =>
    said?.some((one) => isAskSaid(id, one)),
  );

  for (const ask of gone)
    console.log(`${ ask.id }, round ${ ask.round }, cleared — ${ ask.question }`);

  if (threads.length === 0 && gone.length > 0) return;
  if (threads.length === 0)
    console.log(
      hasFilter
        ? 'no replies match'
        : `no replies in round ${ asks.round } yet — --all looks through every round`,
    );
  else
    console.log(
      threads.map((thread) => describeThread(log, toldOf(thread))).join('\n\n'),
    );
  // printed is read: whoever asks for what is new was given it
  if (values.new && threads.length > 0)
    await post(designDir, 'replies/read', {
      pid:     process.pid,
      replies: threads.flatMap(
        (thread) => toldOf(thread).replies.at(-1)?.id ?? [],
      ),
    });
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
