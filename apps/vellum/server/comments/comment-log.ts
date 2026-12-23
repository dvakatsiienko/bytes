import { z } from 'zod';

import { commentWrite, wordsOfMark } from '../../wire/index.ts';
import type {
  CanvasArrival,
  CommentView,
  CommentWord,
  CommentWrite,
} from '../../wire/index.ts';

/**
 * Comments as plain functions: a line for everything said or done, in the order
 * it came, folded into where each comment stands, and the rules of who may do
 * what. Lines are only ever added. No disk and no clock in here.
 */

const by = { at: z.string(), author: z.string(), id: z.string() };
const some = z.array(z.number().int().positive());

const [ open, ...others ] = commentWrite.options;
const said = z.discriminatedUnion('kind', [
  /** the server gives the number, and never the same one again */
  open.extend({ ...by, comment: z.number().int().positive() }),
  others[ 0 ].extend(by),
  others[ 1 ].extend(by),
  others[ 2 ].extend(by),
  others[ 3 ].extend(by),
  others[ 4 ].extend(by),
  others[ 5 ].extend(by),
  others[ 6 ].extend(by),
]);
export const commentLine = z.discriminatedUnion('kind', [
  ...said.options,
  /** an agent took these on */
  z.object({ ...by, comments: some, kind: z.literal('claim') }),
  /** an agent was given these to read, whole */
  z.object({
    ...by,
    comments: some,
    kind:     z.literal('read'),
    /** as they were handed over: dima said more since, and the agent has that still to read */
    stale:    z.literal(true).optional(),
  }),
  /** a link that leads to these went out */
  z.object({ ...by, comments: some, kind: z.literal('linked') }),
  /** an agent's `wait` on a canvas printed that handover */
  z.object({ ...by, handover: z.string(), kind: z.literal('printed') }),
  /** dima handed over all he had said on `comments`; `done` are the ones other agents resolved since the last handover */
  z.object({
    ...by,
    comments: some,
    done:     some,
    handover: z.string(),
    kind:     z.literal('sent'),
  }),
]);

export const foldComments = (lines: readonly CommentLine[]): Comments => {
  const comments: Comments = new Map();

  for (const line of lines) addLine(comments, line);

  return comments;
};

/** one more line; it changes the comments it is about */
export const addLine = (comments: Comments, line: CommentLine) => {
  if (line.kind === 'printed') return;
  if (line.kind === 'open') {
    comments.set(line.comment, {
      address:    line.address,
      ask:        line.ask,
      asks:       line.asks && { is: 'open', pick: line.asks.pick },
      board:      line.board,
      claim:      undefined,
      drawing:    line.drawing ?? 0,
      isDoneNews: false,
      isNew:      false,
      behind:     new Set(),
      isUnlinked: line.author === DESIGNER,
      isUnsent:   line.author === DIMA,
      isMarkTold: false,
      isReopened: false,
      isOwed:     false,
      number:     line.comment,
      readAt:     undefined,
      readers:    new Set(line.author === DIMA ? [] : [ line.author ]),
      spot:       line.spot,
      state:      'open',
      words:      [
        {
          ...wordOf(line, 'open', line.text, line.pictures),
          ...(line.asks?.pick === undefined ? {} : { pick: line.asks.pick }),
        },
      ],
    });

    return;
  }
  if (line.kind === 'sent')
    for (const number of line.done) {
      const comment = comments.get(number);
      if (comment) comment.isDoneNews = false;
    }
  const about = 'comments' in line ? line.comments : [ line.comment ];

  for (const number of about) {
    const comment = comments.get(number);
    if (comment) change(comment, line);
  }
};

const change = (
  comment: Comment,
  line: Exclude<CommentLine, OpenLine | PrintedLine>,
) => {
  const isDima = line.author === DIMA;
  // an agent that read it before has something new to read
  const dimaSpoke = () => {
    comment.isDoneNews = false;
    comment.isUnlinked = false;
    comment.isOwed =
      (comment.isUnsent && comment.isOwed) ||
      comment.words.findLast(({ by }) => by !== DIMA)?.by === DESIGNER;
    comment.isUnsent = true;
    comment.behind = new Set(comment.readers);
    comment.readAt = undefined;
  };

  // his word was heard, so nothing is left to send until he speaks again; his answer to
  // the designer is the designer's to hear, whoever speaks after it
  const heardBy = (author: string) => {
    if (author === DESIGNER || !comment.isOwed) comment.isUnsent = false;
  };

  switch (line.kind) {
    case 'reword': {
      const [ first ] = comment.words;
      if (first) {
        first.text = line.text;
        if (line.pictures) first.pictures = line.pictures;
      }
      break;
    }
    case 'reply':
      if (isDima && comment.asks) {
        comment.isNew = false;
        markAs(comment, comment.asks, line, dimaSpoke);
        break;
      }
      comment.words.push({
        ...wordOf(line, 'reply', line.text, line.pictures),
        ...(line.asks?.pick === undefined ? {} : { pick: line.asks.pick }),
      });
      // its next round: what he said to the one before is no answer to this one
      if (comment.asks) {
        comment.asks = { is: 'open', pick: line.asks?.pick };
        comment.isMarkTold = false;
        comment.isReopened = false;
        comment.unmarked = undefined;
      }
      if (isDima) {
        comment.state = 'open';
        comment.isNew = false;
        dimaSpoke();
      } else {
        // another agent's word after it leaves the designer's question as untold as it was
        if (line.author === DESIGNER) comment.isUnlinked = true;
        comment.claim = undefined;
        heardBy(line.author);
        comment.isDoneNews =
          !comment.isUnsent &&
          line.author !== DESIGNER &&
          (comment.isDoneNews || comment.words.at(-2)?.by === DIMA);
      }
      break;
    case 'resolve':
      if (comment.asks) comment.asks = { ...comment.asks, is: 'open' };
      comment.isMarkTold = false;
      comment.isReopened = false;
      comment.unmarked = undefined;
      comment.words.push(wordOf(line, 'resolve', line.text, line.pictures));
      comment.state = 'resolved';
      comment.isNew = !isDima;
      comment.claim = undefined;
      heardBy(line.author);
      comment.isDoneNews = !(
        comment.isUnsent ||
        isDima ||
        line.author === DESIGNER
      );
      if (isDima) dimaSpoke();
      break;
    case 'reopen':
      comment.words.push(wordOf(line, 'reopen', ''));
      comment.isDoneNews = false;
      comment.isReopened = isDima;
      comment.state = 'open';
      comment.isNew = false;
      if (isDima) dimaSpoke();
      break;
    case 'remove':
      comment.before = standOf(comment);
      comment.state = 'taken back';
      comment.claim = undefined;
      dimaSpoke();
      // nobody saw it, so there is nothing to tell
      comment.isUnsent = comment.readers.size > 0;
      break;
    case 'restore':
      comment.state =
        comment.words.at(-1)?.kind === 'resolve' ? 'resolved' : 'open';
      // nobody heard that it was gone, so nothing happened; else it is told anew
      if (comment.before) Object.assign(comment, comment.before);
      else dimaSpoke();
      comment.before = undefined;
      break;
    case 'looked':
      comment.isNew = false;
      break;
    case 'claim':
      comment.claim = { at: line.at, by: line.author };
      break;
    case 'read':
      comment.before = undefined;
      comment.unmarked = undefined;
      if (!line.stale) comment.isMarkTold = isMarked(comment);
      comment.readers.add(line.author);
      if (line.stale) comment.behind.add(line.author);
      else {
        comment.behind.delete(line.author);
        comment.readAt = line.at;
      }
      // told already, by an earlier handover or a list: nothing is left to send. a canvas has no
      // designer, so there it is all who had read it
      if (
        comment.state === 'taken back' &&
        !line.stale &&
        (line.author === DESIGNER || comment.behind.size === 0)
      )
        comment.isUnsent = false;
      break;
    case 'sent':
      comment.before = undefined;
      comment.unmarked = undefined;
      comment.isMarkTold = isMarked(comment);
      comment.isUnsent = false;
      break;
    case 'linked':
      comment.isUnlinked = false;
      break;
    default:
      line satisfies never;
  }
};

/**
 * His word on a comment that asks. Only a tick or a replay is an answer: words
 * alone wait beside the question, and take the mark off, since they change what
 * he said. A mark that no agent was told of leaves no trace once it is off.
 */
const markAs = (
  comment: Comment,
  { pick }: Asks,
  line: Extract<CommentLine, { kind: 'reply' }>,
  dimaSpoke: () => void,
) => {
  const { mark = 'off' } = line;
  const isBare =
    line.mark !== undefined &&
    line.text === wordsOfMark(mark, pick) &&
    !line.pictures?.length;
  const hasNewWords = comment.unmarked && unmark(comment, comment.unmarked);
  const is = MARKED[ mark ];
  // what an agent settled and he says is not is an agent's to take up, ticked or not
  if (comment.state === 'resolved') comment.isReopened = true;
  comment.state = 'open';
  if (isBare && comment.asks?.is === is && (is === 'open' || !hasNewWords))
    return;

  // what he had said before and nobody sent still goes
  const wasUnsent = comment.isUnsent || comment.isReopened;
  comment.unmarked = {
    is:    comment.asks?.is ?? 'open',
    stand: standOf(comment),
  };
  const isTakenBack = is === 'open' && isMarked(comment);
  // his words on this question, said before or with a tick he took back
  const hasSaid = comment.words
    .slice(comment.words.findLastIndex(({ by }) => by !== DIMA) + 1)
    .some(({ pictures, text }) => text !== '' || pictures?.length);
  comment.words.push({
    ...wordOf(line, 'reply', isBare ? '' : line.text, line.pictures),
    ...(is !== 'open' || isTakenBack ? { mark } : {}),
    ...(is === 'ticked' && pick === undefined && (!isBare || hasSaid)
      ? { isAnswer: true }
      : {}),
  });
  comment.asks = { is, pick };
  dimaSpoke();
  comment.isUnsent = is !== 'open' || comment.isMarkTold || wasUnsent;
};

/** back to before his last mark; the words he said with it stay, and then it is true */
const unmark = (
  comment: Comment,
  { is, stand }: NonNullable<Comment[ 'unmarked' ]>,
) => {
  const { behind, readAt } = comment;
  const last = comment.words.at(-1);
  const hasWords = last !== undefined && last.text !== '';
  Object.assign(comment, stand);
  if (hasWords) {
    delete last.mark;
    delete last.isAnswer;
    comment.behind = behind;
    comment.readAt = readAt;
    // on one he opened again his words are told with no tick too
    comment.isUnsent ||= comment.isReopened;
  } else comment.words.pop();
  comment.asks = { ...comment.asks, is };
  comment.unmarked = undefined;

  return hasWords;
};

const isMarked = ({ asks }: Comment) =>
  asks !== undefined && asks.is !== 'open';

const MARKED = { off: 'open', replay: 'replay', tick: 'ticked' } as const;

const standOf = (comment: Comment) => ({
  behind:     comment.behind,
  claim:      comment.claim,
  isDoneNews: comment.isDoneNews,
  isMarkTold: comment.isMarkTold,
  isOwed:     comment.isOwed,
  isUnlinked: comment.isUnlinked,
  isUnsent:   comment.isUnsent,
  readAt:     comment.readAt,
});

const wordOf = (
  line: { at: string; author: string },
  kind: CommentWord[ 'kind' ],
  text: string,
  pictures?: readonly string[],
): CommentWord => ({
  at: line.at,
  by: line.author,
  kind,
  ...(pictures?.length ? { pictures } : {}),
  text,
});

/** whose word a comment waits for; the list, the batch and the handover all ask here */
export const turnOf = (comment: Comment): CommentView[ 'turn' ] => {
  const { asks, state, words } = comment;
  if (state !== 'open') return 'nobody';
  const last = words.at(-1);
  // words of his beside a question are no answer until he marks it
  if (asks && !comment.isReopened && last?.kind !== 'reopen')
    return isMarked(comment) ? 'agent' : 'dima';

  return last?.by === DIMA || last?.kind === 'reopen' ? 'agent' : 'dima';
};

/** the agent dima's last word answers; a reopen answers nobody, and one that resolved it asked nothing */
export const askerOf = (comment: Comment) => {
  const last = comment.words.at(-1);
  // a tick he took back is that agent's to hear, though it is his turn again
  const isTold =
    turnOf(comment) === 'agent' ||
    (comment.asks !== undefined && comment.isUnsent);
  if (!isTold || last?.by !== DIMA || last.kind !== 'reply') return undefined;
  const asked = comment.words.findLast(({ by }) => by !== DIMA);

  return asked?.kind === 'open' || asked?.kind === 'reply'
    ? asked.by
    : undefined;
};

/** the claim that still holds; one with no word after it lapses */
export const claimOf = ({ claim }: Comment, now: number) => {
  const until = claim ? Date.parse(claim.at) + CLAIM_MS : 0;

  return claim && until > now
    ? { by: claim.by, until: new Date(until).toISOString() }
    : undefined;
};

/** why this write can't be; undefined when it can */
export const refusalOf = (
  comment: Comment,
  write: Exclude<CommentWrite, { kind: 'open' }>,
  author: string,
  now: number,
): string | undefined => {
  if (comment.state === 'taken back')
    return author === DIMA && write.kind === 'restore'
      ? undefined
      : 'dima took it back';

  return author === DIMA
    ? refusalOfDima(comment, write)
    : refusalOfAgent(comment, write, author, now);
};

const refusalOfDima = (
  comment: Comment,
  write: Exclude<CommentWrite, { kind: 'open' }>,
) => {
  const { kind } = write;
  const isResolved = comment.state === 'resolved';
  if (hasMoreThan(comment, write)) {
    const last = comment.words.findLast((word) => word.by !== DIMA);

    return `${ last?.by } ${ last?.kind === 'resolve' ? 'resolved it' : 'said more' } since`;
  }
  if (write.kind === 'reply' && write.mark !== undefined) {
    if (!comment.asks) return 'it asks nothing';
    if (write.saw === undefined)
      return 'it does not say which question it answers';
    if (isResolved) return 'it is resolved already';
  }
  if (kind === 'resolve' && isResolved) return 'it is resolved already';
  if (kind === 'reopen' && !isResolved) return 'it is open already';
  if (kind === 'restore') return 'it is there already';
  if (kind === 'reword' && !canReword(comment))
    return comment.words[ 0 ]?.by === DIMA
      ? 'an agent has read it, so say the rest in a reply'
      : 'an agent wrote it';
  if (kind === 'remove' && !canRemove(comment))
    return comment.words[ 0 ]?.by === DIMA
      ? 'an agent answered it, so resolve it instead'
      : 'an agent wrote it, so resolve it instead';

  return undefined;
};

/** an agent spoke after what he saw as he pressed */
const hasMoreThan = ({ words }: Comment, write: CommentWrite) =>
  'saw' in write &&
  write.saw !== undefined &&
  words.filter((word) => word.by !== DIMA).length > write.saw;

const refusalOfAgent = (
  comment: Comment,
  write: Exclude<CommentWrite, { kind: 'open' }>,
  author: string,
  now: number,
) => {
  const { kind } = write;
  if (kind === 'reply' && write.mark !== undefined) return 'only dima ticks';
  if (kind === 'reply' && write.asks && !comment.asks)
    return 'it was not opened with --ask, so it takes no pick';
  if (
    kind === 'reword' ||
    kind === 'remove' ||
    kind === 'restore' ||
    kind === 'looked'
  )
    return 'only dima does that';
  if (comment.behind.has(author))
    return 'dima said more since you read it, so read it again first';
  const isDimaIn = comment.words.some((word) => word.by === DIMA);
  if (isDimaIn && !comment.readers.has(author)) return 'read it first';
  if (kind === 'reopen')
    return comment.state === 'open' ? 'it is open already' : undefined;
  if (comment.state === 'resolved')
    return `${ comment.words.at(-1)?.by } resolved it`;
  const claim = claimOf(comment, now);
  if (claim && claim.by !== author) return `${ claim.by } is on it`;
  // a next round would wipe his answer before the one that asked has it
  const asker = isMarked(comment) ? askerOf(comment) : undefined;
  if (
    kind === 'reply' &&
    asker !== undefined &&
    asker !== author &&
    comment.behind.has(asker)
  )
    return `dima answered ${ asker }, who has not read it yet: resolve it if it is done, or leave it to ${ asker }`;
  const last = comment.words.at(-1);

  return last?.kind === 'reply' && last.by !== DIMA && last.by !== author
    ? `${ last.by } answered it already`
    : undefined;
};

/** the number of the next comment: above every one a line names, and past the lines nobody can read, which may have held one */
export const nextNumber = (lines: readonly CommentLine[], broken: number) => {
  const opened = lines.filter(({ kind }) => kind === 'open').length;
  const named = lines.flatMap((line) =>
    'comments' in line
      ? line.comments
      : 'comment' in line
        ? [ line.comment ]
        : [],
  );

  return 1 + named.reduce((a, b) => Math.max(a, b), opened + broken);
};

/** a write tried again: its id, and all it says; he may have let go of its pictures since, and it landed with them */
export const isSameWrite = (
  line: CommentLine,
  write: CommentWrite,
  author: string,
) =>
  line.author === author &&
  line.kind === write.kind &&
  (line.kind === 'open' ||
    !('comment' in write) ||
    !('comment' in line) ||
    line.comment === write.comment) &&
  (!('text' in line) || !('text' in write) || line.text === write.text);

export const picturesIn = (said: object) =>
  'pictures' in said ? ((said.pictures as string[] | undefined) ?? []) : [];

/** the same words again from the same hand, sent under a new id: said already */
export const isSaid = (
  comment: Comment,
  write: CommentWrite,
  author: string,
) => {
  const last = comment.words.at(-1);

  // resolved anew since he looked: that one is still news
  if (write.kind === 'looked')
    return !comment.isNew || hasMoreThan(comment, write);

  return (
    last !== undefined &&
    last.kind === write.kind &&
    last.by === author &&
    last.by !== DIMA &&
    last.text === ('text' in write ? write.text : '') &&
    // the same question with another pick is a new round
    !('asks' in write && write.asks?.pick !== last.pick)
  );
};

const canReword = ({ readers, state, words }: Comment) =>
  state !== 'taken back' && words[ 0 ]?.by === DIMA && readers.size === 0;

const canRemove = ({ state, words }: Comment) =>
  state !== 'taken back' && words.every((word) => word.by === DIMA);

/** the designer waits for his word on it, and no link told him so */
export const isUnlinked = (comment: Comment) =>
  comment.isUnlinked && turnOf(comment) === 'dima';

/** the ones of a handover that stand so, and who said the last word on each */
export const doneBy = (done: readonly Comment[], state: Comment[ 'state' ]) =>
  done
    .filter((comment) => comment.state === state)
    .map(({ number, words }) => ({
      by:      words.at(-1)?.by ?? '',
      comment: number,
    }));

export const viewOf = (
  comment: Comment,
  now: number,
): Omit<CommentView, 'place'> => ({
  address:    comment.address,
  ask:        comment.ask,
  ...(comment.asks ? { asks: comment.asks } : {}),
  asker:      askerOf(comment),
  board:      comment.board,
  canRemove:  canRemove(comment),
  canReword:  canReword(comment),
  claim:      claimOf(comment, now),
  isNew:      comment.isNew,
  isOwed:     comment.isUnsent && comment.isOwed,
  isUnlinked: isUnlinked(comment),
  isUnsent:   comment.isUnsent,
  number:     comment.number,
  readBy:     [ ...comment.readers ].filter((one) => !comment.behind.has(one)),
  spot:       comment.spot,
  state:      comment.state,
  turn:       turnOf(comment),
  words:      comment.words,
});

/** no agent has read his last word, however it could have: a list, a claim or a `wait` */
const isUnread = (comment: Comment) => {
  const { asks, behind, isUnsent, readers, state, words } = comment;
  // words beside a question that he has not ticked wait for him, not for an agent
  if (
    asks &&
    !isUnsent &&
    turnOf(comment) === 'dima' &&
    words.at(-1)?.mark !== 'off'
  )
    return false;

  return (
    readers.size === behind.size && (state !== 'taken back' || readers.size > 0)
  );
};

/** did what he said arrive, by what was read and not by who was called */
export const arrivalOf = (
  comments: readonly Comment[],
  calledAt: string | undefined,
): CanvasArrival | undefined => {
  const unread = comments.filter(isUnread);
  const fresh = unread.filter(({ isUnsent }) => isUnsent).length;
  if (fresh > 0) return { comments: fresh, is: 'new' };
  if (unread.length > 0 && calledAt !== undefined)
    return { at: calledAt, is: 'called' };
  const readAt = comments
    .flatMap((comment) => comment.readAt ?? [])
    .toSorted()
    .at(-1);

  return readAt === undefined ? undefined : { at: readAt, is: 'read' };
};

export const DIMA = 'dima';
/** the agent a handover goes to */
export const DESIGNER = 'designer';
const CLAIM_MS = 10 * 60_000;

export type CommentLine = z.infer<typeof commentLine>;
type PrintedLine = Extract<CommentLine, { kind: 'printed' }>;
type OpenLine = Extract<CommentLine, { kind: 'open' }>;

export type Comments = Map<number, Comment>;

type Asks = NonNullable<CommentView[ 'asks' ]>;

export interface Comment {
  address:    CommentView[ 'address' ];
  ask:        CommentView[ 'ask' ];
  asks:       Asks | undefined;
  /** he took it back and no agent was told yet: how it stood until then */
  before?:    ReturnType<typeof standOf> | undefined;
  /** how it stood before his last mark or words, while no agent was told of them */
  unmarked?:  { is: Asks[ 'is' ]; stand: ReturnType<typeof standOf> } | undefined;
  /** an agent was told that he ticked it or wants another round, so taking that back is news too */
  isMarkTold: boolean;
  /** he opened it again after it was resolved: it waits for an agent whatever he ticks */
  isReopened: boolean;
  board:      string;
  claim:      { at: string; by: string } | undefined;
  /** which of the drawings that had the canvas's name it was said on */
  drawing:    number;
  /** another agent answered or resolved it, and the designer has not been told */
  isDoneNews: boolean;
  isNew:      boolean;
  /** the agents that read it before dima's last word */
  behind:     Set<string>;
  /** the designer said the last word, and no link told of it */
  isUnlinked: boolean;
  /** what he said and nobody sent answers the designer, so no other agent's word stands for it */
  isOwed:     boolean;
  isUnsent:   boolean;
  number:     number;
  /** when an agent last read all he had said; none while his last word is unread */
  readAt:     string | undefined;
  /** the agents that were ever given it */
  readers:    Set<string>;
  spot:       CommentView[ 'spot' ];
  state:      CommentView[ 'state' ];
  words:      CommentWord[];
}
