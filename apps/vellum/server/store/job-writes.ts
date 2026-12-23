import { randomUUID } from 'node:crypto';
import { basename, join } from 'node:path';

import type {
  Announced,
  AnswerInput,
  Cleared,
  Mark,
  Marked,
  NumberedBoards,
  ReopenInput,
} from '../../wire/index.ts';
import { InputError } from '../errors.ts';
import { noteLastRound, numberJob } from '../numbers/index.ts';
import {
  askStateOf,
  isRoundAnswered,
  isRoundGone,
  movedOnDisk,
  threadsOfAsks,
} from './ask-state.ts';
import { readAsks, stampRounds, writeAsks } from './asks-file.ts';
import type { Ask, Asks } from './asks-file.ts';
import { boardsDirOf, readBoard, revisionOf } from './boards.ts';
import { inTurn } from './in-turn.ts';
import {
  countUnsentComments,
  linkJobComments,
  sendJobComments,
} from './job-comments.ts';
import { readJobLog } from './job-log.ts';
import type { JobLog } from './job-log.ts';
import { appendLog, roundPath } from './log-file.ts';
import {
  isLatest,
  isTakenBackByNote,
  notesIn,
  readReplyOf,
  stagedOf,
  standingOf,
  stateOf,
  takenFrom,
  threadOf,
  versionsOf,
  waitingThreads,
} from './log.ts';
import type { Thread } from './log.ts';

/** every change dima or the designer makes to a job; each is lines added to the log */

/** a job from before the log gets one; every other write does this first by itself */
export const takeInOld = (jobDir: string) => inTurn(jobDir, async () => {});

/** what dima says about one ask: a choice, a note, a tick; a pick must name an option, a tick needs something to tick */
export const writeAnswer = (jobDir: string, input: AnswerInput) =>
  inTurn(jobDir, () => writeAnswerNow(jobDir, input));

const writeAnswerNow = async (jobDir: string, input: AnswerInput) => {
  const asks = await readAsks(jobDir);
  const ask = asks.asks.find((candidate) => candidate.id === input.id);
  const before = await readJobLog(jobDir);
  const heard = heardIn(before, input.key);
  const isReworded =
    input.question !== undefined && input.question !== ask?.question;
  const madeWith =
    heard &&
    before.handovers.find(({ replies }) => replies.includes(heard.reply.id));
  if (madeWith) return finishHandOver(jobDir, asks, before, madeWith);
  // a press sent again after a lost reply must not undo a newer one; cut short before its handover, it goes on from there
  if (heard && (isReworded || heard.thread.replies.at(-1) !== heard.reply))
    return;
  // it landed: whatever changed in the job since refuses nothing
  if (heard && saysNoMore(input, standingOf(heard.thread.replies))) {
    if (standingOf(heard.thread.replies).ready)
      await handOverIfLast(
        jobDir,
        asks,
        input,
        await movedOnDisk(jobDir, asks, before),
      );

    return;
  }
  if (!ask) throw new InputError(`no ask ${ input.id } in asks.json`);
  if (isReworded)
    throw new InputError(
      `${ input.id } asks something else now: read it again, your words are still here`,
    );
  const option = optionOf(ask, input);
  const thread = threadOf(before, ask, asks.round);
  const isKnown = heard !== undefined;
  // its note landed the first time
  const note = isKnown ? '' : input.note.trim();
  if (
    input.pick === null &&
    input.isReady === undefined &&
    note === '' &&
    !isKnown
  )
    throw new InputError(
      'nothing in this answer: no option, no note and no tick; a page opened before the last update sends this, so reload it',
    );
  if (askStateOf(ask, asks, before) === 'cleared')
    throw new InputError(`${ input.id } belongs to a round that was cleared`);
  const moved = await movedOnDisk(jobDir, asks, before);
  if (moved.has(input.id))
    throw new InputError(
      `${ input.id }'s target moved: it is locked until the designer re-pins it`,
    );

  if (!isKnown && (input.pick !== null || input.isReady !== undefined))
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
  const over = notes.filter((id) => changes.has(id));
  // one nobody was told of may have changed one the designer has: this line names that too, for the file between can go
  const told = [
    ...new Set(
      over.flatMap((id) => {
        if (before.sentReplies.has(id)) return [ id ];
        const reply = thread?.replies.find((one) => one.id === id);

        return (reply?.kind === 'answer' && reply.over) || [];
      }),
    ),
  ];
  const choice =
    input.pick === null
      ? standing
      : { pick: option, youDecide: input.pick === 'you decide' };
  const isChanged =
    note !== '' ||
    over.length > 0 ||
    choice.pick !== standing.pick ||
    choice.youDecide !== standing.youDecide;
  const ready = input.isReady ?? (standing.ready && !isChanged);
  const hasNotes = note !== '' || notes.length > over.length;
  if (ready && choice.pick === null && !choice.youDecide && !hasNotes)
    throw new InputError(
      `${ input.id } has nothing to tick: no pick and no note`,
    );

  if (isChanged || ready !== standing.ready) {
    const html = await readBoard(
      jobDir,
      join(boardsDirOf(jobDir, asks), ask.board),
    ).catch((error: NodeJS.ErrnoException) => {
      if (error.code !== 'ENOENT') throw error;
      throw new InputError(`${ input.id }'s board has no file right now`);
    });
    await appendLog(jobDir, asks.round, [
      {
        ...lineOf('dima', asks.round),
        ask:      ask.id,
        id:       (isKnown ? undefined : input.key) ?? randomUUID(),
        kind:     'answer',
        note,
        ...(over.length > 0 ? { over: [ ...new Set([ ...told, ...over ]) ] } : {}),
        pick:     choice.pick,
        question: ask.question,
        ready,
        rev:      revisionOf(html),
        ...(told.length > 0 ? { told } : {}),
        ...(choice.youDecide ? { youDecide: true } : {}),
      },
    ]);
  } else if (!(input.sendNow || isKnown)) return;
  if (ready) await handOverIfLast(jobDir, asks, input, moved);
};

/** the tick that closes the last open ask hands the round over; the others wait for it, or for a send */
const handOverIfLast = async (
  jobDir: string,
  asks: Asks,
  input: AnswerInput,
  /** read before the tick was written: a canvas half saved in between must not cost the handover */
  moved: ReadonlySet<string>,
) => {
  const after = await readJobLog(jobDir);
  if (!input.isRoundKept && isRoundAnswered(asks, after, moved))
    await handOver(jobDir, asks, after, moved, 'all answered');
  else if (input.sendNow)
    await handOver(jobDir, asks, after, moved, 'send to designer');
};

/** the line a press left when it was heard before */
const heardIn = (log: JobLog, key: string | undefined) => {
  if (key === undefined) return undefined;

  for (const thread of log.threads) {
    const reply = thread.replies.find(({ id }) => id === key);
    if (reply) return { reply, thread };
  }

  return undefined;
};

/** a press that landed can come again with more: the note was saved alone, and Enter ticks it */
const saysNoMore = (
  { isReady, option, pick }: AnswerInput,
  standing: ReturnType<typeof standingOf>,
) =>
  (isReady === undefined || isReady === standing.ready) &&
  (pick === null ||
    (pick === 'you decide' && standing.youDecide) ||
    (pick === 'none' && standing.pick === null && !standing.youDecide) ||
    (option !== undefined && option === standing.pick));

/** he changes an answer that was built since he looked: he should know that first */
const checkApplied = (
  thread: Thread | undefined,
  { id, sawApplied }: Pick<AnswerInput, 'id' | 'sawApplied'>,
) => {
  const version = thread?.applied?.in ?? '';
  if (sawApplied !== undefined && version !== sawApplied)
    throw new InputError(`${ id } was applied in ${ version } since`);
};

/** the words of the option the page names; null for none of them */
const optionOf = (ask: Ask, input: AnswerInput) => {
  if (typeof input.pick !== 'number') return null;
  const option = ask.options[ input.pick ];
  if (option === undefined)
    throw new InputError(`${ input.id } has no option ${ input.pick + 1 }`);
  if (input.option !== undefined && input.option !== option)
    throw new InputError(`${ input.id }'s options changed: pick again`);

  return option;
};

const handOver = async (
  jobDir: string,
  asks: Asks,
  before: JobLog,
  moved: ReadonlySet<string>,
  by: 'all answered' | 'send to designer',
  /** the press's own id, or that of a handover that was cut short */
  handover?: string,
) => {
  const log = await withTakenBack(jobDir, asks, before, moved);
  const all = threadsOfAsks(asks, log, moved);
  const threads = waitingThreads(log, all);
  const replies = threads.flatMap((thread) => takenFrom(log, thread, all));
  if (replies.length === 0) {
    // comments never go by themselves, only with the answers or by his press
    if (by === 'all answered' && handover === undefined) return false;
    if ((await countUnsentComments(jobDir)) === 0) return false;
  }
  const versions = numbersOf(log, threads);
  const name = handover ?? randomUUID();

  // a file holds what became of its own replies, so an older round can be cleared alone
  // with comments alone it is a line of this round, so a `wait` hears of it all the same
  const parts =
    replies.length > 0
      ? Map.groupBy(replies, (reply) => reply.round)
      : new Map([[ asks.round, [] as typeof replies ]]);

  for (const [ round, own ] of parts)
    await appendLog(jobDir, round, [
      {
        ...lineOf('dima', asks.round),
        by,
        handover: name,
        kind:     'sent',
        replies:  own.map((reply) => reply.id),
        versions: Object.fromEntries(
          own.flatMap(({ id }) => {
            const version = versions.get(id);

            return version === undefined ? [] : [[ id, version ]];
          }),
        ),
      },
    ]);

  // after the round's line: cut short between the two, the comments stay unsent and can go again
  await sendJobComments(jobDir, name);

  return true;
};

/** the log, with a line of its own for each answer a note alone took back */
const withTakenBack = async (
  jobDir: string,
  asks: Asks,
  log: JobLog,
  moved: ReadonlySet<string>,
) => {
  const all = threadsOfAsks(asks, log, moved);
  const lines = waitingThreads(log, all).flatMap((thread) => {
    const last = thread.replies.at(-1);

    return last?.kind === 'answer' && isTakenBackByNote(log, thread, all)
      ? [
          {
            ...last,
            ...lineOf('dima', asks.round),
            note: '',
            over: undefined,
            told: undefined,
          },
        ]
      : [];
  });
  if (lines.length === 0) return log;
  await appendLog(jobDir, asks.round, lines);

  return readJobLog(jobDir);
};

/** its press came again: whatever a server that died in the middle left behind goes now, under the same name */
const finishHandOver = async (
  jobDir: string,
  asks: Asks,
  log: JobLog,
  { by, handover }: JobLog[ 'handovers' ][ number ],
) => {
  const moved = await movedOnDisk(jobDir, asks, log);
  await handOver(jobDir, asks, log, moved, by, handover);
};

/** the next version of each ask in a handover, by its last reply; an id used again has two threads, so two numbers */
const numbersOf = (log: JobLog, threads: readonly Thread[]) => {
  const numbers = new Map<string, number>();
  const last = new Map<string, number>();

  for (const { ask, replies } of threads) {
    const version =
      (last.get(ask) ??
        Math.max(0, ...versionsOf(log, ask).map((one) => one.version))) + 1;
    last.set(ask, version);
    const reply = replies.at(-1);
    if (reply) numbers.set(reply.id, version);
  }

  return numbers;
};

/** dima's «send all»: hands over every ticked ask since the last handover; the rest stay open */
export const sendToDesigner = (
  jobDir: string,
  key?: string,
  isOfHold = false,
) =>
  inTurn(jobDir, async () => {
    const asks = await readAsks(jobDir);
    const log = await readJobLog(jobDir);
    const heard = log.handovers.find(({ handover }) => handover === key);
    if (heard) return finishHandOver(jobDir, asks, log, heard);
    const moved = await movedOnDisk(jobDir, asks, log);
    if (await handOver(jobDir, asks, log, moved, 'send to designer', key))
      return;
    const isUnticked = asks.asks.some((ask) => {
      const thread = threadOf(log, ask, asks.round);

      return (
        !moved.has(ask.id) &&
        thread !== undefined &&
        stagedOf(log, thread).length > 0
      );
    });
    // with nothing left that can go, the tick before it took it all; what waits for its pin the page names itself
    if (isUnticked && !isOfHold)
      throw new InputError(
        'your answers are saved and none is ticked: reload the page if it shows no tick',
      );
  });

/** reopening drops the pick, so the ask is open again and the designer's read / applied no longer match; its notes stay */
export const reopenAsk = (jobDir: string, input: ReopenInput) =>
  inTurn(jobDir, async () => {
    const { id, key } = input;
    const asks = await readAsks(jobDir);
    const log = await readJobLog(jobDir);
    if (heardIn(log, key)) return;
    if ((await movedOnDisk(jobDir, asks, log)).has(id))
      throw new InputError(
        `${ id }'s target moved: it is locked until the designer re-pins it`,
      );
    const ask = asks.asks.find((candidate) => candidate.id === id);
    if (!ask || [ 'cleared', 'open' ].includes(askStateOf(ask, asks, log)))
      throw new InputError(`${ id } has no answer to reopen`);
    checkApplied(threadOf(log, ask, asks.round), input);
    await appendLog(jobDir, asks.round, [
      {
        ...lineOf('dima', asks.round),
        ask:      id,
        id:       key ?? randomUUID(),
        kind:     'reopen',
        question: ask.question,
      },
    ]);
  });

/** the designer's side: mark answers it was given seen, or applied in a board version; one it can't mark stops no other */
export const markAsks = (jobDir: string, mark: Mark) =>
  inTurn(jobDir, () => markNow(jobDir, mark));

const markNow = async (jobDir: string, mark: Mark): Promise<Marked> => {
  const asks = await readAsks(jobDir);
  const log = await readJobLog(jobDir);
  const wasCleared = asks.asks.some((ask) => isRoundGone(ask, asks, log));
  const marked: string[] = [];
  const refused: Marked[ 'refused' ] = [];

  for (const name of new Set(mark.asks)) {
    const [ ask = '', version ] = name.split('@');
    const reply =
      version === undefined
        ? readReplyOf(log, ask, wasCleared)
        : versionsOf(log, ask).find((one) => one.version === Number(version))
            ?.reply;
    const thread = log.threads.find(({ replies }) =>
      replies.some(({ id }) => id === reply?.id),
    );
    if (!(reply && thread)) {
      const isKnown =
        asks.asks.some(({ id }) => id === ask) ||
        log.threads.some((one) => one.ask === ask);
      const nothing =
        version === undefined
          ? 'no answer of it was handed over to you yet'
          : `you were given no version ${ version } of it`;
      refused.push({
        ask: name,
        why: isKnown ? nothing : 'there is no such ask',
      });
      continue;
    }
    if (!isLatest(log, thread, reply.id)) {
      refused.push({
        ask: name,
        why: 'dima changed it since, so read the next handover first',
      });
      continue;
    }
    const line = {
      ...lineOf('designer', asks.round),
      ask,
      question: reply.question,
      reply:    reply.id,
    };
    await appendLog(jobDir, reply.round, [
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
  jobDir: string,
  sent: string,
  pid: number,
  kind: 'delivered' | 'printing' = 'delivered',
) => inTurn(jobDir, () => deliveredNow(jobDir, sent, pid, kind));

const deliveredNow = async (
  jobDir: string,
  sent: string,
  pid: number,
  kind: 'delivered' | 'printing',
) => {
  const { round } = await readAsks(jobDir);
  const log = await readJobLog(jobDir);
  const handover = log.handovers.find(({ id }) => id === sent);
  // its round was cleared by hand meanwhile
  if (!handover) return;
  const [ first ] = handover.replies;
  const reply = log.threads
    .flatMap((thread) => thread.replies)
    .find(({ id }) => id === first);
  // the line goes beside its handover: in the file of its replies, or, with comments alone, of the round it was made in
  await appendLog(jobDir, reply?.round ?? handover.round, [
    {
      ...lineOf('designer', round),
      kind,
      pid,
      sent,
    },
  ]);
};

/**
 * The designer is done with the finished rounds: their files go to the bin. A
 * round stays while a line in it cannot be read, a reply in it is not sent, no
 * `wait` printed it, or its ask is still open. An open ask nobody answered moves on into this round.
 */
export const clearRounds = (jobDir: string, toBin: ToBin) =>
  inTurn(jobDir, () => clearNow(jobDir, toBin));

const clearNow = async (jobDir: string, toBin: ToBin): Promise<Cleared> => {
  const asks = await readAsks(jobDir);
  const log = await readJobLog(jobDir);
  const finished = [ ...log.rounds ]
    .filter((round) => round < asks.round)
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
      const open = asks.asks.find((ask) => {
        const thread = threadOf(log, ask, asks.round);

        return (
          stateOf(log, thread) === 'open' &&
          thread?.replies.some(isHere) === true
        );
      });
      const name = basename(roundPath(jobDir, round));
      const unread = log.broken.find((place) => place.startsWith(`${ name } `));
      const why =
        (unread && `${ unread } cannot be read, so a reply may be in it`) ??
        (staged && `${ staged.ask } has a reply that is not sent yet`) ??
        (undelivered ? 'it holds a handover no wait has printed' : undefined) ??
        (leaned &&
          `${ leaned.ask } was touched again in a later round, and its answer is in here`) ??
        (open && `${ open.id } is still open and holds dima's replies`);

      return { round, why };
    });
  const cleared = finished.filter(({ why }) => why === undefined);
  // every ask knows its round before that round's file goes
  const stamped = stampRounds(asks, log);
  await writeAsks(jobDir, {
    ...stamped,
    asks: stamped.asks.map((ask) =>
      askStateOf(ask, asks, log) === 'open'
        ? { ...ask, round: asks.round }
        : ask,
    ),
  });
  if (cleared.length > 0)
    await toBin(cleared.map(({ round }) => roundPath(jobDir, round)));

  return {
    cleared: cleared.map(({ round }) => round),
    kept:    finished.flatMap(({ round, why }) => (why ? [{ round, why }] : [])),
  };
};

const lineOf = (author: 'designer' | 'dima', round: number) => ({
  at: new Date().toISOString(),
  author,
  id: randomUUID(),
  round,
});

/**
 * Announces the round: its new asks are stamped with it, and its boards get their
 * hidden numbers. A second call is refused, unless the designer has said something
 * in a comment since: then the link goes out for that alone.
 */
export const claimPush = (jobDir: string) =>
  inTurn(jobDir, () => claimNow(jobDir));

const claimNow = async (jobDir: string): Promise<Announced> => {
  const { pushed, round } = await readAsks(jobDir);
  if (pushed === round) {
    const comments = await linkJobComments(jobDir);
    if (comments.length > 0)
      return { comments, failed: [], found: [], isAgain: true, written: [] };
  }
  const { boards } = await claimable(jobDir);
  // before the copies become this round's
  await noteLastRound(jobDir, round).catch(() => undefined);
  // the asks matter more: whatever happens to the numbers, the round goes out
  const numbered = await numberJob(
    jobDir,
    boardsDirOf(jobDir, { boards }),
  ).catch((error: unknown): NumberedBoards => ({
    failed:  [{ board: 'every board', why: String(error) }],
    found:   [],
    written: [],
  }));
  // read anew: the boards took a moment, and the designer may have saved the asks in it
  const asks = await claimable(jobDir);
  // the file says «this round was here», also before anything is said in it
  await appendLog(jobDir, asks.round, []);
  const stamped = {
    ...stampRounds(asks, await readJobLog(jobDir)),
    pushed: asks.round,
  };
  await writeAsks(jobDir, stamped);

  return {
    ...numbered,
    comments: await linkJobComments(jobDir),
    isAgain:  false,
  };
};

/** the asks of a round that can be announced, or the reason it can't */
const claimable = async (jobDir: string) => {
  const asks = await readAsks(jobDir);
  if (asks.pushed === asks.round)
    throw new InputError(
      `round ${ asks.round } was pushed already, and no comment of yours waits for dima since`,
    );
  const log = await readJobLog(jobDir);
  const reused = asks.asks.find((ask) => {
    const last = log.threads.findLast((thread) => thread.ask === ask.id);

    return (
      ask.round !== undefined &&
      ask.round < asks.round &&
      last !== undefined &&
      // an older thread belongs to an ask that had this id before
      last.round >= ask.round &&
      !threadOf(log, ask, asks.round)
    );
  });
  if (reused)
    throw new InputError(
      `${ reused.id } asks something new under an old round: give it a new id or drop its \`round\``,
    );

  return asks;
};

/** moves files to the Trash */
type ToBin = (paths: string[]) => Promise<void>;
