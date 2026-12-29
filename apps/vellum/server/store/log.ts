import { z } from 'zod';

import type { AskState, Standing, Told } from '../../wire/index.ts';
import {
  askStandOf,
  goesWithSend,
  isNews,
  isSameQuestion,
  NOTHING_SAID,
  stateOfStand,
} from '../../wire/index.ts';
import { parseLines } from '../lines/index.ts';

/**
 * The log as plain functions: one line per thing said about a design, in the order
 * it was said, a file per round. Lines are only ever added, so an answer, its
 * older versions and what the designer was given are all read back from here. A
 * finished round's file can go, so no line needs another file to make sense. No
 * disk, no clock and no server in this file; `log-file.ts` owns those.
 */

const base = z.object({
  at:     z.string(),
  author: z.string(),
  /** unique; the page makes it, so a save tried again after a lost reply adds nothing */
  id:     z.string(),
  /** the round it was said in */
  round:  z.number().int().positive(),
});

const aboutAsk = base.extend({
  ask:      z.string(),
  /** the ask's words at that moment, so a reply still makes sense once the ask is gone */
  question: z.string(),
});

const replySchema = z.discriminatedUnion('kind', [
  aboutAsk.extend({
    kind:      z.literal('answer'),
    /** '' for none */
    note:      z.string(),
    /** earlier notes these words stand in for, one the designer has among them when he changed it; an older build reads both */
    over:      z.array(z.string()).optional(),
    /** the pick in force, by the option's own words: a note repeats it, so the line reads whole alone */
    pick:      z.string().nullable(),
    /** ticked: the ask is answered; a pick or a note without the tick leaves it open, unless it brings back what the designer has */
    ready:     z.boolean(),
    /** the screen's revision */
    rev:       z.string(),
    /** the ones of `over` the designer had by then; written down, for a later handover can sit in an older round's file */
    told:      z.array(z.string()).optional(),
    /** he leaves the choice to the designer; a field of its own, so no option can be mistaken for it */
    youDecide: z.boolean().optional(),
  }),
  aboutAsk.extend({ kind: z.literal('reopen') }),
]);

const messageSchema = z.discriminatedUnion('kind', [
  ...replySchema.options,
  /** a handover, or its part in this file: a press that takes replies of two rounds writes one line in each */
  base.extend({
    by:       z.enum([ 'all answered', 'send to designer' ]),
    /** shared by the parts of one press */
    handover: z.string(),
    kind:     z.literal('sent'),
    replies:  z.array(z.string()),
    /** an ask's last reply in here → the version number `wait` prints; written down, so a cleared round shifts none */
    versions: z.record(z.string(), z.number().int().positive()).optional(),
  }),
  /** `wait` printed that `sent` line; its pid tells a wait still running from one that ended */
  base.extend({
    kind: z.literal('delivered'),
    pid:  z.number().int(),
    /** the id of the `sent` line */
    sent: z.string(),
  }),
  /** `wait` began to print it; with no `delivered` after it, it was stopped on the way */
  base.extend({
    kind: z.literal('printing'),
    pid:  z.number().int(),
    sent: z.string(),
  }),
  /** the designer read an answer, or applied it; `reply` is the version it means */
  aboutAsk.extend({ kind: z.literal('seen'), reply: z.string() }),
  aboutAsk.extend({
    kind:    z.literal('applied'),
    reply:   z.string(),
    version: z.string(),
  }),
]);

export const parseLog = (files: Parameters<typeof parseLines>[ 0 ]) =>
  parseLines(files, messageSchema);

/** everything the log says, folded once: a thread per ask, the handovers, what was delivered */
export const foldLog = (messages: readonly Message[]): Log => {
  const threads: Thread[] = [];
  const handovers: Handover[] = [];
  const delivered = new Map<string, Delivery[]>();
  const printing = new Map<string, Delivery[]>();
  const sentReplies = new Set<string>();
  const lastThreadOf = (ask: string) =>
    threads.findLast((thread) => thread.ask === ask);

  for (const message of messages) {
    switch (message.kind) {
      case 'answer':
      case 'reopen': {
        let thread = lastThreadOf(message.ask);
        if (!(thread && isSameQuestion(thread, message))) {
          thread = {
            ...message,
            applied: undefined,
            replies: [],
            read:    undefined,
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
      case 'delivered': {
        const given = new Set(
          handovers.find(({ id }) => id === message.sent)?.replies,
        );

        // printed is read: no second command says it
        for (const thread of threads)
          readUpTo(
            thread,
            thread.replies.findLast(({ id }) => given.has(id))?.id,
          );

        delivered.set(message.sent, [
          ...(delivered.get(message.sent) ?? []),
          { at: message.at, pid: message.pid },
        ]);
        break;
      }
      case 'printing':
        printing.set(message.sent, [
          ...(printing.get(message.sent) ?? []),
          { at: message.at, pid: message.pid },
        ]);
        break;
      case 'seen':
      case 'applied': {
        const thread = threads.find((candidate) =>
          candidate.replies.some((reply) => reply.id === message.reply),
        );
        if (!thread) break;
        if (message.kind === 'seen') readUpTo(thread, message.reply);
        else thread.applied = { in: message.version, reply: message.reply };
        break;
      }
      default:
        message satisfies never;
    }
  }

  for (const thread of threads)
    thread.replies = withoutNotes(thread.replies, messages);

  return {
    delivered,
    // the files come round by round, and a late part can sit in an older round's file
    handovers: handovers.toSorted((a, b) => (a.at < b.at ? -1 : 1)),
    printing,
    sentReplies,
    threads,
  };
};

/**
 * Words he changed before any handover took them were never said: they go, and only the new ones are left. Words the
 * designer had by then stay as he said them, and `over` keeps their names: that is what makes the new ones a change to tell of.
 */
const withoutNotes = (
  replies: readonly Reply[],
  messages: readonly Message[],
) => {
  if (!replies.some((reply) => reply.kind === 'answer' && reply.over))
    return [ ...replies ];

  // another server can hand a note over while this one writes its change, and then the line does not say so
  const isSentBefore = (id: string, reply: Reply) =>
    replies.some((one) => one.id === id && one.round === reply.round) &&
    messages
      .slice(
        0,
        messages.findIndex((message) => message.id === reply.id),
      )
      .some(
        (message) => message.kind === 'sent' && message.replies.includes(id),
      );
  const unsaid = new Set<string>();
  const changed = new Map<string, Reply & { kind: 'answer' }>();

  for (const reply of replies) {
    if (reply.kind !== 'answer') continue;
    // the words between were never heard: these change the ones before them
    const over = [
      ...new Set(
        (reply.over ?? []).flatMap((id) => {
          if (reply.told?.includes(id) || isSentBefore(id, reply)) return [ id ];
          unsaid.add(id);

          return changed.get(id)?.over ?? [];
        }),
      ),
    ];
    const [ first, ...more ] = over;
    const isAsBefore =
      first !== undefined &&
      more.length === 0 &&
      changed.get(first)?.note === reply.note;
    changed.set(reply.id, {
      ...reply,
      note: isAsBefore ? '' : reply.note,
      ...(reply.over && { over: isAsBefore ? [] : over }),
      ...(isAsBefore && { sameAs: first }),
    });
  }

  return replies.map((reply) => {
    const now = changed.get(reply.id);
    if (!now) return reply;

    return unsaid.has(reply.id) ? { ...now, note: '', over: [] } : now;
  });
};

/** the notes in force, each in the place of the ones it changed */
export const notesIn = (replies: readonly Reply[]) => {
  const notes: (Reply & { kind: 'answer' })[] = [];

  for (const reply of replies) {
    if (reply.kind !== 'answer') continue;
    const at = notes.findIndex(({ id }) => reply.over?.includes(id));

    for (const id of reply.over ?? []) {
      const old = notes.findIndex((note) => note.id === id);
      if (old !== -1) notes.splice(old, 1);
    }

    if (reply.note !== '')
      notes.splice(at === -1 ? notes.length : at, 0, reply);
  }

  return notes;
};

/** words that change ones the designer has, or take them away */
export const isEdit = (reply: Reply) =>
  reply.kind === 'answer' && (reply.over ?? []).length > 0;

/** never back to an older one: a handover can be printed twice */
const readUpTo = (thread: Thread, id: string | undefined) => {
  const at = (one: string | undefined) =>
    thread.replies.findIndex((reply) => reply.id === one);
  if (at(id) > at(thread.read)) thread.read = id;
};

/**
 * What the designer was given and has not built: its last version is a ticked
 * answer, printed, and not applied. An ask the designer dropped is behind it.
 */
export const leftOf = (log: Log, { current }: Pick<ThreadsOfAsks, 'current'>) =>
  log.threads.flatMap((thread) => {
    if (!current.has(thread) || stateOf(log, thread) !== 'read') return [];
    const version = versionsOf(log, thread.ask).at(-1);

    return version
      ? [{ name: `${ thread.ask }@${ version.version }`, thread }]
      : [];
  });

/** sent, and no `wait` printed it: nobody was given it yet */
export const unprintedOf = (
  log: Log,
  { current }: Pick<ThreadsOfAsks, 'current'>,
) =>
  log.threads.filter(
    (thread) => current.has(thread) && standOf(log, thread) === 'sent',
  );

/** the open ask's thread, or undefined when nothing was said about this question */
export const threadOf = (
  log: Log,
  ask: { id: string; question: string },
  round: number,
) => {
  const thread = log.threads.findLast((candidate) => candidate.ask === ask.id);

  return thread && isSameQuestion(thread, { question: ask.question, round })
    ? thread
    : undefined;
};

/** where a run of replies leaves the ask: the last line says it whole */
export const standingOf = (replies: readonly Reply[]): Standing => {
  const last = replies.at(-1);

  return last?.kind === 'answer'
    ? {
        pick:      last.pick,
        ready:     last.ready,
        youDecide: last.youDecide === true,
      }
    : NOTHING_SAID;
};

/** where the last handover left the ask, as the designer knows it, and how far that came; undefined when none told of it */
export const toldOf = (log: Log, thread: Thread): Told | undefined => {
  const sent = thread.replies.filter(({ id }) => log.sentReplies.has(id));
  const last = thread.replies.findLastIndex((reply) => sent.includes(reply));
  if (last !== -1)
    return {
      ...standingOf(thread.replies.slice(0, last + 1)),
      as:    cameTo(thread, last),
      notes: wordsIn(sent),
    };

  // it takes back an answer whose round is gone
  return thread.replies[ 0 ]?.kind === 'reopen'
    ? { as: 'sent', notes: [], pick: null, ready: true, youDecide: false }
    : undefined;
};

/** how far the designer got with the reply at that place */
const cameTo = (thread: Thread, last: number): Told[ 'as' ] => {
  if (reaches(thread, thread.applied?.reply, last)) return 'applied';

  return reaches(thread, thread.read, last) ? 'read' : 'sent';
};

const reaches = (thread: Thread, id: string | undefined, last: number) =>
  thread.replies.findIndex((reply) => reply.id === id) >= last;

export const wordsIn = (replies: readonly Reply[]) =>
  notesIn(replies).map(({ id, note }) => ({ id, text: note }));

/** the one place that says where an answer stands: the view, the counts and the sends all ask here */
export const standOf = (log: Log, thread: Thread) =>
  askStandOf(
    standingOf(thread.replies),
    wordsIn(thread.replies),
    toldOf(log, thread),
  );

const hasWords = (reply: Reply) =>
  reply.kind === 'answer' && (reply.note !== '' || isEdit(reply));

/**
 * The replies no handover took yet. What ends where the designer knows it is
 * nothing to tell: a pick taken back before anyone heard of it, an answer
 * unticked and ticked again.
 */
export const stagedOf = (log: Log, thread: Thread) => {
  const { replies } = thread;

  return isNews(standingOf(replies), wordsIn(replies), toldOf(log, thread))
    ? replies.filter((reply) => !log.sentReplies.has(reply.id))
    : [];
};

/**
 * What the next handover takes: every ticked ask, and one whose answer the
 * designer has and dima took back. Any other ask not ticked stays, with all
 * that was said, unless its round dropped it: he can't tick it any more, so it
 * goes as it is. A moved ask is locked and waits for its pin.
 */
export const waitingThreads = (log: Log, { current, locked }: ThreadsOfAsks) =>
  log.threads.filter(
    (thread) =>
      !locked.has(thread) &&
      (current.has(thread)
        ? goesWithSend(standOf(log, thread))
        : stagedOf(log, thread).length > 0),
  );

const isUnticked = (
  thread: Thread,
  { current }: Pick<ThreadsOfAsks, 'current'>,
) => current.has(thread) && !standingOf(thread.replies).ready;

/** a note alone took the answer back, and no note goes without a tick: a line with no words has to tell it */
export const isTakenBackByNote = (
  log: Log,
  thread: Thread,
  asks: Pick<ThreadsOfAsks, 'current'>,
) => {
  const last = stagedOf(log, thread).at(-1);

  return isUnticked(thread, asks) && last !== undefined && hasWords(last);
};

/** what a handover takes of one: an answer taken back goes without the notes under it, which are in his line again */
export const takenFrom = (
  log: Log,
  thread: Thread,
  asks: Pick<ThreadsOfAsks, 'current'>,
) => {
  const staged = stagedOf(log, thread);

  return isUnticked(thread, asks)
    ? staged.filter((reply) => !hasWords(reply))
    : staged;
};

/** the answer the designer has, also when he took it back and that is not sent yet */
export const lastSentOf = (log: Log, thread: Thread) => {
  const reply = versionsOf(log, thread.ask)
    .map((version) => version.reply)
    .findLast((one) => thread.replies.includes(one));

  return reply?.kind === 'answer' && reply.ready
    ? standingOf([ reply ])
    : undefined;
};

/** nothing new was said since that reply; unticked and ticked again is nothing new */
export const isLatest = (log: Log, thread: Thread, id: string | undefined) => {
  const last = thread.replies.findLastIndex((reply) =>
    log.sentReplies.has(reply.id),
  );

  return (
    last !== -1 &&
    reaches(thread, id, last) &&
    stagedOf(log, thread).length === 0
  );
};

/** what the designer was given of one ask, oldest first: a version a handover, as its last reply */
export const versionsOf = (log: Log, ask: string) => {
  const threads = log.threads.filter((thread) => thread.ask === ask);
  const versions: { reply: Reply; version: number }[] = [];

  for (const parts of Map.groupBy(
    log.handovers,
    ({ handover }) => handover,
  ).values()) {
    const given = new Set(parts.flatMap((part) => part.replies));

    for (const thread of threads) {
      const reply = thread.replies.findLast(({ id }) => given.has(id));
      if (!reply) continue;
      const written = parts
        .map((part) => part.versions?.[ reply.id ])
        .find((version) => version !== undefined);
      // a line from before the numbers were written counts on from the one before
      const version = written ?? (versions.at(-1)?.version ?? 0) + 1;
      versions.push({ reply, version });
    }
  }

  return versions;
};

/** what the thread alone says; a cleared round is told by its missing file, in `design.ts` */
export const stateOf = (log: Log, thread: Thread | undefined): AskState =>
  thread ? stateOfStand(standOf(log, thread)) : 'open';

/** the version the designer has read: never a reply still staged, or one no `wait` printed yet */
export const readReplyOf = (log: Log, ask: string, wasCleared: boolean) => {
  const read = new Set(
    log.handovers
      .filter(
        (handover) =>
          log.delivered.has(handover.id) ||
          // nobody ever ran a wait: the designer reads by `vellum replies`
          (log.delivered.size === 0 && !wasCleared),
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
  isRunning: (delivery: Delivery) => boolean,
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
export type Reply = z.infer<typeof replySchema> & {
  /** it says again what the note before it said, so that one stands; worked out by the fold, in no file */
  sameAs?: string | undefined;
};

type Handover = Extract<Message, { kind: 'sent' }>;

/** the threads of the asks in today's `asks.json` */
export interface ThreadsOfAsks {
  current: ReadonlySet<Thread>;
  /** the ones of moved asks */
  locked:  ReadonlySet<Thread>;
}

interface WaitMemory {
  /** delivered before this wait came; undefined until its first look */
  before:  ReadonlySet<string> | undefined;
  printed: ReadonlySet<string>;
}

/** a wait that printed a handover, and when it said so */
export interface Delivery {
  at:  string;
  pid: number;
}

/** all that was said about one ask, oldest first */
export interface Thread {
  applied:  { in: string; reply: string } | undefined;
  ask:      string;
  question: string;
  replies:  Reply[];
  /** the last reply the designer has read */
  read:     string | undefined;
  round:    number;
}

export interface Log {
  /** a `sent` line's id → the waits that printed it */
  delivered:   ReadonlyMap<string, readonly Delivery[]>;
  /** by the `sent` line a `wait` began to print */
  printing:    ReadonlyMap<string, readonly Delivery[]>;
  handovers:   readonly Handover[];
  sentReplies: ReadonlySet<string>;
  threads:     readonly Thread[];
}
