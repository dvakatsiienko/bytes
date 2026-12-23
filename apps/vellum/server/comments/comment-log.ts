import { z } from 'zod';

import { commentWrite } from '../../wire/index.ts';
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
      board:      line.board,
      claim:      undefined,
      drawing:    line.drawing ?? 0,
      isDoneNews: false,
      isNew:      false,
      behind:     new Set(),
      isUnlinked: line.author === DESIGNER,
      isUnsent:   line.author === DIMA,
      isOwed:     false,
      number:     line.comment,
      readAt:     undefined,
      readers:    new Set(line.author === DIMA ? [] : [ line.author ]),
      spot:       line.spot,
      state:      'open',
      words:      [ wordOf(line, 'open', line.text, line.pictures) ],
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
      comment.words.push(wordOf(line, 'reply', line.text, line.pictures));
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
      comment.state = 'open';
      comment.isNew = false;
      if (isDima) dimaSpoke();
      break;
    case 'remove':
      comment.before = {
        behind:     comment.behind,
        claim:      comment.claim,
        isDoneNews: comment.isDoneNews,
        isOwed:     comment.isOwed,
        isUnlinked: comment.isUnlinked,
        isUnsent:   comment.isUnsent,
        readAt:     comment.readAt,
      };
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
      comment.isUnsent = false;
      break;
    case 'linked':
      comment.isUnlinked = false;
      break;
    default:
      line satisfies never;
  }
};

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
export const turnOf = ({ state, words }: Comment): CommentView[ 'turn' ] => {
  if (state !== 'open') return 'nobody';
  const last = words.at(-1);

  return last?.by === DIMA || last?.kind === 'reopen' ? 'agent' : 'dima';
};

/** the agent dima's last word answers; a reopen answers nobody, and one that resolved it asked nothing */
export const askerOf = (comment: Comment) => {
  const last = comment.words.at(-1);
  if (turnOf(comment) !== 'agent' || last?.by !== DIMA || last.kind !== 'reply')
    return undefined;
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
  { kind }: { kind: CommentWrite[ 'kind' ] },
  author: string,
  now: number,
) => {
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
    last.text === ('text' in write ? write.text : '')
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
const isUnread = ({ behind, readers, state }: Comment) =>
  readers.size === behind.size && (state !== 'taken back' || readers.size > 0);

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

export interface Comment {
  address: CommentView[ 'address' ];
  ask:     CommentView[ 'ask' ];
  /** he took it back and no agent was told yet: how it stood until then */
  before?:
    | Pick<
        Comment,
        | 'behind'
        | 'claim'
        | 'isDoneNews'
        | 'isOwed'
        | 'isUnlinked'
        | 'isUnsent'
        | 'readAt'
      >
    | undefined;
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
