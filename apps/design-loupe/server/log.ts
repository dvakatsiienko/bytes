import { z } from 'zod';

/**
 * `messages.jsonl` as plain functions: one line per thing said about a job, in
 * the order it was said. Lines are only ever added, so an answer, its older
 * versions and what the designer was given are all read back from here. No
 * disk, no clock and no server in this file; `log-file.ts` owns those.
 */

const base = z.object({
  at:     z.string(),
  author: z.string(),
  /** unique; the page makes it, so a save tried again after a lost reply adds nothing */
  id:     z.string(),
  round:  z.number().int().positive(),
});

const aboutAsk = base.extend({
  ask:      z.string(),
  /** the ask's words at that moment, so a reply still makes sense once the ask is gone */
  question: z.string(),
});

const replySchema = z.discriminatedUnion('kind', [
  aboutAsk.extend({
    kind:  z.literal('answer'),
    /** '' for none */
    note:  z.string(),
    /** the picked option's own words, or null for a note alone */
    pick:  z.string().nullable(),
    /** a pick or an Enter answers the ask; a note saved on leaving the line does not */
    ready: z.boolean(),
    /** the board's revision */
    rev:   z.string(),
  }),
  aboutAsk.extend({ kind: z.literal('reopen') }),
]);

const messageSchema = z.discriminatedUnion('kind', [
  ...replySchema.options,
  /** a handover: these replies went to the designer, once for the whole round */
  base.extend({
    by:      z.enum([ 'all answered', 'send to designer' ]),
    kind:    z.literal('sent'),
    replies: z.array(z.string()),
  }),
  /** `wait` printed that handover; its pid tells a wait still running from one that ended */
  base.extend({
    handover: z.string(),
    kind:     z.literal('delivered'),
    pid:      z.number().int(),
  }),
  /** the designer read an answer, or applied it; `reply` is the version it means */
  aboutAsk.extend({ kind: z.literal('seen'), reply: z.string() }),
  aboutAsk.extend({
    kind:    z.literal('applied'),
    reply:   z.string(),
    version: z.string(),
  }),
]);

/** a line a crash cut short, or one from a newer version, is stepped over and counted */
export const parseLog = (text: string) => {
  const seen = new Set<string>();
  const messages: Message[] = [];
  const broken: number[] = [];

  for (const [ index, line ] of text.split('\n').entries()) {
    if (line.trim() === '') continue;
    const message = messageOf(line);
    if (!message) broken.push(index + 1);
    else if (!seen.has(message.id)) {
      seen.add(message.id);
      messages.push(message);
    }
  }

  return { broken, messages };
};

const messageOf = (line: string) => {
  try {
    return messageSchema.safeParse(JSON.parse(line)).data;
  } catch {
    return undefined;
  }
};

/** the same ask as far as a reply goes: a reworded question in one round is, a reused id in a later round is not */
const isSameAsk = (
  thread: Pick<Thread, 'question' | 'round'>,
  ask: { question: string; round: number },
) =>
  thread.question === ask.question ||
  thread.question === '' ||
  thread.round === ask.round;

/** everything the log says, folded once: a thread per ask, the handovers, what was delivered */
export const foldLog = (messages: readonly Message[]): Log => {
  const threads: Thread[] = [];
  const handovers: Handover[] = [];
  const delivered = new Map<string, number[]>();
  const sentReplies = new Set<string>();
  const lastThreadOf = (ask: string) =>
    threads.findLast((thread) => thread.ask === ask);

  for (const message of messages) {
    switch (message.kind) {
      case 'answer':
      case 'reopen': {
        let thread = lastThreadOf(message.ask);
        if (!(thread && isSameAsk(thread, message))) {
          thread = {
            ...message,
            applied: undefined,
            replies: [],
            seen:    undefined,
          };
          threads.push(thread);
        }
        thread.question = message.question || thread.question;
        thread.round = message.round;
        thread.replies.push(message);
        break;
      }
      case 'sent': {
        // two servers can hand the same replies over at once: the first one counts
        const replies = message.replies.filter((id) => !sentReplies.has(id));
        if (message.replies.length > 0 && replies.length === 0) break;

        for (const id of replies) sentReplies.add(id);
        handovers.push({ ...message, replies });
        break;
      }
      case 'delivered':
        delivered.set(message.handover, [
          ...(delivered.get(message.handover) ?? []),
          message.pid,
        ]);
        break;
      case 'seen':
      case 'applied': {
        const thread = threads.find((candidate) =>
          candidate.replies.some((reply) => reply.id === message.reply),
        );
        if (!thread) break;
        if (message.kind === 'seen') thread.seen = message.reply;
        else thread.applied = { in: message.version, reply: message.reply };
        break;
      }
      default:
        message satisfies never;
    }
  }

  return { delivered, handovers, sentReplies, threads };
};

/** the open ask's thread, or undefined when nothing was said about this question */
export const threadOf = (
  log: Log,
  ask: { id: string; question: string },
  round: number,
) => {
  const thread = log.threads.findLast((candidate) => candidate.ask === ask.id);

  return thread && isSameAsk(thread, { question: ask.question, round })
    ? thread
    : undefined;
};

/** where a run of replies leaves the ask: the last pick, and whether it is answered */
export const standingOf = (replies: readonly Reply[]) => {
  let pick: string | null = null;
  let ready = false;

  for (const reply of replies) {
    if (reply.kind === 'reopen') {
      pick = null;
      ready = false;
    } else {
      pick = reply.pick ?? pick;
      ready ||= reply.ready;
    }
  }

  return { pick, ready };
};

/** the replies that wait for the next handover; a pick taken back before anyone heard of it is nothing to tell */
export const stagedOf = (log: Log, thread: Thread) => {
  const staged = thread.replies.filter(
    (reply) => !log.sentReplies.has(reply.id),
  );
  const isNews =
    staged.length < thread.replies.length ||
    standingOf(thread.replies).ready ||
    staged.some((reply) => reply.kind === 'answer' && reply.note !== '');

  return isNews ? staged : [];
};

/**
 * What the next handover takes: every thread with something staged, also one
 * whose ask a new round dropped. A moved ask is locked and waits for its pin.
 */
export const waitingThreads = (log: Log, locked: ReadonlySet<Thread>) =>
  log.threads.filter(
    (thread) => !locked.has(thread) && stagedOf(log, thread).length > 0,
  );

export const stateOf = (thread: Thread | undefined): AskState => {
  const last = thread?.replies.at(-1);
  if (!(thread && last && standingOf(thread.replies).ready)) return 'open';
  if (thread.applied?.reply === last.id) return 'applied';
  if (thread.seen === last.id) return 'seen';

  return 'answered';
};

/** the version the designer has read: never a reply still staged, or one no `wait` printed yet */
export const readReplyOf = (log: Log, ask: string) => {
  const read = new Set(
    log.handovers
      .filter(
        (handover) =>
          log.delivered.size === 0 || log.delivered.has(handover.id),
      )
      .flatMap((handover) => handover.replies),
  );

  return log.threads
    .filter((thread) => thread.ask === ask)
    .flatMap((thread) => thread.replies)
    .findLast((reply) => read.has(reply.id));
};

/**
 * What one `wait` prints next. A handover nobody printed is `fresh`, and this
 * wait marks it. Two waits can run at once, one forgotten in an old session, so
 * neither may take a handover from the other in silence: what another prints
 * meanwhile is `shared`, and what a wait still running took earlier is `taken`.
 */
export const handoversFor = (
  log: Log,
  wait: WaitMemory,
  isRunning: (pid: number) => boolean,
) => {
  const isFirst = wait.before === undefined;
  const before = wait.before ?? new Set(log.delivered.keys());
  const unprinted = log.handovers.filter(({ id }) => !wait.printed.has(id));

  return {
    before,
    fresh:  unprinted.filter(({ id }) => !log.delivered.has(id)),
    shared: unprinted.filter(
      ({ id }) => log.delivered.has(id) && !before.has(id),
    ),
    taken: isFirst
      ? unprinted.filter(({ id }) => log.delivered.get(id)?.some(isRunning))
      : [],
  };
};

export type Message = z.infer<typeof messageSchema>;
export type Reply = z.infer<typeof replySchema>;
type Handover = Extract<Message, { kind: 'sent' }>;
export type AskState = 'open' | 'answered' | 'seen' | 'applied';

interface WaitMemory {
  /** delivered before this wait came; undefined until its first look */
  before:  ReadonlySet<string> | undefined;
  printed: ReadonlySet<string>;
}

/** all that was said about one ask, oldest first */
export interface Thread {
  applied:  { in: string; reply: string } | undefined;
  ask:      string;
  question: string;
  replies:  Reply[];
  round:    number;
  seen:     string | undefined;
}

export interface Log {
  /** handover id → the pids of the waits that printed it */
  delivered:   ReadonlyMap<string, readonly number[]>;
  handovers:   readonly Handover[];
  sentReplies: ReadonlySet<string>;
  threads:     readonly Thread[];
}
