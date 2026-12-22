import { standingOf, stateOf } from '../server/store/index.ts';
import type { Log, Reply, Thread } from '../server/store/index.ts';

/** the log in the designer's words: a handover as `wait` prints it, and the replies it asks for */

/** one handover, all its parts: every answer with its question, every note in full */
export const describeHandover = (
  log: Log,
  parts: readonly Log[ 'handovers' ][ number ][],
) => {
  const given = new Set(parts.flatMap((part) => part.replies));
  const answers = log.threads.flatMap((thread) => {
    const last = thread.replies.findLastIndex((reply) => given.has(reply.id));
    if (last === -1) return [];
    const { pick, ready, youDecide } = standingOf(
      thread.replies.slice(0, last + 1),
    );
    const replies = thread.replies.filter((reply) => given.has(reply.id));
    const isReopened = replies.some((reply) => reply.kind === 'reopen');
    const choice = youDecide ? 'you decide' : pick && `«${ pick }»`;
    const nothing = isReopened
      ? 'reopened, no pick now'
      : 'still open, a note only';
    const open = choice ? `${ choice }, picked and not ticked` : nothing;

    return {
      ready,
      text: [
        `  ${ thread.ask }: ${ ready ? (choice ?? 'answered by its notes') : open } — ${ questionOf(thread) }`,
        ...replies.flatMap((reply) =>
          reply.kind === 'answer' && reply.note !== ''
            ? [ `    note: ${ indent(reply.note, 10) }` ]
            : [],
        ),
      ].join('\n'),
    };
  });
  const count = answers.filter(({ ready }) => ready).length;
  const open = answers.length - count;

  return [
    `round ${ parts[ 0 ]?.round } handed over (${ parts[ 0 ]?.by }): ${ count } ${ count === 1 ? 'answer' : 'answers' }${ open > 0 ? `, ${ open } still open` : '' }`,
    ...answers.map(({ text }) => text),
  ].join('\n');
};

/** the threads a question to the log picks out; every given filter must hold */
export const findThreads = (log: Log, filter: RepliesFilter) =>
  log.threads.filter((thread) => {
    if (filter.ask !== undefined && thread.ask !== filter.ask) return false;
    if (
      filter.round !== undefined &&
      !thread.replies.some((reply) => reply.round === filter.round)
    )
      return false;
    if (filter.isNew && !hasUnread(log, thread)) return false;
    if (filter.search === undefined) return true;
    const words = filter.search.toLowerCase();

    return [
      thread.question,
      ...thread.replies.map((reply) =>
        reply.kind === 'answer' ? `${ reply.pick ?? '' }\n${ reply.note }` : '',
      ),
    ].some((text) => text.toLowerCase().includes(words));
  });

/** handed over after the version the designer last marked */
const hasUnread = (log: Log, thread: Thread) => {
  const marked = Math.max(
    ...[ thread.seen, thread.applied?.reply ].map((id) =>
      thread.replies.findIndex((reply) => reply.id === id),
    ),
  );

  return thread.replies
    .slice(marked + 1)
    .some((reply) => log.sentReplies.has(reply.id));
};

/** one ask as a short block: where it stands, then every version, newest first */
export const describeThread = (log: Log, thread: Thread) => {
  const state = stateOf(thread);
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

const describeReply = (reply: Reply) => {
  if (reply.kind === 'reopen') return 'reopened';
  const note = reply.note === '' ? '' : `note: ${ indent(reply.note, 20) }`;
  const choice = reply.youDecide
    ? 'you decide'
    : reply.pick && `«${ reply.pick }»`;
  if (!choice)
    return (
      note || (reply.ready ? 'the notes are the answer' : 'no pick, not ticked')
    );

  return `${ choice }${ reply.ready ? '' : ', not ticked' }${ note && ` + ${ note }` }`;
};

const questionOf = (thread: Thread) =>
  thread.question || '(its question is not on file)';

const indent = (text: string, width: number) =>
  text.replaceAll('\n', `\n${ ' '.repeat(width) }`);

const clockOf = (at: string) => {
  const date = new Date(at);

  return Number.isNaN(date.getTime())
    ? '(no time)       '
    : date.toLocaleString('sv-SE', { dateStyle: 'short', timeStyle: 'short' });
};

export interface RepliesFilter {
  ask:    string | undefined;
  isNew:  boolean;
  round:  number | undefined;
  search: string | undefined;
}

export const warnBroken = (places: readonly string[]) => {
  if (places.length > 0)
    console.error(`vellum: ${ places.join(', ') } cannot be read and is skipped`);
};
