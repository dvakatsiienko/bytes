import {
  isEdit,
  notesIn,
  standingOf,
  stateOf,
  versionsOf,
} from '../server/store/index.ts';
import type { Log, Reply, Thread } from '../server/store/index.ts';
import { answeredIn } from '../wire/index.ts';
import type { AskView, JobView } from '../wire/index.ts';

/** the log in the designer's words: a handover as `wait` prints it, and the replies it asks for */

/** one handover, all its parts: every answer with its question, every note in full, an item each */
export const describeHandover = (
  log: Log,
  parts: readonly Log[ 'handovers' ][ number ][],
  jobDir: string,
) => {
  const given = new Set(parts.flatMap((part) => part.replies));
  const answers = log.threads.flatMap((thread) => {
    const last = thread.replies.findLastIndex((reply) => given.has(reply.id));
    if (last === -1) return [];
    const until = thread.replies.slice(0, last + 1);
    const since = thread.replies.slice(
      0,
      thread.replies.findIndex((reply) => given.has(reply.id)),
    );
    const now = standingOf(until);
    const before = standingOf(since);
    const replies = thread.replies.filter((reply) => given.has(reply.id));
    const { ready } = now;
    const choice = choiceOf(now, notesIn(until).length > 0);
    const notes = replies
      .filter((reply) => reply.kind === 'answer')
      .filter(({ note }) => note !== '');
    const isChanged = replies.some(isEdit);
    const open = choice ? `${ choice }, picked and not ticked` : undefined;
    const isTakenBack =
      before.ready || replies.some((reply) => reply.kind === 'reopen');
    const taken =
      open && choice !== choiceOf(before, notesIn(since).length > 0)
        ? `taken back, now ${ open }`
        : 'taken back, open again';
    const standing = ready
      ? (choice ?? 'answered')
      : isTakenBack
        ? taken
        : (open ?? 'still open, a note only');

    const lastId = thread.replies[ last ]?.id;
    const version = versionsOf(log, thread.ask).find(
      ({ reply }) => reply.id === lastId,
    );
    const name = `${ thread.ask }@${ version?.version }`;

    return {
      name,
      ready,
      text: [
        `  ${ name }: ${ standing } — ${ questionOf(thread) }`,
        ...notes.map(
          (reply) =>
            `    note${ isChanged ? ', changed, in place of what he wrote before' : '' }: ${ indent(reply.note, 10) }${ isChangedSince(log, thread, reply) ? '\n    (he changed this note since: a later handover has the new words)' : '' }`,
        ),
        ...(isChanged && notes.length === 0
          ? [ '    note: taken away, what he wrote before counts no more' ]
          : []),
      ].join('\n'),
    };
  });
  const head = `round ${ parts[ 0 ]?.round } handed over (${ parts[ 0 ]?.by })`;
  if (answers.length === 0) return [ `${ head }: comments alone` ];
  const count = answers.filter(({ ready }) => ready).length;
  const open = answers.length - count;

  return [
    `${ head }: ${ count } ${ count === 1 ? 'answer' : 'answers' }${ open > 0 ? `, ${ open } still open` : '' }`,
    ...answers.map(({ text }) => text),
    ...(count > 0
      ? [
          `  once a board shows them: bun run vellum mark ${ shellWord(jobDir) } ${ answers
            .filter(({ ready }) => ready)
            .map(({ name }) => shellWord(name))
            .join(' ') } applied VERSION`,
        ]
      : []),
  ];
};

/** the designer was given other words in its place */
const isChangedSince = (log: Log, thread: Thread, { id }: Reply) =>
  thread.replies.some(
    (reply) =>
      reply.kind === 'answer' &&
      reply.over?.includes(id) &&
      log.sentReplies.has(reply.id),
  );

/** the asks with no pin on their board: the answers no handover can take, and the open ones dima cannot answer */
export const describePinless = (
  {
    asks = [],
    boards = [],
    comments = [],
    round = 0,
    stuck = [],
  }: Partial<JobView>,
  withOpen: boolean,
) => {
  const place = (ask: AskView) => {
    const { board, id } = ask;
    const said = answeredIn(ask, { comments, round })
      .map((number) => `, he answered in #${ number }`)
      .join('');

    return boards.some(({ file }) => file === board)
      ? `${ id } (no pin on ${ board }${ said })`
      : `${ id } (the board ${ board } is gone${ said })`;
  };
  const answered = asks.filter(({ id }) => stuck.includes(id));
  const open = withOpen
    ? asks.filter(({ isMoved, state }) => isMoved && state === 'open')
    : [];

  return [
    ...(answered.length > 0
      ? [
          `stuck, dima's answer cannot be handed over: ${ answered.map(place).join(', ') } — put id="${ answered[ 0 ]?.id }" back on its element, and it goes with his next send`,
        ]
      : []),
    ...(open.length > 0
      ? [
          `open, and dima cannot answer: ${ open.map(place).join(', ') } — it needs its id back on an element`,
        ]
      : []),
  ];
};

/** a job's folder can hold a space, and the line is run as it stands */
export const shellWord = (text: string) =>
  /^[\w./@-]+$/u.test(text)
    ? text
    : `'${ text.replaceAll("'", String.raw`'\''`) }'`;

/** the threads a question to the log picks out; every given filter must hold */
export const findThreads = (log: Log, filter: RepliesFilter) =>
  log.threads.filter((thread) => {
    if (filter.ask !== undefined && thread.ask !== filter.ask) return false;
    if (
      filter.round !== undefined &&
      !thread.replies.some((reply) => reply.round === filter.round)
    )
      return false;
    if (filter.left && !filter.left.has(thread)) return false;
    if (filter.search === undefined) return true;
    const words = filter.search.toLowerCase();

    return [
      thread.question,
      ...thread.replies.map((reply) =>
        reply.kind === 'answer'
          ? `${ choiceOf(reply, reply.note !== '') ?? '' }\n${ reply.note }`
          : '',
      ),
    ].some((text) => text.toLowerCase().includes(words));
  });

/** one ask as a short block: where it stands, then every version, newest first */
export const describeThread = (log: Log, thread: Thread) => {
  const state = stateOf(log, thread);
  const standing =
    state === 'applied' ? `applied in ${ thread.applied?.in }` : state;

  return [
    `${ thread.ask }, round ${ thread.round }, ${ standing } — ${ questionOf(thread) }`,
    ...thread.replies
      .map((reply, index) => ({
        hasNotes: notesIn(thread.replies.slice(0, index + 1)).length > 0,
        reply,
      }))
      .toReversed()
      .map(
        ({ hasNotes, reply }) =>
          `  ${ clockOf(reply.at) }  ${ describeReply(reply, hasNotes) }${ log.sentReplies.has(reply.id) ? '' : ' (not sent yet)' }`,
      ),
  ].join('\n');
};

/** the pick in its own words; undefined for none. With no option picked and a note, the note is what he picked, «you decide» or not */
const choiceOf = (
  said: {
    pick:       string | null;
    ready:      boolean;
    youDecide?: boolean | undefined;
  },
  hasNotes: boolean,
) => {
  if (said.pick !== null) return `«${ said.pick }»`;
  if (hasNotes && (said.ready || said.youDecide)) return 'his own answer';

  return said.youDecide ? 'you decide' : undefined;
};

const describeReply = (reply: Reply, hasNotes: boolean) => {
  if (reply.kind === 'reopen') return 'reopened';
  const note = (() => {
    if (reply.note === '') return isEdit(reply) ? 'his note taken away' : '';

    return `${ isEdit(reply) ? 'note, changed' : 'note' }: ${ indent(reply.note, 20) }`;
  })();
  const choice = choiceOf(reply, hasNotes);
  if (!choice) return note || 'no pick, not ticked';

  return `${ choice }${ reply.ready ? '' : ', not ticked' }${ note && ` + ${ note }` }`;
};

const questionOf = (thread: Thread) =>
  thread.question || '(its question is not on file)';

export const indent = (text: string, width: number) =>
  text.replaceAll('\n', `\n${ ' '.repeat(width) }`);

export const clockOf = (at: string) => {
  const date = new Date(at);

  return Number.isNaN(date.getTime())
    ? '(no time)       '
    : date.toLocaleString('sv-SE', { dateStyle: 'short', timeStyle: 'short' });
};

export interface RepliesFilter {
  ask:    string | undefined;
  /** only these: what the designer was given and has not built */
  left?:  ReadonlySet<Thread> | undefined;
  round:  number | undefined;
  search: string | undefined;
}

export const warnBroken = (places: readonly string[]) => {
  if (places.length > 0)
    console.error(`vellum: ${ places.join(', ') } cannot be read and is skipped`);
};
