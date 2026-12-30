import { parseArgs } from 'node:util';

import {
  clearedDecisions,
  heldOf,
  InputError,
  movedOnDisk,
  readDecisions,
  readDesignLog,
  threadsOfDecisions,
  unreadOf,
} from '../server/store/index.ts';
import type { Log, Thread } from '../server/store/index.ts';
import { decisionNameOf, isDecisionSaid } from '../wire/index.ts';
import type { HandedOver } from '../wire/index.ts';
import { post } from './client.ts';
import { describeHandedOver, designCall } from './comment-words.ts';
import {
  describeHandover,
  describeThread,
  findThreads,
  warnBroken,
} from './words.ts';

/** what dima said, one short block a decision */
export const replies = async (designDir: string, filters: string[]) => {
  const { values } = parseArgs({
    args:    filters,
    options: {
      all:      { type: 'boolean' },
      // the flag of before, still typed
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
  const decisions = await readDecisions(designDir);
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
      threadsOfDecisions(
        decisions,
        log,
        await movedOnDisk(designDir, decisions, log),
      ),
    );
  const toldOf = (thread: Thread) =>
    (news && news.get(thread)) || heldOf(log, thread);
  const threads = findThreads(log, {
    decision: said,
    round:    hasFilter ? round : decisions.round,
    search:   values.search,
    unread:   news ? new Set(news.keys()) : undefined,
  });
  const gone = clearedDecisions(decisions, log).filter(({ id }) =>
    said?.some((one) => isDecisionSaid(id, one)),
  );

  for (const decision of gone)
    console.log(
      `${ decisionNameOf(decision.id) }, round ${ decision.round }, cleared — ${ decision.question }`,
    );

  if (threads.length === 0 && gone.length > 0) return;
  if (threads.length === 0)
    console.log(
      hasFilter
        ? 'no replies match'
        : `no replies in round ${ decisions.round } yet — --all looks through every round`,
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
