import { z } from 'zod';

import type { DecisionState, Held, Standing, Told } from '../../wire/index.ts';
import {
  decisionNameOf,
  goesWithSend,
  heldAfter,
  heldFrom,
  isNews,
  isSameDecision,
  isSameQuestion,
  isSomething,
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

const aboutDecision = base.extend({
  decision: z.string(),
  /** the decision's words at that moment, so a reply still makes sense once the decision is gone */
  question: z.string(),
});

const replySchema = z.discriminatedUnion('kind', [
  aboutDecision.extend({
    kind:      z.literal('answer'),
    /** '' for none */
    note:      z.string(),
    /** earlier notes these words stand in for, one the designer has among them when he changed it; an older build reads both */
    over:      z.array(z.string()).optional(),
    /** the pick in force, by the option's own words: a note repeats it, so the line reads whole alone */
    pick:      z.string().nullable(),
    /** ticked: the decision is answered; a pick or a note without the tick leaves it open, unless it brings back what the designer has */
    ready:     z.boolean(),
    /** the screen's revision */
    rev:       z.string(),
    /** the ones of `over` the designer had by then; written down, for a later handover can sit in an older round's file */
    told:      z.array(z.string()).optional(),
    /** he leaves the choice to the designer; a field of its own, so no option can be mistaken for it */
    youDecide: z.boolean().optional(),
  }),
  aboutDecision.extend({ kind: z.literal('reopen') }),
]);

const messageSchema = z.discriminatedUnion('kind', [
  ...replySchema.options,
  /** a handover, or its part in this file: a press that takes replies of two rounds writes one line in each */
  base.extend({
    by:       z.enum([ 'all answered', 'send to designer' ]),
    /** shared by the parts of one press */
    handover: z.string(),
    /** no wake: the designer read them by `replies --new`, so no `wait` prints it */
    isRead:   z.boolean().optional(),
    kind:     z.literal('sent'),
    replies:  z.array(z.string()),
    /** a decision's last reply in here → the version number `wait` prints; written down, so a cleared round shifts none */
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
  aboutDecision.extend({ kind: z.literal('seen'), reply: z.string() }),
  aboutDecision.extend({
    kind:    z.literal('applied'),
    reply:   z.string(),
    version: z.string(),
  }),
]);

export const parseLog = (files: Parameters<typeof parseLines>[ 0 ]) =>
  parseLines(files, messageSchema);

/** everything the log says, folded once: a thread per decision, the handovers, what was delivered */
export const foldLog = (messages: readonly Message[]): Log => {
  const threads: Thread[] = [];
  const handovers: Handover[] = [];
  const delivered = new Map<string, Delivery[]>();
  const printing = new Map<string, Delivery[]>();
  const sentReplies = new Set<string>();
  const lastThreadOf = (decision: string) =>
    threads.findLast((thread) => isSameDecision(thread.decision, decision));

  for (const message of messages) {
    switch (message.kind) {
      case 'answer':
      case 'reopen': {
        let thread = lastThreadOf(message.decision);
        if (!(thread && isSameQuestion(thread, message))) {
          thread = {
            ...message,
            applied: undefined,
            replies: [],
            read:    undefined,
            wordsAt: [],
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

  for (const thread of threads) {
    const said = thread.replies;
    const last = said.findLastIndex(({ id }) => sentReplies.has(id));
    thread.replies = withoutNotes(said, messages);
    // a note taken away later was there when he ticked: each line is laid with the words of its own moment
    thread.wordsAt = said.map((_, index) =>
      index > last
        ? wordsIn(withoutNotes(said.slice(0, index + 1), messages))
        : [],
    );
  }

  return {
    delivered,
    readReplies: readIn(messages, threads),
    // the files come round by round, and a late part can sit in an older round's file
    handovers:   handovers.toSorted((a, b) => (a.at < b.at ? -1 : 1)),
    printing,
    sentReplies,
    threads,
  };
};

/** each reply the designer has read by then: a print begun counts, for the words may be out */
const readIn = (
  messages: readonly Message[],
  threads: readonly { replies: readonly Reply[] }[],
) => {
  const printed = new Set(
    messages.flatMap((message) =>
      message.kind === 'delivered' || message.kind === 'printing'
        ? [ message.sent ]
        : [],
    ),
  );
  const read = new Set(
    messages.flatMap((message) => {
      if (message.kind === 'sent')
        return printed.has(message.id) ? message.replies : [];

      return message.kind === 'seen' ? [ message.reply ] : [];
    }),
  );

  // a later one read, he read the ones before it
  return new Set(
    threads.flatMap(({ replies }) =>
      replies
        .slice(0, replies.findLastIndex(({ id }) => read.has(id)) + 1)
        .map(({ id }) => id),
    ),
  );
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

  // another server can hand a note over while this one writes its change, and then the line does not say so.
  // of one he takes away the designer is told only when it has read it
  const isToldBefore = (id: string, reply: Reply & { kind: 'answer' }) => {
    if (reply.told?.includes(id)) return true;
    if (!replies.some((one) => one.id === id && one.round === reply.round))
      return false;

    return reply.note === ''
      ? readIn(before(reply), [{ replies }]).has(id)
      : isSentBefore(id, reply);
  };
  const before = (reply: Reply) =>
    messages.slice(
      0,
      messages.findIndex((message) => message.id === reply.id),
    );
  const isSentBefore = (id: string, reply: Reply) =>
    before(reply).some(
      (message) => message.kind === 'sent' && message.replies.includes(id),
    );
  const unsaid = new Set<string>();
  /** a deletion → the unheard note it took away: undone, that one stands again, in its place and with its time */
  const deleted = new Map<string, string>();
  const changed = new Map<string, Reply & { kind: 'answer' }>();

  for (const reply of replies) {
    if (reply.kind !== 'answer') continue;
    // the words between were never heard: these change the ones before them
    const toldUnder = (id: string): readonly string[] => {
      if (isToldBefore(id, reply)) return [ id ];
      unsaid.add(id);

      return (changed.get(id)?.over ?? []).flatMap(toldUnder);
    };
    const over = [ ...new Set((reply.over ?? []).flatMap(toldUnder)) ];
    const gone = reply.over?.findLast((id) => unsaid.has(id));
    if (reply.note === '' && gone !== undefined) deleted.set(reply.id, gone);
    const back = (reply.over ?? [])
      .map((id) => deleted.get(id))
      .find((id) => id !== undefined && changed.get(id)?.note === reply.note);
    // brought back with no tick, and in no handover, it goes with the next tick alone: the line that was ticked stays without it
    // and one that was read meanwhile was read without its words: they are new
    const isBack =
      back !== undefined &&
      (reply.ready || isSentBefore(back, reply)) &&
      !readIn(before(reply), [{ replies }]).has(back);
    if (isBack) unsaid.delete(back);
    const [ first, ...more ] = isBack ? [ back ] : over;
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
 * answer, printed, and not applied. A decision the designer dropped is behind it.
 */
export const leftOf = (
  log: Log,
  { current }: Pick<ThreadsOfDecisions, 'current'>,
) =>
  log.threads.flatMap((thread) => {
    if (!current.has(thread) || stateOf(log, heldOf(log, thread)) !== 'read')
      return [];
    const version = versionsOf(log, thread.decision).at(-1);

    return version
      ? [
          {
            name: `${ decisionNameOf(thread.decision) }@${ version.version }`,
            thread,
          },
        ]
      : [];
  });

/** ticked or taken back, and nobody was given it yet, whether he woke the designer or not: each thread, with as much of it as is told */
export const unreadOf = (log: Log, decisions: ThreadsOfDecisions) => {
  const waiting = new Set(waitingThreads(log, decisions));

  return new Map(
    log.threads.flatMap((thread) => {
      const going = goingOf(log, decisions, thread);
      const { heard, stand } = foldThread(log, going);
      const isCalled =
        stand === 'sent' || (stand === 'with him' && heard?.as === 'sent');

      return waiting.has(thread) || (decisions.current.has(thread) && isCalled)
        ? [ [ thread, going ] as const ]
        : [];
    }),
  );
};

/** what goes to the designer of it; one its round dropped goes with all that was said, for he can't tick it any more */
export const goingOf = (
  log: Log,
  { current }: ThreadsOfDecisions,
  thread: Thread,
) => (current.has(thread) ? heldOf(log, thread) : thread);

/** the decision as the designer has it, or gets it: what he says over that and does not tick is not for it yet */
export const heldOf = (log: Log, thread: Thread): Thread => {
  const { at, heard, stand } = foldThread(log, thread);
  // taken back, and a wake told of it: that stands, whatever he looks at since
  if (stand === 'with him' && heard)
    return {
      ...thread,
      replies: thread.replies.slice(
        0,
        thread.replies.findLastIndex(({ id }) => log.sentReplies.has(id)) + 1,
      ),
    };

  return (stand === 'changed' || stand === 'taken back') && at !== -1
    ? { ...thread, replies: thread.replies.slice(0, at + 1) }
    : thread;
};

/** the open decision's thread, or undefined when nothing was said about this question */
export const threadOf = (
  log: Log,
  decision: { id: string; question: string },
  round: number,
) => {
  const thread = log.threads.findLast((candidate) =>
    isSameDecision(candidate.decision, decision.id),
  );

  return thread &&
    isSameQuestion(thread, { question: decision.question, round })
    ? thread
    : undefined;
};

/** where a run of replies leaves the decision: the last answer says it whole */
export const standingOf = (replies: readonly Reply[]): Standing => {
  const last = replies.findLast((reply) => reply.kind === 'answer');

  return last
    ? {
        pick:      last.pick,
        // reopened, it stands as it stood, without its tick
        ready:     last.ready && last === replies.at(-1),
        youDecide: last.youDecide === true,
      }
    : NOTHING_SAID;
};

/** where the last handover left the decision, as the designer knows it, and how far that came; undefined when none told of it */
const heardOf = (log: Log, thread: Thread): Told | undefined => {
  const sent = thread.replies.filter(({ id }) => log.sentReplies.has(id));
  const last = thread.replies.findLastIndex((reply) => sent.includes(reply));
  if (last !== -1) {
    const said = standingOf(thread.replies.slice(0, last + 1));
    const notes = wordsIn(sent);
    // it was a note alone, taken away before anybody read it: the designer knows of nothing
    if (said.ready && !isSomething(said, notes)) return undefined;

    return {
      ...said,
      as:    cameTo(thread, last),
      notes: notes.map((note) => ({
        ...note,
        isRead: log.readReplies.has(note.id),
      })),
    };
  }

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

/** the one place that says where an answer stands: the view, the counts and the sends all ask here. `at`: the last reply that is for the designer */
export const foldThread = (log: Log, thread: Thread): Held & { at: number } => {
  const { replies } = thread;
  const last = replies.findLastIndex(({ id }) => log.sentReplies.has(id));
  let at = last;
  let held = heldFrom(heardOf(log, thread));

  for (let index = last + 1; index < replies.length; index += 1) {
    const next = heldAfter(
      held,
      standingOf(replies.slice(0, index + 1)),
      thread.wordsAt[ index ] ?? [],
      isUntick(replies, index),
    );
    if (next.stand !== 'changed' && next !== held) at = index;
    else if (next.told === next.heard) at = last;
    held = next;
  }

  return { ...held, at };
};

/** the tick taken off and nothing else; words that are gone from a line leave its `over` there */
const isUntick = (replies: readonly Reply[], index: number) => {
  const reply = replies[ index ];
  if (reply?.kind !== 'answer') return true;
  const before = standingOf(replies.slice(0, index));

  return (
    before.ready &&
    !reply.ready &&
    reply.note === '' &&
    reply.over === undefined &&
    reply.pick === before.pick &&
    (reply.youDecide === true) === before.youDecide
  );
};

export const standOf = (log: Log, thread: Thread) =>
  foldThread(log, thread).stand;

/**
 * The replies no handover took yet. What ends where the designer knows it is
 * nothing to tell: a pick taken back before anyone heard of it, an answer
 * unticked and ticked again.
 */
export const stagedOf = (log: Log, thread: Thread) => {
  const { replies } = thread;

  return isNews(standingOf(replies), wordsIn(replies), heardOf(log, thread))
    ? replies.filter((reply) => !log.sentReplies.has(reply.id))
    : [];
};

/**
 * What the next handover takes: every decision ticked since the last one, and one
 * whose answer the designer has and dima took back. Any other decision not ticked
 * stays, with all that was said, unless its round dropped it: he can't tick it
 * any more, so it goes as it is. A moved decision is locked and waits for its pin.
 */
export const waitingThreads = (
  log: Log,
  { current, locked }: ThreadsOfDecisions,
) =>
  log.threads.filter(
    (thread) =>
      !locked.has(thread) &&
      (current.has(thread)
        ? goesWithSend(foldThread(log, thread))
        : stagedOf(log, thread).length > 0),
  );

/** the designer has nothing newer to hear than that reply; what he picks and does not tick is not for it yet */
export const isLatest = (log: Log, thread: Thread, id: string | undefined) => {
  const last = thread.replies.findLastIndex((reply) =>
    log.sentReplies.has(reply.id),
  );

  return (
    last !== -1 &&
    reaches(thread, id, last) &&
    !goesWithSend(foldThread(log, thread))
  );
};

/** what the designer was given of one decision, oldest first: a version a handover, as its last reply */
export const versionsOf = (log: Log, decision: string) => {
  const threads = log.threads.filter((thread) =>
    isSameDecision(thread.decision, decision),
  );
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
export const stateOf = (log: Log, thread: Thread | undefined): DecisionState =>
  thread ? stateOfStand(standOf(log, thread)) : 'open';

/** the version the designer has read: never a reply still staged, or one no `wait` printed yet */
export const readReplyOf = (
  log: Log,
  decision: string,
  wasCleared: boolean,
) => {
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
    .filter((thread) => isSameDecision(thread.decision, decision))
    .flatMap((thread) => thread.replies)
    .findLast((reply) => read.has(reply.id) || log.readReplies.has(reply.id));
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
  const unprinted = log.handovers.filter(
    ({ id, isRead }) => !isRead && !wait.printed.has(id),
  );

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

/** the threads of the decisions in today's `decisions.json` */
export interface ThreadsOfDecisions {
  current: ReadonlySet<Thread>;
  /** the ones of moved decisions */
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

/** all that was said about one decision, oldest first */
export interface Thread {
  applied:  { in: string; reply: string } | undefined;
  decision: string;
  question: string;
  replies:  Reply[];
  /** the last reply the designer has read */
  read:     string | undefined;
  round:    number;
  /** a reply no handover took → the words in force right after it, by its place */
  wordsAt:  readonly (readonly { id: string; text: string }[])[];
}

export interface Log {
  /** a `sent` line's id → the waits that printed it */
  delivered:   ReadonlyMap<string, readonly Delivery[]>;
  /** by the `sent` line a `wait` began to print */
  printing:    ReadonlyMap<string, readonly Delivery[]>;
  handovers:   readonly Handover[];
  /** the ones a `wait` or `replies --new` printed, or began to */
  readReplies: ReadonlySet<string>;
  sentReplies: ReadonlySet<string>;
  threads:     readonly Thread[];
}
