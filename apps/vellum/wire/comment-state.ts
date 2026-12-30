import type { CommentLine } from './comment-lines.ts';
import { DESIGNER, DIMA } from './comment-lines.ts';
import { isForAsker, waitsForSend, wordsOfMark } from './comments.ts';
import type {
  CommentFold,
  CommentStand,
  CommentView,
  CommentWord,
  CommentWrite,
} from './comments.ts';

/**
 * What the lines of a comments' file mean, as plain functions: where each
 * comment stands, whose turn it is and who was told what. The server folds its
 * file by them, and the page lays a press that is still on its way over what the
 * server told, so both say the same.
 */

export const foldComments = (lines: readonly CommentLine[]): Comments => {
  const comments: Comments = new Map();

  for (const line of lines) addLine(comments, line);

  return comments;
};

/** one more line; it changes the comments it is about */
export const addLine = (comments: Comments, line: CommentLine) => {
  if (line.kind === 'printed') return;
  if (line.kind === 'open') {
    let number = line.comment;

    // two servers gave one number at the same moment: the later line gets one of its own
    for (
      let there = comments.get(number);
      there;
      there = comments.get(number)
    ) {
      if (there.opened === line.id) return;
      number += TWIN;
    }
    comments.set(number, {
      address:    line.address,
      decision:   line.decision,
      asks:       line.asks && { is: 'open', pick: line.asks.pick },
      screen:     line.screen,
      claim:      undefined,
      drawing:    line.drawing ?? 0,
      isDoneNews: false,
      isNew:      false,
      behind:     [],
      isUnlinked: line.author === DESIGNER,
      isUnsent:   line.author === DIMA,
      isMarkTold: false,
      unheardBy:  [],
      isReopened: false,
      isOwed:     false,
      near:       line.near,
      number,
      opened:     line.id,
      readAt:     undefined,
      readers:    line.author === DIMA ? [] : [ line.author ],
      said:       line.author === DIMA ? [ line.id ] : [],
      spot:       line.spot,
      state:      'open',
      twinOf:     number === line.comment ? undefined : line.comment,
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
      const comment = meantBy(comments, line, number);
      if (comment) comment.isDoneNews = false;
    }
  const about = 'comments' in line ? line.comments : [ line.comment ];

  for (const number of about) {
    const comment = meantBy(comments, line, number);
    if (comment) change(comment, line);
    else if ('comment' in line)
      sayUnsure(fitting(twinsOf(comments, number), line), line);
    else if (line.kind === 'read')
      for (const twin of twinsOf(comments, number))
        twin.maybeReaders = [ ...(twin.maybeReaders ?? []), line.author ];
  }
};

/** far above every number that is counted up, so no later comment takes it; only an older build counts on from one, so `twinOf` tells a twin and not its number */
export const TWIN = 100_000;

/** all that were given this number, oldest first */
const twinsOf = (comments: Comments, number: number) => {
  const twins: Comment[] = [];

  for (
    let one = comments.get(number);
    one;
    one = comments.get(one.number + TWIN)
  )
    if (one.number === number || one.twinOf === number) twins.push(one);

  return twins;
};

/** the ones the line can be about at all */
const fitting = (
  twins: readonly Comment[],
  { kind }: Extract<CommentLine, { comment: number }>,
) =>
  twins.filter(({ state }) =>
    kind === 'reopen'
      ? state === 'resolved'
      : (state === 'taken back') === (kind === 'restore'),
  );

/** the line as a writer puts it down that knows which of its numbers two comments have */
export const withTwins = (comments: Comments, line: CommentLine) => {
  if (line.kind === 'open' || line.kind === 'printed') return line;
  const about =
    'comment' in line
      ? [ line.comment ]
      : [ ...line.comments, ...('done' in line ? line.done : []) ];
  const twins = about.filter((number) => twinsOf(comments, number).length > 1);

  return twins.length > 0 ? { ...line, twins } : line;
};

/** the one comment a line is about; undefined when there is none, or when two have the number and nothing in the log tells which */
const meantBy = (comments: Comments, line: CommentLine, number: number) => {
  const twins = twinsOf(comments, number);
  if (twins.length < 2 || number >= TWIN || line.twins?.includes(number))
    return twins[ 0 ];
  // what was only read or sent is told again, before it is taken for heard
  if (!('comment' in line)) return undefined;
  const fit = fitting(twins, line);
  if (fit.length === 1) return fit[ 0 ];
  const seen = fit.filter(
    ({ maybeReaders = [], readers }) =>
      readers.includes(line.author) || maybeReaders.includes(line.author),
  );

  return seen.length === 1 ? seen[ 0 ] : undefined;
};

/** words for one of several, and nobody can tell which: they stand on each, with that said, and settle none */
const sayUnsure = (
  twins: readonly Comment[],
  line: Extract<CommentLine, { comment: number }>,
) => {
  for (const comment of twins) {
    if (line.kind === 'reopen' || line.kind === 'restore')
      change(comment, line);
    else if (line.kind !== 'open' && line.kind !== 'looked') {
      const kind =
        line.kind === 'resolve' || line.kind === 'remove' ? line.kind : 'reply';
      comment.words.push({
        ...('text' in line
          ? wordOf(line, kind, line.text, line.pictures)
          : wordOf(line, kind, '')),
        maybeOn: twins.flatMap(({ number }) =>
          number === comment.number ? [] : [ number ],
        ),
      });
      // an agent's word that may be the other's takes this one off nobody's hands
      if (line.author !== DIMA) continue;
      comment.claim = undefined;
      comment.state = 'open';
      comment.said.push(line.id);
      hearDima(comment);
    }
  }
};

/** he said more: an agent that read it before has something new to read */
const hearDima = (comment: Comment) => {
  comment.isDoneNews = false;
  comment.isUnlinked = false;
  comment.isOwed =
    (comment.isUnsent && comment.isOwed) || askedLast(comment)?.by === DESIGNER;
  comment.isUnsent = true;
  comment.behind = [ ...comment.readers ];
  comment.readAt = undefined;
};

const change = (
  comment: Comment,
  line: Exclude<CommentLine, OpenLine | PrintedLine>,
) => {
  const isDima = line.author === DIMA;
  if (isDima && 'comment' in line) comment.said.push(line.id);
  const dimaSpoke = () => hearDima(comment);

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
        comment.unheardBy = [];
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
      comment.unheardBy = [];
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
      comment.before = keptOf(comment);
      comment.state = 'taken back';
      comment.claim = undefined;
      dimaSpoke();
      // nobody saw it, so there is nothing to tell
      comment.isUnsent = comment.readers.length > 0;
      break;
    case 'restore':
      comment.state =
        comment.words.findLast(({ maybeOn }) => !maybeOn)?.kind === 'resolve'
          ? 'resolved'
          : 'open';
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
      // on a design the designer has it by its own look too, so a call has nothing to add
      if (
        comment.spot === undefined &&
        line.author === DESIGNER &&
        !line.stale
      ) {
        comment.unmarked = undefined;
        comment.isMarkTold = isMarked(comment);
        comment.unheardBy = unheardBy(comment).filter(
          (one) => one !== DESIGNER,
        );
        comment.isUnsent = comment.unheardBy.length > 0;
      }
      if (isTold(comment, line.author)) {
        comment.unmarked = undefined;
        if (!line.stale) {
          comment.isMarkTold = isMarked(comment);
          comment.unheardBy = unheardBy(comment).filter(
            (one) => one !== line.author,
          );
        }
        // all that heard of the tick know that he took it back; on a design the designer hears that by a send
        if (
          !line.stale &&
          comment.asks &&
          turnOf(comment) === 'dima' &&
          (comment.spot === undefined
            ? !(comment.isOwed || line.author === DESIGNER)
            : unheardBy(comment).length === 0)
        )
          comment.isUnsent = false;
      }
      comment.readers = [ ...new Set([ ...comment.readers, line.author ]) ];
      comment.behind = comment.behind.filter((one) => one !== line.author);
      if (line.stale) comment.behind.push(line.author);
      else comment.readAt = line.at;
      // told already, by an earlier handover or a list: nothing is left to send. a blueprint has no
      // designer, so there it is all who had read it
      if (
        comment.state === 'taken back' &&
        !line.stale &&
        (line.author === DESIGNER || comment.behind.length === 0)
      )
        comment.isUnsent = false;
      break;
    case 'sent':
      comment.before = undefined;
      comment.unmarked = undefined;
      comment.isMarkTold = isMarked(comment);
      comment.unheardBy = [];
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
    stand: keptOf(comment),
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
  if (isTakenBack && comment.isMarkTold)
    comment.unheardBy = [
      ...new Set([
        ...unheardBy(comment),
        ...comment.readers.filter((one) => !comment.behind.includes(one)),
      ]),
    ];
  dimaSpoke();
  comment.isUnsent = is !== 'open' || comment.isMarkTold || wasUnsent;
};

/** back to before his last mark; the words he said with it stay, and then it is true */
const unmark = (
  comment: Comment,
  { is, stand }: NonNullable<Comment[ 'unmarked' ]>,
) => {
  const { behind, claim, readAt } = comment;
  // it is no news to them, but one that saw the mark may not act on it any more
  const saw = comment.readers.filter((one) => !behind.includes(one));
  const last = comment.words.at(-1);
  const hasWords = last !== undefined && last.text !== '';
  Object.assign(comment, stand, { claim });
  if (hasWords) {
    delete last.mark;
    delete last.isAnswer;
    comment.behind = behind;
    comment.readAt = readAt;
    // on one he opened again his words are told with no tick too, and beside an answer that went out they are new
    comment.isUnsent ||= comment.isReopened || is !== 'open';
  } else comment.words.pop();
  comment.behind = [ ...new Set([ ...comment.behind, ...saw ]) ];
  comment.asks = { ...comment.asks, is };
  comment.unmarked = undefined;

  return hasWords;
};

/** a server from before this page tells of none */
const unheardBy = (comment: Comment) => comment.unheardBy ?? [];

export const isMarked = ({ asks }: Comment) =>
  asks !== undefined && asks.is !== 'open';

const MARKED = {
  off:    'open',
  replay: 'replay',
  tick:   'ticked',
} as const;

const keptOf = (comment: Comment) => ({
  behind:     comment.behind,
  claim:      comment.claim,
  isDoneNews: comment.isDoneNews,
  isMarkTold: comment.isMarkTold,
  isOwed:     comment.isOwed,
  isUnlinked: comment.isUnlinked,
  isUnsent:   comment.isUnsent,
  readAt:     comment.readAt,
  unheardBy:  comment.unheardBy,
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
  const last = lastSure(words);
  // words of his beside a question are no answer until he marks it
  if (asks && !comment.isReopened && last?.kind !== 'reopen')
    return isMarked(comment) ? 'agent' : 'dima';

  return last?.by === DIMA || last?.kind === 'reopen' ? 'agent' : 'dima';
};

/** an agent's word that may be another comment's changes nobody's turn */
const lastSure = (words: readonly CommentWord[]) =>
  words.findLast(({ by, maybeOn }) => by === DIMA || !maybeOn);
const askedLast = ({ words }: Pick<Comment, 'words'>) =>
  words.findLast(({ by, maybeOn }) => by !== DIMA && !maybeOn);

/** whose question stands there now */
const askedBy = (comment: Pick<Comment, 'words'>) => {
  const asked = askedLast(comment);

  return asked?.kind === 'open' || asked?.kind === 'reply'
    ? asked.by
    : undefined;
};

/** a look tells of his tick only the one that asked; the designer hears by a send. On a blueprint nobody sends, and any agent may act on it */
const isTold = (comment: Comment, reader: string) =>
  comment.spot !== undefined || reader === askedBy(comment);

/** the agent dima's last word answers; a reopen answers nobody, and one that resolved it asked nothing */
export const askerOf = (comment: Comment) => {
  const last = lastSure(comment.words);
  // a tick he took back is that agent's to hear, though it is his turn again
  const isTold =
    turnOf(comment) === 'agent' ||
    (comment.asks !== undefined && comment.isUnsent);
  if (!isTold || last?.by !== DIMA || last.kind !== 'reply') return undefined;

  return askedBy(comment);
};

/** the claim that still holds; one with no word after it lapses */
export const claimOf = ({ claim }: Comment, now: number) => {
  const until = claim ? Date.parse(claim.at) + CLAIM_MS : 0;

  return claim && until > now
    ? { by: claim.by, until: new Date(until).toISOString() }
    : undefined;
};

/** why his write can't be; undefined when it can. The page asks too: what the server will refuse changes nothing there */
export const refusalOfDima = (
  comment: Comment,
  write: Exclude<CommentWrite, { kind: 'open' }>,
) => {
  const { kind } = write;
  if (comment.state === 'taken back')
    return kind === 'restore' ? undefined : 'dima took it back';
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
export const hasMoreThan = ({ words }: Comment, write: CommentWrite) =>
  'saw' in write &&
  write.saw !== undefined &&
  words.filter((word) => word.by !== DIMA).length > write.saw;

const canReword = ({ readers, state, words }: Comment) =>
  state !== 'taken back' && words[ 0 ]?.by === DIMA && readers.length === 0;

const canRemove = ({ state, words }: Comment) =>
  state !== 'taken back' && words.every((word) => word.by === DIMA);

/** the designer waits for his word on it, and no link told him so */
export const isUnlinked = (comment: Comment) =>
  comment.isUnlinked && turnOf(comment) === 'dima';

export const viewOf = (
  comment: Comment,
  now: number,
): Omit<CommentView, 'fold' | 'place'> & { fold: CommentFold } => {
  const {
    address,
    decision,
    asks,
    screen,
    isNew,
    near,
    number,
    spot,
    state,
    twinOf,
    words,
    ...fold
  } = comment;
  const asker = askerOf(comment);
  const turn = turnOf(comment);
  const readBy = comment.readers.filter((one) => !comment.behind.includes(one));
  const isOwed = comment.isUnsent && comment.isOwed;

  return {
    address,
    decision,
    asker,
    ...(asks ? { asks } : {}),
    screen,
    canRemove:  canRemove(comment),
    canReword:  canReword(comment),
    claim:      claimOf(comment, now),
    fold,
    isNew,
    isOwed,
    isUnlinked: isUnlinked(comment),
    isUnsent:   comment.isUnsent,
    near,
    number,
    readBy,
    spot,
    stand:      standOf({ ...comment, asker, isOwed, readBy, turn }),
    state,
    turn,
    ...(twinOf === undefined ? {} : { twinOf }),
    words,
  };
};

/**
 * Where his last word on it is. «ready» and «taken back» go with the next send; «waits» is for the agent that asked, which
 * hears it with no send; «sent» is given to the designer and not read yet.
 */
const standOf = (
  comment: Pick<
    CommentView,
    | 'asker'
    | 'asks'
    | 'isOwed'
    | 'isUnsent'
    | 'readBy'
    | 'spot'
    | 'state'
    | 'turn'
    | 'words'
  >,
): CommentStand => {
  const { asker, asks, isUnsent, readBy, spot, state, turn } = comment;
  const isTakenBack = isUnsent && asks?.is === 'open' && turn === 'dima';
  if (waitsForSend(comment) && !spot)
    return isTakenBack ? 'taken back' : 'ready';
  if (turn === 'agent') {
    const isRead =
      asker !== undefined && isForAsker(comment)
        ? readBy.includes(asker)
        : readBy.length > 0;
    if (isRead) return 'read';

    return isUnsent || spot ? 'waits' : 'sent';
  }
  if (isTakenBack) return 'taken back';

  return state === 'open' ? 'with him' : 'settled';
};

/** the comment once a send took what he said there */
export const withSent = (comment: CommentView, at: string): CommentView =>
  waitsForSend(comment)
    ? laid(comment, (now) => {
        const { number } = now;
        change(now, {
          at,
          author:   DIMA,
          comments: [ number ],
          done:     [],
          handover: '',
          id:       '',
          kind:     'sent',
        });

        return true;
      })
    : comment;

/** the comment with one more word of his that the server did not tell of yet; one it has, or will refuse, changes nothing */
export const withWrite = (
  comment: CommentView,
  write: Exclude<CommentWrite, { kind: 'open' }>,
  at: string,
): CommentView => {
  if (comment.fold?.said.includes(write.id)) return comment;

  return laid(comment, (now) => {
    if (refusalOfDima(now, write) !== undefined) return false;
    change(now, { ...write, at, author: DIMA });

    return true;
  });
};

const laid = (comment: CommentView, act: (now: Comment) => boolean) => {
  const { fold } = comment;
  // a server from before this page tells of none
  if (!fold) return comment;
  const {
    address,
    adrift,
    decision,
    asks,
    screen,
    isNew,
    near,
    number,
    place,
    saidThen,
    saysNow,
    spot,
    state,
    twinOf,
  } = comment;
  const now: Comment = structuredClone({
    ...fold,
    address,
    decision,
    asks,
    screen,
    isNew,
    near,
    number,
    spot,
    state,
    twinOf,
    words: fold.words ?? comment.words,
  });
  if (!act(now)) return comment;
  const view = viewOf(now, Date.now());

  return {
    ...view,
    // what the server alone can tell stays
    adrift,
    fold: { ...view.fold, words: view.words },
    place,
    saidThen,
    saysNow,
  };
};

const CLAIM_MS = 10 * 60_000;

type PrintedLine = Extract<CommentLine, { kind: 'printed' }>;
type OpenLine = Extract<CommentLine, { kind: 'open' }>;

export type Comments = Map<number, Comment>;

type Asks = NonNullable<CommentView[ 'asks' ]>;

export interface Comment {
  address:       CommentView[ 'address' ];
  decision:      CommentView[ 'decision' ];
  asks:          Asks | undefined;
  /** he took it back and no agent was told yet: how it stood until then */
  before?:       ReturnType<typeof keptOf> | undefined;
  /** how it stood before his last mark or words, while no agent was told of them */
  unmarked?:     { is: Asks[ 'is' ]; stand: ReturnType<typeof keptOf> } | undefined;
  /** an agent was told that he ticked it or wants another round, so taking that back is news too */
  isMarkTold:    boolean;
  /** the agents that read a tick of his and not yet that he took it back */
  unheardBy?:    readonly string[] | undefined;
  /** he opened it again after it was resolved: it waits for an agent whatever he ticks */
  isReopened:    boolean;
  screen:        string;
  claim:         { at: string; by: string } | undefined;
  /** which of the drawings that had the blueprint's name it was said on */
  drawing:       number;
  /** another agent answered or resolved it, and the designer has not been told */
  isDoneNews:    boolean;
  isNew:         boolean;
  /** the agents that read it before dima's last word */
  behind:        string[];
  /** the designer said the last word, and no link told of it */
  isUnlinked:    boolean;
  /** what he said and nobody sent answers the designer, so no other agent's word stands for it */
  isOwed:        boolean;
  isUnsent:      boolean;
  near:          CommentView[ 'near' ];
  number:        number;
  /** the line that opened it */
  opened:        string;
  /** when an agent last read all he had said; none while his last word is unread */
  readAt:        string | undefined;
  /** the agents that were ever given it */
  readers:       string[];
  /** the agents that read this one or another of the same number, and the log does not say which */
  maybeReaders?: readonly string[] | undefined;
  /** the lines dima wrote on it, by id: a press the server has is not laid over it again */
  said:          string[];
  spot:          CommentView[ 'spot' ];
  state:         CommentView[ 'state' ];
  twinOf:        number | undefined;
  words:         CommentWord[];
}
