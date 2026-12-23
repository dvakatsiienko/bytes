import { standingOf, stateOf, versionsOf } from '../server/store/index.ts';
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
  const at = log.handovers.findIndex(({ id }) => id === parts[ 0 ]?.id);
  const givenBefore = new Set(
    log.handovers.slice(0, Math.max(at, 0)).flatMap(({ replies }) => replies),
  );
  const answers = log.threads.flatMap((thread) => {
    const last = thread.replies.findLastIndex((reply) => given.has(reply.id));
    if (last === -1) return [];
    const now = standingOf(thread.replies.slice(0, last + 1));
    // a note of his line that no handover took says nothing of what the designer knows
    const first = thread.replies.findIndex((reply) => given.has(reply.id));
    const told = thread.replies.findLastIndex(
      (reply, index) => index < first && givenBefore.has(reply.id),
    );
    const before = standingOf(
      thread.replies.slice(0, told === -1 ? first : told + 1),
    );
    const replies = thread.replies.filter((reply) => given.has(reply.id));
    const { ready } = now;
    const choice = choiceOf(now);
    const open = choice ? `${ choice }, picked and not ticked` : undefined;
    const isTakenBack =
      before.ready || replies.some((reply) => reply.kind === 'reopen');
    const taken =
      open && choice !== choiceOf(before)
        ? `taken back, now ${ open }`
        : 'taken back, open again';
    const standing = ready
      ? (choice ?? 'answered by its notes')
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
        ...replies.flatMap((reply) =>
          reply.kind === 'answer' && reply.note !== ''
            ? [ `    note: ${ indent(reply.note, 10) }` ]
            : [],
        ),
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
          ? `${ choiceOf(reply) ?? '' }\n${ reply.note }`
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
      .toReversed()
      .map(
        (reply) =>
          `  ${ clockOf(reply.at) }  ${ describeReply(reply) }${ log.sentReplies.has(reply.id) ? '' : ' (not sent yet)' }`,
      ),
  ].join('\n');
};

/** the pick in its own words; undefined for none */
const choiceOf = (said: {
  pick:       string | null;
  youDecide?: boolean | undefined;
}) => {
  if (said.youDecide) return 'you decide';

  return said.pick === null ? undefined : `«${ said.pick }»`;
};

const describeReply = (reply: Reply) => {
  if (reply.kind === 'reopen') return 'reopened';
  const note = reply.note === '' ? '' : `note: ${ indent(reply.note, 20) }`;
  const choice = choiceOf(reply);
  if (!choice)
    return (
      note || (reply.ready ? 'the notes are the answer' : 'no pick, not ticked')
    );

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
