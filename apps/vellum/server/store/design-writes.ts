import { randomUUID } from 'node:crypto';
import { basename, join } from 'node:path';

import type {
  Announced,
  AnswerInput,
  Cleared,
  Mark,
  Marked,
  NumberedScreens,
  ReopenInput,
} from '../../wire/index.ts';
import {
  afterPress,
  backTo,
  decisionKeyOf,
  decisionNameOf,
  isDecisionSaid,
  isSameDecision,
} from '../../wire/index.ts';
import { InputError } from '../errors.ts';
import { noteLastRound, numberDesign } from '../numbers/index.ts';
import {
  decisionStateOf,
  isRoundGone,
  movedOnDisk,
  pinsOnDisk,
  threadsOfDecisions,
} from './decision-state.ts';
import {
  leftFileOf,
  readDecisions,
  stampDecisions,
  stampRounds,
} from './decisions-file.ts';
import type { Decision, Decisions } from './decisions-file.ts';
import {
  countUnsentComments,
  hasUnreadComments,
  linkDesignComments,
  sendDesignComments,
} from './design-comments.ts';
import { readDesignLog } from './design-log.ts';
import type { DesignLog } from './design-log.ts';
import { inTurn } from './in-turn.ts';
import { appendLog, roundPath } from './log-file.ts';
import {
  foldThread,
  goingOf,
  isLatest,
  notesIn,
  readReplyOf,
  stagedOf,
  standingOf,
  stateOf,
  threadOf,
  versionsOf,
  waitingThreads,
  wordsIn,
} from './log.ts';
import type { Thread } from './log.ts';
import { readScreen, revisionOf, screensDirOf } from './screens.ts';

/** every change dima or the designer makes to a design; each is lines added to the log */

/** what dima says about one decision: a choice, a note, a tick; a pick must name an option, a tick needs something to tick */
export const writeAnswer = (designDir: string, input: AnswerInput) =>
  inTurn(() => writeAnswerNow(designDir, input));

const writeAnswerNow = async (designDir: string, input: AnswerInput) => {
  const decisions = await readDecisions(designDir);
  const decision = decisions.decisions.find(({ id }) =>
    isSameDecision(id, input.id),
  );
  const before = await readDesignLog(designDir);
  const heard = heardIn(before, input.key);
  const isReworded =
    input.question !== undefined && input.question !== decision?.question;
  const madeWith =
    heard &&
    before.handovers.find(({ replies }) => replies.includes(heard.reply.id));
  if (madeWith && !input.sendNow) return;
  // read before its own wake went out, that wake is still to come
  if (madeWith && !madeWith.isRead)
    return finishHandOver(designDir, decisions, before, madeWith);
  // a press sent again after a lost reply must not undo a newer one; cut short before its handover, it goes on from there
  if (heard && (isReworded || heard.thread.replies.at(-1) !== heard.reply))
    return;
  // it landed: whatever changed in the design since refuses nothing
  if (heard) {
    if (input.sendNow && standingOf(heard.thread.replies).ready)
      await handOver(
        designDir,
        decisions,
        before,
        await movedOnDisk(designDir, decisions, before),
      );

    return;
  }
  if (!decision)
    throw new InputError(
      `${ decisionNameOf(input.id) } is not in the design's decisions`,
    );
  if (isReworded)
    throw new InputError(
      `${ decisionNameOf(input.id) } asks something else now: read it again, your words are still here`,
    );
  const option = optionOf(decision, input);
  const thread = threadOf(before, decision, decisions.round);
  const note = input.note.trim();
  if (input.pick === null && input.isReady === undefined && note === '')
    throw new InputError(
      'nothing in this answer: no option, no note and no tick; a page opened before the last update sends this, so reload it',
    );
  if (decisionStateOf(decision, decisions, before) === 'cleared')
    throw new InputError(
      `${ decisionNameOf(input.id) } belongs to a round that was cleared`,
    );
  const moved = await movedOnDisk(designDir, decisions, before);
  if (moved.has(decision.id))
    throw new InputError(
      `${ decisionNameOf(input.id) }'s spot is gone: it is locked until the designer marks it anew`,
    );

  if (input.pick !== null || input.isReady !== undefined)
    checkApplied(thread, input);

  const standing = standingOf(thread?.replies ?? []);
  const notes = notesIn(thread?.replies ?? []).map(({ id }) => id);
  // he may change one that said again what the note before it said, and only that one stands
  const changes = new Set(
    input.over?.map((id) => {
      const reply = thread?.replies.find((one) => one.id === id);

      return (reply?.kind === 'answer' && reply.sameAs) || id;
    }),
  );
  // an undo names the deletion it takes back
  const undone = (thread?.replies ?? []).flatMap((reply) =>
    reply.kind === 'answer' &&
    changes.has(reply.id) &&
    note !== '' &&
    reply.note === '' &&
    reply.sameAs === undefined &&
    // read, it is a deletion the designer knows of: these words are new to it
    !before.sentReplies.has(reply.id)
      ? [ reply.id ]
      : [],
  );
  const over = [ ...notes.filter((id) => changes.has(id)), ...undone ];
  // taken away, only one it has read is news to the designer
  const isTold = (reply: string) =>
    (note === '' ? before.readReplies : before.sentReplies).has(reply);
  // one nobody was told of may have changed one the designer has: this line names that too, for the file between can go
  const told = [
    ...new Set(
      over.flatMap((id) => {
        if (isTold(id)) return [ id ];
        const reply = thread?.replies.find((one) => one.id === id);

        return reply?.kind === 'answer'
          ? (reply.over ?? []).filter(isTold)
          : [];
      }),
    ),
  ];
  const id = input.key ?? randomUUID();
  const { isChanged, ready, ...choice } = afterPress(
    standing,
    {
      choice:
        input.pick === null
          ? undefined
          : { pick: option, youDecide: input.pick === 'you decide' },
      hasWords: note !== '' || over.length > 0,
      isReady:  input.isReady,
      notes:    [
        ...wordsIn(thread?.replies ?? []).filter(
          (one) => !over.includes(one.id),
        ),
        ...(note === '' ? [] : [{ id, text: note }]),
      ],
    },
    thread && backTo(foldThread(before, thread)),
  );
  const hasNotes = note !== '' || notes.some((one) => !over.includes(one));
  if (ready && choice.pick === null && !choice.youDecide && !hasNotes)
    throw new InputError(
      `${ decisionNameOf(input.id) } has nothing to tick: no pick and no note`,
    );

  if (isChanged || ready !== standing.ready) {
    const html = await readScreen(
      designDir,
      join(screensDirOf(designDir, decisions), decision.screen),
    ).catch((error: NodeJS.ErrnoException) => {
      if (error.code !== 'ENOENT') throw error;
      throw new InputError(
        `${ decisionNameOf(input.id) }'s screen has no file right now`,
      );
    });
    await appendLog(designDir, decisions.round, [
      {
        ...lineOf('dima', decisions.round),
        decision: decision.id,
        id,
        kind:     'answer',
        note,
        ...(over.length > 0 ? { over: [ ...new Set([ ...told, ...over ]) ] } : {}),
        pick:     choice.pick,
        question: decision.question,
        ready,
        rev:      revisionOf(html),
        ...(told.length > 0 ? { told } : {}),
        ...(choice.youDecide ? { youDecide: true } : {}),
      },
    ]);
  }
  // the tick alone wakes nobody: it lies there for whoever reads. `moved` is from before it was written:
  // a `canvas.json` half saved in between must not cost the handover
  if (ready && input.isReady && input.sendNow)
    await handOver(designDir, decisions, await readDesignLog(designDir), moved);
};

/** the line a press left when it was heard before */
const heardIn = (log: DesignLog, key: string | undefined) => {
  if (key === undefined) return undefined;

  for (const thread of log.threads) {
    const reply = thread.replies.find(({ id }) => id === key);
    if (reply) return { reply, thread };
  }

  return undefined;
};

/** he changes an answer that was built since he looked: he should know that first */
const checkApplied = (
  thread: Thread | undefined,
  { id, sawApplied }: Pick<AnswerInput, 'id' | 'sawApplied'>,
) => {
  const version = thread?.applied?.in ?? '';
  if (sawApplied !== undefined && version !== sawApplied)
    throw new InputError(
      `${ decisionNameOf(id) } was applied in ${ version } since`,
    );
};

/** the words of the option the page names; null for none of them */
const optionOf = (decision: Decision, input: AnswerInput) => {
  if (typeof input.pick !== 'number') return null;
  const option = decision.options[ input.pick ];
  if (option === undefined)
    throw new InputError(
      `${ decisionNameOf(input.id) } has no option ${ input.pick + 1 }`,
    );
  if (input.option !== undefined && input.option !== option)
    throw new InputError(
      `${ decisionNameOf(input.id) }'s options changed: pick again`,
    );

  return option;
};

/** a wake: all the designer has not been given yet goes in one handover, which `wait` prints */
const handOver = async (
  designDir: string,
  decisions: Decisions,
  log: DesignLog,
  moved: ReadonlySet<string>,
  /** the press's own id, or that of a handover that was cut short */
  handover?: string,
) => {
  const of = threadsOfDecisions(decisions, log, moved);
  const threads = waitingThreads(log, of).map((thread) =>
    goingOf(log, of, thread),
  );
  const replies = threads.flatMap((thread) => stagedOf(log, thread));
  if (replies.length === 0 && (await countUnsentComments(designDir)) === 0)
    return;
  const name = handover ?? randomUUID();
  await appendSent(designDir, decisions, log, threads, { handover: name });

  // after the round's line: cut short between the two, the comments stay unsent and can go again
  await sendDesignComments(designDir, name);
};

/** the `sent` line of these answers, and a `delivered` one right behind it when they are read already */
const appendSent = async (
  designDir: string,
  decisions: Decisions,
  log: DesignLog,
  threads: readonly Thread[],
  { handover, readBy }: { handover: string; readBy?: number },
) => {
  const replies = threads.flatMap((thread) => stagedOf(log, thread));
  const versions = numbersOf(log, threads);
  // a file holds what became of its own replies, so an older round can be cleared alone
  // with comments alone it is a line of this round, so a `wait` hears of it all the same
  const parts =
    replies.length > 0
      ? Map.groupBy(replies, (reply) => reply.round)
      : new Map([[ decisions.round, [] as typeof replies ]]);

  for (const [ round, own ] of parts) {
    const sent = {
      ...lineOf('dima', decisions.round),
      by:       'send to designer' as const,
      handover,
      ...(readBy !== undefined && { isRead: true }),
      kind:     'sent' as const,
      replies:  own.map((reply) => reply.id),
      versions: Object.fromEntries(
        own.flatMap(({ id }) => {
          const version = versions.get(id);

          return version === undefined ? [] : [[ id, version ]];
        }),
      ),
    };
    await appendLog(designDir, round, [
      sent,
      ...(readBy === undefined
        ? []
        : [ deliveredLine(sent.id, readBy, decisions.round) ]),
    ]);
  }
};

const deliveredLine = (sent: string, pid: number, round: number) => ({
  ...lineOf('designer', round),
  kind: 'delivered' as const,
  pid,
  sent,
});

/**
 * `replies --new` printed these decisions, each by its last reply; one he touched meanwhile is new again. What no wake took is
 * handed over and read in one step, and a wake with nothing left to say is spent.
 */
export const markRepliesRead = (
  designDir: string,
  { pid, replies }: { pid: number; replies: readonly string[] },
) =>
  inTurn(async () => {
    const decisions = await readDecisions(designDir);
    const log = await readDesignLog(designDir);
    const moved = await movedOnDisk(designDir, decisions, log);
    const of = threadsOfDecisions(decisions, log, moved);
    const read = new Set(
      log.threads.filter((thread) =>
        replies.includes(goingOf(log, of, thread).replies.at(-1)?.id ?? ''),
      ),
    );
    const news = waitingThreads(log, of)
      .filter((thread) => read.has(thread))
      .map((thread) => goingOf(log, of, thread));

    // before the ticks: the marks of a thread only ever go on
    for (const handover of log.handovers) {
      if (log.delivered.has(handover.id) || handover.replies.length === 0)
        continue;
      const taken = log.threads.flatMap((thread) => {
        const reply = thread.replies.findLast(({ id }) =>
          handover.replies.includes(id),
        );

        return reply && !log.readReplies.has(reply.id)
          ? [{ reply, thread }]
          : [];
      });
      const now = taken.filter(({ thread }) => read.has(thread));
      if (now.length === 0) continue;
      const round = roundOf(log, handover);
      // it brings an answer or a comment that is not read: the next `wait` still prints it
      const lines =
        now.length < taken.length ||
        (await hasUnreadComments(designDir, handover.handover))
          ? now.map(({ reply, thread: { decision, question } }) => ({
              ...lineOf('designer', decisions.round),
              decision,
              kind:  'seen' as const,
              question,
              reply: reply.id,
            }))
          : [ deliveredLine(handover.id, pid, decisions.round) ];
      await appendLog(designDir, round, lines);
    }

    if (news.length > 0)
      await appendSent(designDir, decisions, log, news, {
        handover: randomUUID(),
        readBy:   pid,
      });
  });

/** the designer listed the comments by itself: a call that has nothing else unread is spent, as by `markRepliesRead` */
export const spendCalls = (designDir: string) =>
  inTurn(async () => {
    const { round } = await readDecisions(designDir);
    const log = await readDesignLog(designDir);

    for (const handover of log.handovers) {
      if (
        log.delivered.has(handover.id) ||
        handover.isRead ||
        !handover.replies.every((id) => log.readReplies.has(id)) ||
        (await hasUnreadComments(designDir, handover.handover))
      )
        continue;
      await appendLog(designDir, roundOf(log, handover), [
        deliveredLine(handover.id, NO_WAIT, round),
      ]);
    }
  });
/** no `wait` printed it, so none can be running still */
const NO_WAIT = 0;

/** the file its line stands in: that of its replies, or, with comments alone, of the round it was made in */
const roundOf = (log: DesignLog, handover: DesignLog[ 'handovers' ][ number ]) =>
  log.threads
    .flatMap((thread) => thread.replies)
    .find(({ id }) => id === handover.replies[ 0 ])?.round ?? handover.round;

/** its press came again: whatever a server that died in the middle left behind goes now, under the same name */
const finishHandOver = async (
  designDir: string,
  decisions: Decisions,
  log: DesignLog,
  { handover }: DesignLog[ 'handovers' ][ number ],
) => {
  const moved = await movedOnDisk(designDir, decisions, log);
  await handOver(designDir, decisions, log, moved, handover);
};

/** the next version of each decision in a handover, by its last reply; an id used again has two threads, so two numbers */
const numbersOf = (log: DesignLog, threads: readonly Thread[]) => {
  const numbers = new Map<string, number>();
  const last = new Map<string, number>();

  for (const { decision, replies } of threads) {
    const version =
      (last.get(decisionKeyOf(decision)) ??
        Math.max(0, ...versionsOf(log, decision).map((one) => one.version))) +
      1;
    last.set(decisionKeyOf(decision), version);
    const reply = replies.at(-1);
    if (reply) numbers.set(reply.id, version);
  }

  return numbers;
};

/** dima wakes the designer; with nothing new there is nothing to wake it for */
export const sendToDesigner = (designDir: string, key?: string) =>
  inTurn(async () => {
    const decisions = await readDecisions(designDir);
    const log = await readDesignLog(designDir);
    const heard = log.handovers.find(({ handover }) => handover === key);
    if (heard) return finishHandOver(designDir, decisions, log, heard);
    const moved = await movedOnDisk(designDir, decisions, log);
    await handOver(designDir, decisions, log, moved, key);
  });

/** reopening takes the tick off, as `standingOf` reads it: the pick and the notes stay, and ticked again unchanged it stands as before */
export const reopenDecision = (designDir: string, input: ReopenInput) =>
  inTurn(async () => {
    const { id, key } = input;
    const decisions = await readDecisions(designDir);
    const log = await readDesignLog(designDir);
    if (heardIn(log, key)) return;
    const decision = decisions.decisions.find((candidate) =>
      isSameDecision(candidate.id, id),
    );
    if (
      decision &&
      (await movedOnDisk(designDir, decisions, log)).has(decision.id)
    )
      throw new InputError(
        `${ decisionNameOf(id) }'s spot is gone: it is locked until the designer marks it anew`,
      );
    if (
      !decision ||
      [ 'cleared', 'open' ].includes(decisionStateOf(decision, decisions, log))
    )
      throw new InputError(`${ decisionNameOf(id) } has no answer to reopen`);
    checkApplied(threadOf(log, decision, decisions.round), input);
    await appendLog(designDir, decisions.round, [
      {
        ...lineOf('dima', decisions.round),
        decision: id,
        id:       key ?? randomUUID(),
        kind:     'reopen',
        question: decision.question,
      },
    ]);
  });

/** the designer's side: mark answers it was given seen, or applied in a screen version; one it can't mark stops no other */
export const markDecisions = (designDir: string, mark: Mark) =>
  inTurn(() => markNow(designDir, mark));

const markNow = async (designDir: string, mark: Mark): Promise<Marked> => {
  const decisions = await readDecisions(designDir);
  const log = await readDesignLog(designDir);
  const wasCleared = decisions.decisions.some((decision) =>
    isRoundGone(decision, decisions, log),
  );
  const marked: string[] = [];
  const refused: Marked[ 'refused' ] = [];

  for (const name of new Set(mark.decisions)) {
    const [ said = '', version ] = name.split('@');
    // it may type the number alone, or the other form
    const decision =
      [
        ...decisions.decisions.map(({ id }) => id),
        ...log.threads.map((one) => one.decision),
      ].find((id) => isDecisionSaid(id, said)) ?? said;
    const reply =
      version === undefined
        ? readReplyOf(log, decision, wasCleared)
        : versionsOf(log, decision).find(
            (one) => one.version === Number(version),
          )?.reply;
    const thread = log.threads.find(({ replies }) =>
      replies.some(({ id }) => id === reply?.id),
    );
    if (!(reply && thread)) {
      const isKnown =
        decisions.decisions.some(({ id }) => id === decision) ||
        log.threads.some((one) => isSameDecision(one.decision, decision));
      const nothing =
        version === undefined
          ? 'no answer of it was handed over to you yet'
          : `you were given no version ${ version } of it`;
      refused.push({
        decision: name,
        why:      isKnown ? nothing : 'there is no such decision',
      });
      continue;
    }
    if (!isLatest(log, thread, reply.id)) {
      refused.push({
        decision: name,
        why:      'dima changed it since: read it by `replies --new`',
      });
      continue;
    }
    const line = {
      ...lineOf('designer', decisions.round),
      decision,
      question: reply.question,
      reply:    reply.id,
    };
    await appendLog(designDir, reply.round, [
      mark.as === 'seen'
        ? { ...line, kind: 'seen' }
        : { ...line, kind: 'applied', version: mark.version },
    ]);
    marked.push(name);
  }

  return { marked, refused };
};

/** `wait` printed this `sent` line; said beside it, and only once the words are out */
export const markDelivered = (
  designDir: string,
  sent: string,
  pid: number,
  kind: 'delivered' | 'printing' = 'delivered',
) => inTurn(() => deliveredNow(designDir, sent, pid, kind));

const deliveredNow = async (
  designDir: string,
  sent: string,
  pid: number,
  kind: 'delivered' | 'printing',
) => {
  const { round } = await readDecisions(designDir);
  const log = await readDesignLog(designDir);
  const handover = log.handovers.find(({ id }) => id === sent);
  // its round was cleared by hand meanwhile
  if (!handover) return;
  await appendLog(designDir, roundOf(log, handover), [
    kind === 'delivered'
      ? deliveredLine(sent, pid, round)
      : { ...lineOf('designer', round), kind, pid, sent },
  ]);
};

/**
 * The designer is done with the finished rounds: their files go to the bin. A
 * round stays while a line in it cannot be read, a reply in it is not sent, no
 * `wait` printed it, or its decision is still open. An open decision nobody answered moves on into this round.
 */
export const clearRounds = (designDir: string, toBin: ToBin) =>
  inTurn(() => clearNow(designDir, toBin));

const clearNow = async (designDir: string, toBin: ToBin): Promise<Cleared> => {
  const log = await readDesignLog(designDir);
  let finished: ReturnType<typeof finishedIn> = [];
  // every decision knows its round before that round's file goes
  await stampDecisions(designDir, (decisions) => {
    finished = finishedIn(designDir, decisions, log);
    const stamped = stampRounds(decisions, log);

    return {
      ...stamped,
      decisions: stamped.decisions.map((decision) =>
        decisionStateOf(decision, decisions, log) === 'open'
          ? { ...decision, round: decisions.round }
          : decision,
      ),
    };
  });
  const cleared = finished.filter(({ why }) => why === undefined);
  if (cleared.length > 0)
    await toBin(cleared.map(({ round }) => roundPath(designDir, round)));

  return {
    cleared: cleared.map(({ round }) => round),
    kept:    finished.flatMap(({ round, why }) => (why ? [{ round, why }] : [])),
  };
};

/** the rounds before this one, and why one has to stay */
const finishedIn = (designDir: string, decisions: Decisions, log: DesignLog) =>
  [ ...log.rounds ]
    .filter((round) => round < decisions.round)
    .map((round) => {
      const isHere = (reply: { round: number }) => reply.round === round;
      const threads = log.threads.filter((thread) =>
        thread.replies.some(isHere),
      );
      const staged = threads.find((thread) => stagedOf(log, thread).length > 0);
      // unticked and ticked again later is nothing to tell, and only this file says what was told
      const leaned = threads.find((thread) =>
        thread.replies.some(
          (reply) => reply.round > round && !log.sentReplies.has(reply.id),
        ),
      );
      const undelivered = log.handovers.some(
        ({ id, replies, round: madeIn }) =>
          !log.delivered.has(id) &&
          (replies.length === 0
            ? madeIn === round
            : threads.some((thread) =>
                thread.replies.some((reply) => replies.includes(reply.id)),
              )),
      );
      const open = decisions.decisions.find((decision) => {
        const thread = threadOf(log, decision, decisions.round);

        return (
          stateOf(log, thread) === 'open' &&
          thread?.replies.some(isHere) === true
        );
      });
      const name = basename(roundPath(designDir, round));
      const unread = log.broken.find((place) => place.startsWith(`${ name } `));
      const why =
        (unread && `${ unread } cannot be read, so a reply may be in it`) ??
        (staged &&
          `${ decisionNameOf(staged.decision) } has a reply that is not sent yet`) ??
        (undelivered ? 'it holds a handover no wait has printed' : undefined) ??
        (leaned &&
          `${ decisionNameOf(leaned.decision) } was touched again in a later round, and its answer is in here`) ??
        (open &&
          `${ decisionNameOf(open.id) } is still open and holds dima's replies`);

      return { round, why };
    });

const lineOf = (author: 'designer' | 'dima', round: number) => ({
  at: new Date().toISOString(),
  author,
  id: randomUUID(),
  round,
});

/**
 * Announces the round: its new decisions are stamped with it, and its screens get their
 * hidden numbers. A second call is refused, unless the designer has said something
 * in a comment since: then the link goes out for that alone.
 */
export const claimPush = (designDir: string) =>
  inTurn(() => claimNow(designDir));

const checkOneList = (designDir: string) => {
  const left = leftFileOf(designDir);
  if (left)
    throw new InputError(
      `there are two lists in the design, and ${ left } is not read: move what is only in it over, then move it away`,
    );
};

const claimNow = async (designDir: string): Promise<Announced> => {
  checkOneList(designDir);
  const { pushed, round } = await readDecisions(designDir);
  if (pushed === round) {
    const comments = await linkDesignComments(designDir);
    if (comments.length > 0)
      return { comments, failed: [], isAgain: true, written: [] };
  }
  const before = await readDecisions(designDir);
  await checkClaim(designDir, before);
  // before the copies become this round's
  await noteLastRound(designDir, round).catch(() => undefined);
  // the decisions matter more: whatever happens to the numbers, the round goes out
  const numbered = await numberDesign(
    designDir,
    screensDirOf(designDir, before),
  ).catch((error: unknown): NumberedScreens => ({
    failed:  [{ screen: 'every screen', why: String(error) }],
    written: [],
  }));
  // read anew: the screens took a moment, and the designer may have saved the decisions in it
  await stampDecisions(designDir, async (decisions) => {
    const log = await checkClaim(designDir, decisions);
    // the file says «this round was here», also before anything is said in it
    await appendLog(designDir, decisions.round, []);

    return { ...stampRounds(decisions, log), pushed: decisions.round };
  });

  return {
    ...numbered,
    comments: await linkDesignComments(designDir),
    isAgain:  false,
  };
};

/** one number in both forms */
const twinIn = (ids: readonly string[]) => {
  for (const [ at, id ] of ids.entries()) {
    const other = ids
      .slice(at + 1)
      .find((one) => one !== id && isSameDecision(one, id));
    if (other) return [ id, other ];
  }

  return undefined;
};

/** throws why the round of these decisions can't be announced */
const checkClaim = async (designDir: string, decisions: Decisions) => {
  checkOneList(designDir);
  if (decisions.pushed === decisions.round)
    throw new InputError(
      `round ${ decisions.round } was pushed already, and no comment of yours waits for dima since`,
    );
  const log = await readDesignLog(designDir);
  const reused = decisions.decisions.find((decision) => {
    const last = log.threads.findLast((thread) =>
      isSameDecision(thread.decision, decision.id),
    );

    return (
      decision.round !== undefined &&
      decision.round < decisions.round &&
      last !== undefined &&
      // an older thread belongs to a decision that had this id before
      last.round >= decision.round &&
      !threadOf(log, decision, decisions.round)
    );
  });
  if (reused)
    throw new InputError(
      `${ decisionNameOf(reused.id) } asks something new under an old round: give it a new id or drop its \`round\``,
    );
  const twins = twinIn(decisions.decisions.map(({ id }) => id));
  if (twins)
    throw new InputError(
      `${ twins.join(' and ') } are one number: give one of them another`,
    );

  for (const [ screen, pins ] of await pinsOnDisk(designDir, decisions)) {
    const two = twinIn(pins);
    if (two)
      throw new InputError(
        `${ screen } has a pin ${ two.join(' and a pin ') }, one number: take one of them off`,
      );
  }

  return log;
};

/** moves files to the Trash */
type ToBin = (paths: string[]) => Promise<void>;
