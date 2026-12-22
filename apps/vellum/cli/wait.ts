import { spawnSync } from 'node:child_process';
import { watch } from 'node:fs';

import {
  handoversFor,
  leftOf,
  readAsks,
  readJobLog,
  repliesDir,
  threadsOfAsks,
} from '../server/store/index.ts';
import type { Delivery, Log } from '../server/store/index.ts';
import type { HandedOver, JobView } from '../wire/index.ts';
import { isAnswerToOther } from '../wire/index.ts';
import { followJob, post, readFromServer } from './client.ts';
import { describeHandedOver } from './comment-words.ts';
import { inParts } from './in-parts.ts';
import { oneAtATime } from './one-at-a-time.ts';
import {
  describeHandover,
  describePinless,
  shellWord,
  warnBroken,
} from './words.ts';

/** one block per handover, until stopped */
export const wait = async (jobDir: string) => {
  // a job or a server that is not there is said now, not after his first answer
  const job = await readFromServer(jobDir);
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
    // both parts tell from one list, the newer one first, so a comment that is in both is printed once
    const told = new Set<number>();
    /** a wait that is gone began to print it, and never said that it was out */
    const isCut = ({ id }: { id: string }) =>
      log.printing
        .get(id)
        ?.some((one) => one.pid !== process.pid && !isRunning(one)) === true;
    const news = await blocksOf(
      log,
      [ ...shared, ...fresh ],
      jobDir,
      told,
      new Set(fresh.flatMap((one) => (isCut(one) ? [ one.handover ] : []))),
    );
    const again = await blocksOf(log, taken, jobDir, told);
    const isStart = before === undefined;
    const isTold = again.length + news.length > 0;
    const job: Partial<JobView> =
      isStart || isTold ? await readFromServer(jobDir) : {};
    const items = [
      ...describePinless(job, isTold),
      ...(isStart ? await leftBefore(log, taken, jobDir, job, told) : []),
      ...again.flatMap((block) => [
        'printed before, by another wait that still runs:',
        ...block,
      ]),
      ...news.flat(),
    ];
    before = next.before;

    for (const { id } of fresh)
      // only for the word «repeat», so an older server that has no such call stops nothing
      if (!unmarked.has(id))
        await post(jobDir, 'printing', { pid: process.pid, sent: id }).catch(
          () => {},
        );
    if (items.length > 0)
      await sayInParts(
        items,
        printAgain(jobDir, [ ...taken, ...shared, ...fresh ]),
      );

    for (const { id } of [ ...taken, ...shared, ...fresh ]) printed.add(id);

    for (const { id } of fresh) unmarked.add(id);

    // a mark that fails is tried again with the next check, and the block is not printed twice
    for (const id of unmarked) {
      await post(jobDir, 'delivered', { pid: process.pid, sent: id });
      unmarked.delete(id);
    }
  };
  // one check at a time: two fs events close together (a rename, asks.json right after a reply)
  // would both see the new handover before either marks it printed, and print it twice
  const checkOnce = oneAtATime(check);
  let said = '';
  const checkSoon = () => {
    checkOnce().then(
      () => {
        said = '';
      },
      (error: unknown) => {
        // a half-written file retries; a bug in this script never hides behind the retry
        if (error instanceof ReferenceError || error instanceof TypeError) {
          console.error(`vellum: wait stopped — ${ error.message }`);
          process.exit(1);
        }
        const message = error instanceof Error ? error.message : String(error);
        if (message !== said)
          console.error(`vellum: trying again — ${ message }`);
        said = message;
        setTimeout(checkSoon, RETRY_MS);
      },
    );
  };
  watch(jobDir, { recursive: true }, (_event, name) => {
    if (name === 'asks.json' || name?.startsWith(repliesDir)) checkSoon();
  });
  checkSoon();
  // a held-open process: Monitor ends it
  await holdServer(jobDir);
};

/** a server that went away is started again: his page needs one to send to */
const holdServer = async (jobDir: string) => {
  let said = '';

  for (;;) {
    try {
      await followJob(jobDir);
      said = '';
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (message !== said) console.error(`vellum: ${ message }`);
      said = message;
    }
    await new Promise((resolve) => {
      setTimeout(resolve, HOLD_MS);
    });
  }
};

/** a wait that starts can be a new session's: one line says what an older one was given and never finished */
const leftBefore = async (
  log: Log,
  taken: Log[ 'handovers' ],
  jobDir: string,
  { comments = [] }: Partial<JobView>,
  told: ReadonlySet<number>,
) => {
  // those are printed whole beside this line
  const again = new Set(taken.flatMap(({ replies }) => replies));
  const asks = leftOf(
    log,
    threadsOfAsks(await readAsks(jobDir), log, new Set()),
  ).flatMap(({ name, thread }) =>
    thread.replies.some(({ id }) => again.has(id)) ? [] : [ name ],
  );
  const numbers = comments.flatMap((comment) =>
    comment.turn === 'agent' &&
    !comment.claim &&
    comment.readBy.includes('designer') &&
    !isAnswerToOther(comment, 'designer') &&
    !told.has(comment.number)
      ? [ comment.number ]
      : [],
  );
  if (asks.length + numbers.length === 0) return [];
  const job = shellWord(jobDir);
  const calls = [
    ...(asks.length > 0 ? [ `bun run vellum replies ${ job } --new` ] : []),
    ...(numbers.length > 0
      ? [ `bun run vellum comments ${ job } --as designer ${ numbers.join(' ') }` ]
      : []),
  ];

  return [
    `given before, not applied or answered yet: ${ [ ...asks, ...numbers.map((number) => `#${ number }`) ].join(', ') } — ${ calls.join('; ') }`,
  ];
};

const blocksOf = async (
  log: Log,
  parts: Log[ 'handovers' ],
  jobDir: string,
  told: Set<number>,
  cut: ReadonlySet<string> = new Set(),
) => {
  const blocks: string[][] = [];

  // the newest first: a comment two of them took is printed whole once, where his last word is
  for (const [ handover, own ] of [
    ...Map.groupBy(parts, ({ handover: id }) => id),
  ].toReversed()) {
    const { answered, comments, resolved } = await handedOver(jobDir, handover);
    const taken = {
      answered: answered ?? [],
      comments: comments.filter(({ number }) => !told.has(number)),
      resolved,
    };

    for (const { number } of comments) told.add(number);
    blocks.unshift([
      ...(cut.has(handover)
        ? [ 'this may be a repeat: a wait was stopped while it printed it' ]
        : []),
      ...describeHandover(log, own, jobDir),
      ...describeHandedOver(taken, jobDir),
    ]);
  }

  return blocks;
};

const handedOver = async (
  jobDir: string,
  handover: string,
): Promise<HandedOver> => {
  try {
    return await post<HandedOver>(jobDir, 'comments/handed-over', { handover });
  } catch (error) {
    // a server older than this command has no comments and no such call: his answers go out all the same
    const job: Partial<JobView> = await readFromServer(jobDir);
    if (job.comments) throw error;

    return { comments: [], resolved: [] };
  }
};

const printAgain = (jobDir: string, parts: Log[ 'handovers' ]) => {
  if (parts.length === 0) return undefined;
  const names = new Set(parts.map(({ handover }) => handover.slice(0, 8)));

  return `all of it again, and nothing is marked by it: bun run vellum replies ${ shellWord(jobDir) } ${ [ ...names ].map((name) => `--handover ${ shellWord(name) }`).join(' ') }`;
};

/** Monitor makes one event of what lands within 200 ms, and a whole part is one event */
const sayInParts = async (
  items: readonly string[],
  lastLine: string | undefined,
) => {
  for (const [ index, part ] of inParts(items, lastLine).entries()) {
    if (index > 0)
      await new Promise((resolve) => {
        setTimeout(resolve, PART_MS);
      });
    await say(part);
  }
};

/** resolves once the words are out of this process; a closed pipe fails here, and nothing is marked */
const say = (text: string) => {
  return new Promise<void>((resolve, reject) => {
    process.stdout.write(`${ text }\n`, (error) =>
      error ? reject(error) : resolve(),
    );
  });
};

/** the system gives a pid out again, so the program there must be older than the line that names it */
const isRunning = (delivery: Delivery) => {
  if (delivery.pid === 0 || delivery.pid === process.pid) return false;
  const { stdout } = spawnSync(
    'ps',
    [ '-o', 'lstart=', '-p', String(delivery.pid) ],
    { encoding: 'utf8', env: { ...process.env, LC_ALL: 'C' } },
  );
  const started = Date.parse(stdout.trim());

  return started <= Date.parse(delivery.at);
};

const PART_MS = 400;
/** how soon a failed read is tried again */
const RETRY_MS = 500;
/** how soon a server that went away is looked for again */
const HOLD_MS = 2000;
