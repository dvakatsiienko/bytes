import { watch } from 'node:fs';

import {
  handoversFor,
  isDecisionsFile,
  leftOf,
  movedOnDisk,
  readDecisions,
  readDesignLog,
  repliesDir,
  threadsOfDecisions,
  waitingThreads,
} from '../server/store/index.ts';
import type { Log } from '../server/store/index.ts';
import type { DesignView, HandedOver } from '../wire/index.ts';
import {
  decisionNameOf,
  isAnswerToOther,
  waitsForSend,
} from '../wire/index.ts';
import { designPath, follow, post, readFromServer } from './client.ts';
import { describeHandedOver, designCall } from './comment-words.ts';
import { hands, isRunning } from './hands.ts';
import { waitOn } from './wait-core.ts';
import type { Block, WaitSource } from './wait-core.ts';
import {
  describeHandover,
  describeLeftFile,
  describePinless,
  shellWord,
  warnBroken,
} from './words.ts';

/** one block per handover, until stopped */
export const wait = async (designDir: string) => {
  // a design or a server that is not there is said now, not after his first answer
  const { name } = await readFromServer(designDir);
  console.error(`vellum: waiting on the next handover for ${ name }`);
  await waitOn(sourceOf(designDir), hands);
};

/** a design tells by its files, so his words are heard while no server runs */
const sourceOf = (designDir: string): WaitSource => {
  let before: ReadonlySet<string> | undefined;

  return {
    begin:  (sent) => post(designDir, 'printing', { pid: process.pid, sent }),
    // the lines say nothing new here, the files are watched
    follow: async () =>
      follow(await designPath(designDir, 'events?wait'), () => {}),
    mark: (sent) => post(designDir, 'delivered', { pid: process.pid, sent }),
    read: async (printed) => {
      const log = await readDesignLog(designDir);
      warnBroken(log.broken);
      const next = handoversFor(log, { before, printed }, isRunning);
      const { fresh, shared, taken } = next;
      // both parts tell from one list, the newer one first, so a comment that is in both is printed once
      const told = new Set<number>();
      const news = await blocksOf(log, { fresh, shared }, designDir, told);
      const again = await blocksOf(log, { shared: taken }, designDir, told);
      const isStart = before === undefined;
      const isTold = again.length + news.length > 0;
      const design: Partial<DesignView> =
        isStart || isTold ? await readFromServer(designDir) : {};
      const head = [
        ...describeLeftFile(design),
        ...describePinless(design, isTold),
        ...(isStart
          ? [
              ...(await leftBefore(log, taken, designDir, design, told)),
              ...(await unreadBefore(log, designDir, design)),
            ]
          : []),
      ];
      ({ before } = next);

      return {
        again:  printAgain(designDir, [ ...taken, ...shared, ...fresh ]),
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
      watch(designDir, { recursive: true }, (_event, name) => {
        if (isDecisionsFile(name) || name?.startsWith(repliesDir)) look();
      });
    },
  };
};

/** a wait that starts can be a new session's: one line says what an older one was given and never finished */
const leftBefore = async (
  log: Log,
  taken: Log[ 'handovers' ],
  designDir: string,
  { comments = [] }: Partial<DesignView>,
  told: ReadonlySet<number>,
) => {
  // those are printed whole beside this line
  const again = new Set(taken.flatMap(({ replies }) => replies));
  const decisions = leftOf(
    log,
    threadsOfDecisions(await readDecisions(designDir), log, new Set()),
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
  if (decisions.length + numbers.length === 0) return [];
  const design = shellWord(designDir);
  const calls = [
    ...(decisions.length > 0
      ? [
          `bun run vellum replies ${ design } ${ decisions.map((name) => `--decision ${ name.split('@')[ 0 ] }`).join(' ') }`,
        ]
      : []),
    ...(numbers.length > 0
      ? [ `bun run vellum comments ${ design } --as designer ${ numbers.join(' ') }` ]
      : []),
  ];

  return [
    `given before, not applied or answered yet: ${ [ ...decisions, ...numbers.map((number) => `#${ number }`) ].join(', ') } — ${ calls.join('; ') }`,
  ];
};

/**
 * He ticks and comments with no call, so a wait that starts names what nobody read yet, and how to read it: also what he said more
 * to a comment that is printed beside this line, for a call prints it as it stood then.
 */
const unreadBefore = async (
  log: Awaited<ReturnType<typeof readDesignLog>>,
  designDir: string,
  { comments = [] }: Partial<DesignView>,
) => {
  const decisions = await readDecisions(designDir);
  const ticked = waitingThreads(
    log,
    threadsOfDecisions(
      decisions,
      log,
      await movedOnDisk(designDir, decisions, log),
    ),
  ).map(({ decision }) => decisionNameOf(decision));
  // by number, for the list alone leaves out one he settled
  const said = comments.flatMap((comment) =>
    waitsForSend(comment) ? [ comment.number ] : [],
  );
  if (ticked.length + said.length === 0) return [];
  const design = shellWord(designDir);

  return [
    `he ticked or said this with no call, and nobody read it: ${ [ ...ticked, ...said.map((number) => `#${ number }`) ].join(', ') } — ${ [
      ...(ticked.length > 0 ? [ `bun run vellum replies ${ design } --new` ] : []),
      ...(said.length > 0
        ? [ `bun run vellum comments ${ design } --as designer ${ said.join(' ') }` ]
        : []),
    ].join('; ') }`,
  ];
};

/** a block a handover, all its parts in it */
const blocksOf = async (
  log: Log,
  {
    fresh = [],
    shared,
  }: { fresh?: Log[ 'handovers' ]; shared: Log[ 'handovers' ] },
  designDir: string,
  told: Set<number>,
) => {
  const blocks: Block[] = [];

  // the newest first: a comment two of them took is printed whole once, where his last word is
  for (const [ handover, own ] of [
    ...Map.groupBy([ ...shared, ...fresh ], ({ handover: id }) => id),
  ].toReversed()) {
    const { answered, comments, resolved } = await handedOver(
      designDir,
      handover,
    );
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
        ...describeHandover(log, own, designDir),
        ...describeHandedOver(taken, designCall(designDir)),
      ],
      shared: idsOf(shared),
    });
  }

  return blocks;
};

const handedOver = async (
  designDir: string,
  handover: string,
): Promise<HandedOver> => {
  try {
    return await post<HandedOver>(designDir, 'comments/handed-over', {
      handover,
    });
  } catch (error) {
    // a server older than this command has no comments and no such call: his answers go out all the same
    const design: Partial<DesignView> = await readFromServer(designDir);
    if (design.comments) throw error;

    return { comments: [], resolved: [] };
  }
};

const printAgain = (designDir: string, parts: Log[ 'handovers' ]) => {
  if (parts.length === 0) return undefined;
  const names = new Set(parts.map(({ handover }) => handover.slice(0, 8)));

  return `all of it again, and nothing is marked by it: bun run vellum replies ${ shellWord(designDir) } ${ [ ...names ].map((name) => `--handover ${ shellWord(name) }`).join(' ') }`;
};
