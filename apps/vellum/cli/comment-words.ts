import type { CommentView, HandedOver } from '../wire/index.ts';
import {
  decisionNameOf,
  isAnswerToOther,
  oneLine,
  sayMaybeOn,
  sayPlace,
  saySaidThen,
  sayTwin,
} from '../wire/index.ts';
import { clockOf, indent, shellWord } from './words.ts';

/** comments as an agent reads them */

/** one comment whole: its element, all that was said, and whose word it waits for */
export const describeComment = (comment: CommentView, reader?: string) => {
  const {
    address,
    adrift,
    decision,
    asker,
    asks,
    screen,
    claim,
    number,
    place,
    saidThen,
    saysNow = '',
    spot,
    state,
    turn,
    twinOf,
    words,
  } = comment;
  const was = address.text || address.label;
  const standing = (() => {
    if (state === 'taken back')
      return 'taken back by dima: drop it, there is nothing to answer';
    if (state === 'resolved') return `resolved by ${ words.at(-1)?.by }`;
    if (turn === 'dima') {
      if (!asks) return 'waits for dima';

      return words.at(-1)?.by === 'dima'
        ? 'open: waits for dima, and his words are no answer until he ticks it'
        : 'open: waits for dima';
    }
    const isOthers = isAnswerToOther(comment, reader ?? '');
    const elses = isOthers
      ? `${ asker } asked this, so it waits for ${ asker }`
      : claim && claim.by !== reader
        ? `${ claim.by } is on it until ${ clockOf(claim.until).slice(-5) }`
        : undefined;
    // «no, leave it» comes with a tick too, so his words say what to do
    if (asks?.is === 'ticked' && words.at(-1)?.isAnswer)
      return `answered: ${ elses ?? 'do what his words say, then resolve it' }`;
    if (asks && asks.is !== 'open')
      return `${ SAYS[ asks.is ](asks.pick) }: ${ elses ?? NEXT[ asks.is ] }`;

    if (elses !== undefined) return elses;

    if (asker !== undefined && asker === reader)
      return 'waits for you: it answers your question';

    return claim
      ? `${ claim.by } is on it until ${ clockOf(claim.until).slice(-5) }`
      : 'waits for an agent';
  })();

  return [
    ...(decision
      ? [
          `${ decisionNameOf(decision.id) }, answered in a comment since its pin was gone — ${ indent(decision.question, 2) }`,
        ]
      : []),
    `#${ number } on ${ spot ? sayPlace(spot) : screen.replace(SCREEN_SUFFIX, '') }: ${ oneLine(address.name, MOST_NAME) }${ address.number ? ` (data-vellum=${ oneLine(address.number, MOST_NAME) })` : '' }`,
    ...(twinOf === undefined ? [] : [ `  ${ sayTwin(twinOf) }` ]),
    ...(saidThen === undefined
      ? []
      : [ `  ${ saySaidThen(saidThen, saysNow, spot === undefined, MOST_NAME) }` ]),
    ...(adrift && place.is !== 'moved'
      ? [
          `  the drawing changed since: it stood nearest to ${ adrift.part }, «${ oneLine(adrift.spoken, MOST_NAME) }», which is gone`,
        ]
      : []),
    ...(place.is === 'moved'
      ? [
          `  moved: ${ place.why }${ was ? `. it was on «${ oneLine(was, MOST_NAME) }»` : '' }`,
        ]
      : []),
    ...(place.is === 'unsure'
      ? [
          '  its element is not in the file as it is drawn, so only the drawn screen tells whether it is still there',
        ]
      : []),
    ...words.flatMap(
      ({
        at,
        by,
        isAnswer,
        kind,
        mark,
        maybeOn,
        pick,
        pictures = [],
        text,
      }) => {
        const did = mark
          ? MARKED[ mark === 'tick' && isAnswer ? 'answer' : mark ]
          : {
              open:    '',
              remove:  ' took it back',
              reopen:  ' opened it again',
              reply:   '',
              resolve: ' resolved it',
            }[ kind ];

        return [
          `  ${ clockOf(at) }  ${ by }${ did }${ text ? `: ${ indent(text, 20) }` : '' }`,
          ...(maybeOn ? [ `${ ' '.repeat(20) }${ sayMaybeOn(maybeOn) }` ] : []),
          ...(pick === undefined
            ? []
            : [
                `${ ' '.repeat(20) }${ by } would take: ${ oneLine(pick, MOST_NAME) }`,
              ]),
          ...pictures.map((path) => `${ ' '.repeat(20) }picture: ${ path }`),
        ];
      },
    ),
    `  ${ standing }`,
  ].join('\n');
};

const MARKED = {
  answer: ' answered',
  off:    ' took his answer back',
  replay: ' wants another round',
  tick:   ' ticked it',
};
const SAYS = {
  replay: () => 'replay',
  ticked: (pick: string | undefined) =>
    pick === undefined
      ? 'ticked'
      : `ticked, yes to «${ oneLine(pick, MOST_NAME) }»`,
};
const NEXT = {
  replay: 'reply with the next round, and its pick',
  ticked: 'do it, then resolve it',
};

/** the command that reads and answers the comments of a design */
export const designCall = (designDir: string) =>
  `bun run vellum comments ${ shellWord(designDir) }`;

/** how to answer, with the numbers to answer: the line is run as it stands */
export const describeAnswering = (
  call: string,
  by: string,
  comments: readonly CommentView[],
) => {
  const waiting = comments.filter(
    (comment) =>
      comment.turn === 'agent' &&
      !isAnswerToOther(comment, by) &&
      (!comment.claim || comment.claim.by === by),
  );
  const nextRounds = waiting.flatMap(({ asks, number }) =>
    asks?.is === 'replay'
      ? [
          `#${ number } reply your next question\n#${ number } pick what you would take`,
        ]
      : [],
  );
  const [ one, other ] = waiting
    .filter(({ asks }) => asks?.is !== 'replay')
    .map(({ number }) => number);
  if (nextRounds.length > 0)
    return `answer them in one call, a line each (more lines below one belong to it):
${ call } answer --as ${ shellWord(by) } <<'EOF'
${ [ ...(one === undefined ? [] : [ `#${ one } resolve what you did` ]), ...nextRounds ].join('\n') }
EOF`;
  if (one === undefined) return '';

  const second =
    other === undefined
      ? `  (or: #${ one } reply your question, and it waits for dima)`
      : '';

  return `answer them in one call, a line each (more lines below one belong to it):${ second }
${ call } answer --as ${ shellWord(by) } <<'EOF'
#${ one } resolve what you did${ other === undefined ? '' : `\n#${ other } reply your question, and it waits for dima` }
EOF`;
};

/** the comments a handover brought its agent, under its answers, an item each */
export const describeHandedOver = (
  { answered = [], comments, drawn = [], resolved }: HandedOver,
  call: string,
  reader = 'designer',
  changed = 'the screens',
) => {
  const news = (some: HandedOver[ 'resolved' ], what: (by: string) => string) =>
    [ ...Map.groupBy(some, ({ by }) => by) ].map(
      ([ by, own ]) =>
        `${ what(by) }: ${ rangesOf(own.map(({ comment }) => comment)) }`,
    );

  return [
    ...(drawn.length > 0
      ? [ 'dima drew, each as it stands now:', ...drawn ]
      : []),
    ...(comments.length > 0
      ? [
          `${ comments.length } ${ comments.length === 1 ? 'comment' : 'comments' }:`,
        ]
      : []),
    ...comments.map((comment) => describeComment(comment, reader)),
    ...news(
      resolved,
      (by) => `resolved by ${ by }, so ${ changed } may have changed`,
    ),
    ...news(answered, (by) => `answered by ${ by }, and waiting for dima now`),
    describeAnswering(call, reader, comments),
  ].filter((text) => text !== '');
};

/** `#1 to #18, #20` */
const rangesOf = (numbers: readonly number[]) => {
  const ranges: { from: number; to: number }[] = [];

  for (const number of numbers.toSorted((a, b) => a - b)) {
    const last = ranges.at(-1);
    if (last && number === last.to + 1) last.to = number;
    else ranges.push({ from: number, to: number });
  }

  return ranges
    .map(({ from, to }) => (from === to ? `#${ from }` : `#${ from } to #${ to }`))
    .join(', ');
};

/** the rest of an element's words stands in its screen or blueprint */
const MOST_NAME = 300;
const SCREEN_SUFFIX = /\.dc\.html$/u;

/** dima reads a comment's first words large and the rest later, so a question further down is easy to miss */
export const hintOnTopic = (text: string) => {
  // «e.g. this» and «1. that» end no sentence, and a line may end in the middle of one
  const [ first = '', ...rest ] = text
    .trim()
    .split(/(?<=(?:\p{L}{2}\.|[!?…])["»”')]*)\s+|\s*\n\s*\n\s*/u);

  return !isQuestion(first) && rest.some(isQuestion)
    ? '\n        hint: your question is not the first sentence, and dima sees that one first; next time begin with it'
    : '';
};
/** he can only tick what an agent says it asks, and nobody guesses that from its words */
export const hintOnAsking = (text: string) =>
  text.split(/\s+/u).some((word) => /\?["»”')]*$/u.test(word))
    ? '\n        hint: it reads like a question; next time --ask, or --pick "<yours>", lets dima answer it with one tick'
    : '';
/** not the one inside an address */
const isQuestion = (sentence: string) => /\?(?!\w)/u.test(sentence);
