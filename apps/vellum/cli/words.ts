import {
  isEdit,
  notesIn,
  standingOf,
  stateOf,
  versionsOf,
} from '../server/store/index.ts';
import type { Log, Reply, Thread } from '../server/store/index.ts';
import { answeredIn, decisionNameOf, isDecisionSaid } from '../wire/index.ts';
import type { DecisionView, DesignView } from '../wire/index.ts';

/** the log in the designer's words: a handover as `wait` prints it, and the replies it asks for */

/** one handover, all its parts: every answer with its question, every note in full, an item each */
export const describeHandover = (
  log: Log,
  parts: readonly Log[ 'handovers' ][ number ][],
  designDir: string,
) => {
  const given = new Set(parts.flatMap((part) => part.replies));
  const at = log.handovers.findIndex(({ id }) => id === parts[ 0 ]?.id);
  const givenBefore = new Set(
    log.handovers.slice(0, Math.max(at, 0)).flatMap(({ replies }) => replies),
  );
  const answers = log.threads.flatMap((thread) => {
    const last = thread.replies.findLastIndex((reply) => given.has(reply.id));
    if (last === -1) return [];
    // a note of his line that no handover took says nothing of what the designer knows
    const first = thread.replies.findIndex((reply) => given.has(reply.id));
    const told = thread.replies.findLastIndex((reply) =>
      givenBefore.has(reply.id),
    );
    const until = thread.replies.slice(0, last + 1);
    const since = thread.replies.slice(0, told === -1 ? first : told + 1);
    // a note he took back with its tick was left out of what went
    const hasNotes = (said: readonly Reply[]) =>
      notesIn(said.filter(({ id }) => given.has(id) || givenBefore.has(id)))
        .length > 0;
    const now = standingOf(until);
    const before = standingOf(since);
    const replies = thread.replies.filter((reply) => given.has(reply.id));
    const { ready } = now;
    const choice = choiceOf(now, hasNotes(until));
    const words = answerWords(choice, hasNotes(until), ready);
    const isTakenBack =
      before.ready || replies.some((reply) => reply.kind === 'reopen');
    const isAnew =
      (choice && choice !== choiceOf(before, hasNotes(since))) ||
      replies.some(
        (reply) => reply.kind === 'answer' && reply.note !== '' && !reply.ready,
      );
    const taken = isAnew
      ? `taken back, now ${ words }`
      : 'taken back, open again';
    const standing = !ready && isTakenBack ? taken : words;

    const notes = replies.flatMap((reply) => describeNote(log, thread, reply));
    // it was a note alone, and he took it away before anybody read it
    if (ready && !choice && notes.length === 0) return [];

    const lastId = thread.replies[ last ]?.id;
    const version = versionsOf(log, thread.decision).find(
      ({ reply }) => reply.id === lastId,
    );
    const name = `${ decisionNameOf(thread.decision) }@${ version?.version }`;

    return {
      name,
      ready,
      text: [ `  ${ name }: ${ standing } — ${ questionOf(thread) }`, ...notes ].join(
        '\n',
      ),
    };
  });
  const head = `round ${ parts[ 0 ]?.round } handed over (${ parts[ 0 ]?.by })`;
  if (answers.length === 0)
    return [
      `${ head }: ${ given.size > 0 ? 'he took its words back since' : 'comments alone' }`,
    ];
  const count = answers.filter(({ ready }) => ready).length;
  const open = answers.length - count;

  return [
    `${ head }: ${ count } ${ count === 1 ? 'answer' : 'answers' }${ open > 0 ? `, ${ open } still open` : '' }`,
    ...answers.map(({ text }) => text),
    ...(count > 0
      ? [
          `  once a screen shows them: bun run vellum mark ${ shellWord(designDir) } ${ answers
            .filter(({ ready }) => ready)
            .map(({ name }) => shellWord(name))
            .join(' ') } applied VERSION`,
        ]
      : []),
  ];
};

/** a note as the designer reads it: a changed one by that name, with the words it knew it by */
const describeNote = (log: Log, thread: Thread, reply: Reply) => {
  if (reply.kind !== 'answer') return [];
  const { note, over = [] } = reply;
  const before = thread.replies
    .flatMap((one) =>
      one.kind === 'answer' && over.includes(one.id)
        ? [ `«${ startOf(one.note) }»` ]
        : [],
    )
    .join(', ');
  if (note === '')
    return before === '' ? [] : [ `    note taken away: ${ before }` ];

  return [
    `    note${ before && `, changed, before it was ${ before }` }: ${ indent(note, 10) }`,
    ...(isChangedSince(log, thread, reply)
      ? [
          '    he changed or took away this note since: a later handover says how',
        ]
      : []),
  ];
};

const startOf = (note: string) => {
  const line = note.replaceAll(/\s+/gu, ' ');

  return line.length > 60 ? `${ line.slice(0, 59) }…` : line;
};

/** the designer was given other words in its place */
const isChangedSince = (log: Log, thread: Thread, { id }: Reply) =>
  thread.replies.some(
    (reply) =>
      reply.kind === 'answer' &&
      reply.over?.includes(id) &&
      log.sentReplies.has(reply.id),
  );

/** two lists lie in one design */
export const describeLeftFile = ({ leftFile }: Partial<DesignView>) =>
  leftFile === undefined
    ? []
    : [
        `${ leftFile } is not read, there is a newer list beside it: move what is only in it over, then move it away`,
      ];

/** the decisions with no pin on their screen: the answers no handover can take, and the open ones dima cannot answer */
export const describePinless = (
  {
    decisions = [],
    screens = [],
    comments = [],
    round = 0,
    stuck = [],
  }: Partial<DesignView>,
  withOpen: boolean,
) => {
  const place = (decision: DecisionView) => {
    const { screen } = decision;
    const name = decisionNameOf(decision.id);
    const said = answeredIn(decision, { comments, round })
      .map((number) => `, he answered in #${ number }`)
      .join('');

    return screens.some(({ file }) => file === screen)
      ? `${ name } (no pin on ${ screen }${ said })`
      : `${ name } (the screen ${ screen } is gone${ said })`;
  };
  const answered = decisions.filter(({ id }) => stuck.includes(id));
  const open = withOpen
    ? decisions.filter(({ isMoved, state }) => isMoved && state === 'open')
    : [];

  return [
    ...(answered.length > 0
      ? [
          `stuck, dima's answer cannot be handed over: ${ answered.map(place).join(', ') } — put id="${ decisionNameOf(answered[ 0 ]?.id ?? '') }" back on its element, and it goes with his next send`,
        ]
      : []),
    ...(open.length > 0
      ? [
          `open, and dima cannot answer: ${ open.map(place).join(', ') } — it needs its id back on an element`,
        ]
      : []),
  ];
};

/** a design's folder can hold a space, and the line is run as it stands */
export const shellWord = (text: string) =>
  /^[\w./@-]+$/u.test(text)
    ? text
    : `'${ text.replaceAll("'", String.raw`'\''`) }'`;

/** the threads a question to the log picks out; every given filter must hold */
export const findThreads = (log: Log, filter: RepliesFilter) =>
  log.threads.filter((thread) => {
    if (
      filter.decision &&
      !filter.decision.some((said) => isDecisionSaid(thread.decision, said))
    )
      return false;
    if (
      filter.round !== undefined &&
      !thread.replies.some((reply) => reply.round === filter.round)
    )
      return false;
    if (filter.unread && !filter.unread.has(thread)) return false;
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

/** one decision as a short block: where it stands, then every version, newest first */
export const describeThread = (log: Log, thread: Thread) => {
  const state = stateOf(log, thread);
  const standing =
    state === 'applied' ? `applied in ${ thread.applied?.in }` : state;

  return [
    `${ decisionNameOf(thread.decision) }, round ${ thread.round }, ${ standing } — ${ questionOf(thread) }`,
    ...thread.replies
      .map((reply, index) => ({
        hasNotes: notesIn(thread.replies.slice(0, index + 1)).length > 0,
        isTicked: isTickedIn(thread, index),
        reply,
      }))
      .toReversed()
      .map(
        ({ hasNotes, isTicked, reply }) =>
          `  ${ clockOf(reply.at) }  ${ describeReply(reply, hasNotes, isTicked) }`,
      ),
  ].join('\n');
};

/** ticked as he said it, or later with nothing said anew: the words of a note stand on this line alone, and a pick beside them has to be the one he ticked */
const isTickedIn = ({ replies }: Thread, index: number) =>
  replies.some((_reply, at) => {
    if (at < index) return false;
    const until = replies.slice(0, at + 1);
    const { pick, ready, youDecide } = standingOf(until);
    if (!ready || at === index) return ready;
    const said = replies[ index ];
    if (
      said?.kind !== 'answer' ||
      !notesIn(until).some(({ id }) => id === said.id)
    )
      return false;
    const isNoteAlone = said.pick === null && !said.youDecide;

    return (
      isNoteAlone ||
      (said.pick === pick && Boolean(said.youDecide) === Boolean(youDecide))
    );
  });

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

/** what he said, and that he did not tick it: then it is no answer yet */
const answerWords = (
  choice: string | undefined,
  hasNote: boolean,
  ready: boolean,
) =>
  ready
    ? (choice ?? 'answered')
    : `${ choice ?? (hasNote ? 'a note' : 'no pick') }, not ticked`;

const describeReply = (reply: Reply, hasNotes: boolean, isTicked: boolean) => {
  if (reply.kind === 'reopen') return 'reopened';
  const note = (() => {
    if (reply.note === '') return isEdit(reply) ? 'his note taken away' : '';

    return `${ isEdit(reply) ? 'note, changed' : 'note' }: ${ indent(reply.note, 20) }`;
  })();
  const choice = choiceOf(reply, hasNotes);
  if (!choice && isTicked)
    return note || 'ticked, with words he changed before you had them';

  return `${ answerWords(choice, reply.note !== '', isTicked) }${ note && ` + ${ note }` }`;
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
  decision: readonly string[] | undefined;
  round:    number | undefined;
  search:   string | undefined;
  /** only these: what nobody was given yet */
  unread?:  ReadonlySet<Thread> | undefined;
}

export const warnBroken = (places: readonly string[]) => {
  if (places.length > 0)
    console.error(`vellum: ${ places.join(', ') } cannot be read and is skipped`);
};
