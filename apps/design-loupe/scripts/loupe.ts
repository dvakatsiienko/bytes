import { existsSync, readFileSync, watch } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';

import {
  claimPush,
  InputError,
  markAsk,
  markDelivered,
  readJob,
  readJobLog,
} from '../server/job.ts';
import { handoversFor } from '../server/log.ts';
import {
  describeHandover,
  describeThread,
  findThreads,
} from '../server/replies.ts';
import { askPath } from '../src/route.ts';
import { oneAtATime } from './one-at-a-time.ts';

const usage = `loupe <verb> <job dir> — the designer's side of design-loupe

  round <job>                      check asks.json, stamp the round as pushed, print the one push
                                   line to send (PushNotification); a second call for the same
                                   round exits 1
  wait <job>                       one block per handover — every open ask answered, or dima's
                                   «send to designer» — until stopped; run it under Monitor, the session
                                   wakes once per round, never per answer; a handover made while no
                                   wait ran is printed first
  replies <job> [filters]          what dima answered, one short block an ask, every version, newest first:
                                     --new           handed over, not marked seen or applied yet
                                     --round <n>     said in that round
                                     --ask <ask-id>  one ask
                                     --search <text> in the questions, picks and notes
  mark <job> <ask-id> seen         the designer read the answer
  mark <job> <ask-id> applied <v>  the answer landed in board version <v> (e.g. v1.20)

  the page runs at http://localhost:\${PORT:-5181}`;

const [ verb, jobArg, ...rest ] = process.argv.slice(2);
const fail = (message: string, code = 2): never => {
  console.error(`loupe: ${ message }`);
  process.exit(code);
};
if (!verb || verb === '--help' || verb === '-h') {
  console.log(usage);
  process.exit(verb ? 0 : 2);
}
if (!jobArg) fail(`${ verb } needs a job dir — loupe --help`);
const jobDir = resolve(jobArg ?? '');
if (!existsSync(join(jobDir, 'asks.json'))) fail(`no asks.json in ${ jobDir }`);
// a worktree's dev server runs at 5181 + its offset (`worktree:seed`), so the push link must too
const offsetFile = resolve(import.meta.dirname, '../../../.worktree-offset');
const offset = existsSync(offsetFile)
  ? Number(readFileSync(offsetFile, 'utf8').trim()) || 0
  : 0;
const origin = `http://localhost:${ process.env.PORT ?? 5181 + offset }`;
/** how soon a failed read is tried again; above the dispatch, which runs the verbs before any later const exists */
const RETRY_MS = 500;

try {
  if (verb === 'round') await round();
  else if (verb === 'wait') await wait();
  else if (verb === 'mark') await mark();
  else if (verb === 'replies') await replies();
  else fail(`no verb ${ verb } — loupe --help`);
} catch (error) {
  if (error instanceof InputError) fail(error.message, 1);
  fail(error instanceof Error ? error.message : String(error));
}

async function round() {
  // readJob first: a bad board name or a broken file fails here, before anything is stamped
  const job = await readJob(jobDir);
  // a moved ask is locked until it is re-pinned, so it is not one to push
  const open = job.asks.filter((ask) => ask.state === 'open' && !ask.isMoved);
  const [ first ] = open;
  if (!first)
    throw new InputError(
      `nothing open in round ${ job.round }, so there is nothing to push`,
    );
  const asks = await claimPush(jobDir);
  console.log(
    `${ job.name } · round ${ asks.round }: ${ open.length } ${ open.length === 1 ? 'ask' : 'asks' } → ${ origin }${ askPath(job.name, first.id) }`,
  );
}

async function wait() {
  const job = await readJob(jobDir);
  console.error(`loupe: waiting on the next handover for ${ job.name }`);
  const printed = new Set<string>();
  let before: ReadonlySet<string> | undefined;
  const check = async () => {
    const log = await readJobLog(jobDir);
    warnBroken(log.broken);
    const next = handoversFor(log, { before, printed }, isRunning);
    const { fresh, shared, taken } = next;
    const blocks = [
      ...taken.map(
        (handover) =>
          `printed before, by another wait that still runs:\n${ describeHandover(log, handover) }`,
      ),
      ...[ ...shared, ...fresh ].map((handover) =>
        describeHandover(log, handover),
      ),
    ];
    before = next.before;
    if (blocks.length === 0) return;
    // one write per wake: Monitor turns lines that land together into one notification
    await say(blocks.join('\n'));

    for (const { id } of [ ...taken, ...shared, ...fresh ]) printed.add(id);

    for (const { id } of fresh) await markDelivered(jobDir, id);
  };
  // one check at a time: two fs events close together (a rename, asks.json right after messages.jsonl)
  // would both see the new handover before either marks it printed, and print it twice
  const checkOnce = oneAtATime(check);
  const checkSoon = () => {
    checkOnce().catch((error: unknown) => {
      // a half-written file retries; a bug in this script never hides behind the retry
      if (error instanceof ReferenceError || error instanceof TypeError) {
        console.error(`loupe: wait stopped — ${ error.message }`);
        process.exit(1);
      }
      setTimeout(checkSoon, RETRY_MS);
    });
  };
  watch(jobDir, (_event, name) => {
    if (name === 'messages.jsonl' || name === 'asks.json') checkSoon();
  });
  checkSoon();
  // a held-open process: Monitor ends it
  await new Promise(() => {
    // never settles
  });
}

/** resolves once the words are out of this process; a closed pipe fails here, and nothing is marked */
function say(text: string) {
  return new Promise<void>((resolve, reject) => {
    process.stdout.write(`${ text }\n`, (error) =>
      error ? reject(error) : resolve(),
    );
  });
}

function isRunning(pid: number) {
  if (pid === 0 || pid === process.pid) return false;
  try {
    process.kill(pid, 0);

    return true;
  } catch {
    return false;
  }
}

function warnBroken(lines: readonly number[]) {
  if (lines.length > 0)
    console.error(
      `loupe: messages.jsonl line ${ lines.join(', ') } cannot be read and is skipped`,
    );
}

async function replies() {
  const { values } = parseArgs({
    args:    rest,
    options: {
      ask:    { type: 'string' },
      new:    { type: 'boolean' },
      round:  { type: 'string' },
      search: { type: 'string' },
    },
  });
  const round = values.round === undefined ? undefined : Number(values.round);
  if (round !== undefined && !Number.isInteger(round))
    fail('--round takes a number');
  const log = await readJobLog(jobDir);
  warnBroken(log.broken);
  const threads = findThreads(log, {
    ask:    values.ask,
    isNew:  values.new === true,
    round,
    search: values.search,
  });
  console.log(
    threads.length === 0
      ? 'no replies match'
      : threads.map((thread) => describeThread(log, thread)).join('\n\n'),
  );
}

async function mark() {
  const [ id, as, version ] = rest;
  if (!id || (as !== 'seen' && as !== 'applied'))
    fail('mark <job> <ask-id> seen | applied <version>');
  if (as === 'applied' && !version)
    fail('applied needs the board version, e.g. v1.20');
  await markAsk(
    jobDir,
    as === 'seen'
      ? { as, id: id ?? '' }
      : { as: 'applied', id: id ?? '', version: version ?? '' },
  );
  console.log(`loupe: ${ id } ${ as }${ version ? ` in ${ version }` : '' }`);
}
