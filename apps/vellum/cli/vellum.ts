import { execFile, spawnSync } from 'node:child_process';
import { existsSync, readFileSync, watch } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseArgs, promisify } from 'node:util';

import {
  claimPush,
  clearedAsks,
  clearRounds,
  InputError,
  markAsk,
  markDelivered,
  readAsks,
  readJob,
  readJobLog,
} from '../server/store/job.ts';
import { repliesDir } from '../server/store/log-file.ts';
import { handoversFor } from '../server/store/log.ts';
import type { Delivery, Log } from '../server/store/log.ts';
import { askPath } from '../src/nav/route.ts';
import { oneAtATime } from './one-at-a-time.ts';
import { describeHandover, describeThread, findThreads } from './replies.ts';

const usage = `vellum <verb> <job dir> — the designer's side of vellum

  round <job>                      check asks.json, stamp the round as pushed, print the one push
                                   line to send (PushNotification); a second call for the same
                                   round exits 1
  wait <job>                       one block per handover — every open ask answered, or dima's
                                   «send to designer» — until stopped; run it under Monitor, the session
                                   wakes once per round, never per answer; a handover made while no
                                   wait ran is printed first
  replies <job> [filters]          what dima answered in this round, one short block an ask, every version,
                                   newest first; a filter looks through every round:
                                     --all           the whole history
                                     --new           handed over, not marked seen or applied yet
                                     --round <n>     said in that round
                                     --ask <ask-id>  one ask
                                     --search <text> in the questions, picks and notes
  clear <job>                      move the finished rounds' files to the Trash; a round with a reply not sent
                                   or not printed by a wait, an ask still open, or a line that cannot be
                                   read is kept and named, exit 1
  mark <job> <ask-id> seen         the designer read the answer
  mark <job> <ask-id> applied <v>  the answer landed in board version <v> (e.g. v1.20)

  the page runs at http://localhost:\${PORT:-5181}`;

const [ verb, jobArg, ...rest ] = process.argv.slice(2);
const fail = (message: string, code = 2): never => {
  console.error(`vellum: ${ message }`);
  process.exit(code);
};
if (!verb || verb === '--help' || verb === '-h') {
  console.log(usage);
  process.exit(verb ? 0 : 2);
}
if (!jobArg) fail(`${ verb } needs a job dir — vellum --help`);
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
  else if (verb === 'clear') await clear();
  else fail(`no verb ${ verb } — vellum --help`);
} catch (error) {
  if (error instanceof InputError) fail(error.message, 1);
  fail(error instanceof Error ? error.message : String(error));
}

async function round() {
  // readJob first: a bad board name or a broken file fails here, before anything is stamped
  const job = await readJob(jobDir);
  const cleared = job.asks.filter((ask) => ask.state === 'cleared');
  // beside the push line: an id given to another question under a cleared round would hide here
  if (cleared.length > 0)
    console.error(
      `vellum: ${ cleared.length } ${ cleared.length === 1 ? 'ask reads' : 'asks read' } «cleared», dima does not see them as open: ${ cleared.map((ask) => ask.id).join(', ') }`,
    );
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
  console.error(`vellum: waiting on the next handover for ${ job.name }`);
  const printed = new Set<string>();
  /** printed, and the log does not say so yet */
  const unmarked = new Set<string>();
  let before: ReadonlySet<string> | undefined;
  const check = async () => {
    const log = await readJobLog(jobDir);
    warnBroken(log.broken);
    const next = handoversFor(log, { before, printed }, isRunning);
    const { fresh, shared, taken } = next;
    const blocks = [
      ...blocksOf(log, taken).map(
        (block) => `printed before, by another wait that still runs:\n${ block }`,
      ),
      ...blocksOf(log, [ ...shared, ...fresh ]),
    ];
    before = next.before;
    // one write per wake: Monitor turns lines that land together into one notification
    if (blocks.length > 0) await say(blocks.join('\n'));

    for (const { id } of [ ...taken, ...shared, ...fresh ]) printed.add(id);

    for (const { id } of fresh) unmarked.add(id);

    // a mark that fails is tried again with the next check, and the block is not printed twice
    for (const id of unmarked) {
      await markDelivered(jobDir, id);
      unmarked.delete(id);
    }
  };
  // one check at a time: two fs events close together (a rename, asks.json right after a reply)
  // would both see the new handover before either marks it printed, and print it twice
  const checkOnce = oneAtATime(check);
  const checkSoon = () => {
    checkOnce().catch((error: unknown) => {
      // a half-written file retries; a bug in this script never hides behind the retry
      if (error instanceof ReferenceError || error instanceof TypeError) {
        console.error(`vellum: wait stopped — ${ error.message }`);
        process.exit(1);
      }
      setTimeout(checkSoon, RETRY_MS);
    });
  };
  watch(jobDir, { recursive: true }, (_event, name) => {
    if (name === 'asks.json' || name?.startsWith(repliesDir)) checkSoon();
  });
  checkSoon();
  // a held-open process: Monitor ends it
  await new Promise(() => {
    // never settles
  });
}

function blocksOf(log: Log, parts: Log[ 'handovers' ]) {
  return [ ...Map.groupBy(parts, ({ handover }) => handover).values() ].map(
    (handover) => describeHandover(log, handover),
  );
}

/** resolves once the words are out of this process; a closed pipe fails here, and nothing is marked */
function say(text: string) {
  return new Promise<void>((resolve, reject) => {
    process.stdout.write(`${ text }\n`, (error) =>
      error ? reject(error) : resolve(),
    );
  });
}

/** the system gives a pid out again, so the program there must be older than the line that names it */
function isRunning(delivery: Delivery) {
  if (delivery.pid === 0 || delivery.pid === process.pid) return false;
  const { stdout } = spawnSync(
    'ps',
    [ '-o', 'lstart=', '-p', String(delivery.pid) ],
    { encoding: 'utf8', env: { ...process.env, LC_ALL: 'C' } },
  );
  const started = Date.parse(stdout.trim());

  return started <= Date.parse(delivery.at);
}

function warnBroken(places: readonly string[]) {
  if (places.length > 0)
    console.error(`vellum: ${ places.join(', ') } cannot be read and is skipped`);
}

async function replies() {
  const { values } = parseArgs({
    args:    rest,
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
    fail('--round takes a number');
  const log = await readJobLog(jobDir);
  warnBroken(log.broken);
  const asks = await readAsks(jobDir);
  const hasFilter = Object.keys(values).length > 0;
  const threads = findThreads(log, {
    ask:    values.ask,
    isNew:  values.new === true,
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
}

async function clear() {
  const { cleared, kept } = await clearRounds(jobDir, async (paths) => {
    await promisify(execFile)('trash', paths);
  });
  console.log(
    cleared.length > 0
      ? `vellum: in the Trash now: ${ cleared.map((round) => `round ${ round }`).join(', ') }`
      : 'vellum: nothing to clear',
  );
  if (kept.length > 0)
    throw new InputError(
      kept.map(({ round, why }) => `round ${ round } stays: ${ why }`).join('; '),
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
  console.log(`vellum: ${ id } ${ as }${ version ? ` in ${ version }` : '' }`);
}
