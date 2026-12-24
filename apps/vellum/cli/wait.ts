import { watch } from 'node:fs';

import {
  handoversFor,
  leftOf,
  readAsks,
  readJobLog,
  repliesDir,
  threadsOfAsks,
} from '../server/store/index.ts';
import type { Log } from '../server/store/index.ts';
import type { HandedOver, JobView } from '../wire/index.ts';
import { isAnswerToOther } from '../wire/index.ts';
import { follow, jobPath, post, readFromServer } from './client.ts';
import { describeHandedOver, jobCall } from './comment-words.ts';
import { hands, isRunning } from './hands.ts';
import { waitOn } from './wait-core.ts';
import type { Block, WaitSource } from './wait-core.ts';
import {
  describeHandover,
  describePinless,
  shellWord,
  warnBroken,
} from './words.ts';

/** one block per handover, until stopped */
export const wait = async (jobDir: string) => {
  // a job or a server that is not there is said now, not after his first answer
  const { name } = await readFromServer(jobDir);
  console.error(`vellum: waiting on the next handover for ${ name }`);
  await waitOn(sourceOf(jobDir), hands);
};

/** a job tells by its files, so his words are heard while no server runs */
const sourceOf = (jobDir: string): WaitSource => {
  let before: ReadonlySet<string> | undefined;

  return {
    begin:  (sent) => post(jobDir, 'printing', { pid: process.pid, sent }),
    // the lines say nothing new here, the files are watched
    follow: async () => follow(await jobPath(jobDir, 'events?wait'), () => {}),
    mark:   (sent) => post(jobDir, 'delivered', { pid: process.pid, sent }),
    read:   async (printed) => {
      const log = await readJobLog(jobDir);
      warnBroken(log.broken);
      const next = handoversFor(log, { before, printed }, isRunning);
      const { fresh, shared, taken } = next;
      // both parts tell from one list, the newer one first, so a comment that is in both is printed once
      const told = new Set<number>();
      const news = await blocksOf(log, { fresh, shared }, jobDir, told);
      const again = await blocksOf(log, { shared: taken }, jobDir, told);
      const isStart = before === undefined;
      const isTold = again.length + news.length > 0;
      const job: Partial<JobView> =
        isStart || isTold ? await readFromServer(jobDir) : {};
      const head = [
        ...describePinless(job, isTold),
        ...(isStart ? await leftBefore(log, taken, jobDir, job, told) : []),
      ];
      ({ before } = next);

      return {
        again:  printAgain(jobDir, [ ...taken, ...shared, ...fresh ]),
        blocks: [
          ...again.map((block) => ({
            ...block,
            label: 'printed before, by another wait that still runs:',
          })),
          ...news,
        ],
        head,
      };
    },
    watch: (look) => {
      watch(jobDir, { recursive: true }, (_event, name) => {
        if (name === 'asks.json' || name?.startsWith(repliesDir)) look();
      });
    },
  };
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

/** a block a handover, all its parts in it */
const blocksOf = async (
  log: Log,
  {
    fresh = [],
    shared,
  }: { fresh?: Log[ 'handovers' ]; shared: Log[ 'handovers' ] },
  jobDir: string,
  told: Set<number>,
) => {
  const blocks: Block[] = [];

  // the newest first: a comment two of them took is printed whole once, where his last word is
  for (const [ handover, own ] of [
    ...Map.groupBy([ ...shared, ...fresh ], ({ handover: id }) => id),
  ].toReversed()) {
    const { answered, comments, resolved } = await handedOver(jobDir, handover);
    const taken = {
      answered: answered ?? [],
      comments: comments.filter(({ number }) => !told.has(number)),
      resolved,
    };

    for (const { number } of comments) told.add(number);
    const idsOf = (some: Log[ 'handovers' ]) =>
      own.flatMap((one) => (some.includes(one) ? [ one.id ] : []));
    blocks.unshift({
      begun: idsOf(fresh).flatMap((id) => log.printing.get(id) ?? []),
      fresh: idsOf(fresh),
      items: [
        ...describeHandover(log, own, jobDir),
        ...describeHandedOver(taken, jobCall(jobDir)),
      ],
      shared: idsOf(shared),
    });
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
