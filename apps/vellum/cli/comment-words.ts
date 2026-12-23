import type { CommentView, HandedOver } from '../wire/index.ts';
import { isAnswerToOther, oneLine } from '../wire/index.ts';
import { clockOf, indent, shellWord } from './words.ts';

/** comments as an agent reads them */

/** one comment whole: its element, all that was said, and whose word it waits for */
export const describeComment = (comment: CommentView, reader?: string) => {
  const {
    address,
    ask,
    asker,
    board,
    claim,
    number,
    place,
    state,
    turn,
    words,
  } = comment;
  const was = address.text || address.label;
  const standing = (() => {
    if (state === 'taken back')
      return 'taken back by dima: drop it, there is nothing to answer';
    if (state === 'resolved') return `resolved by ${ words.at(-1)?.by }`;
    if (turn === 'dima') return 'waits for dima';

    if (isAnswerToOther(comment, reader ?? ''))
      return `${ asker } asked this, so it waits for ${ asker }`;

    if (asker !== undefined && asker === reader)
      return 'waits for you: it answers your question';

    return claim
      ? `${ claim.by } is on it until ${ clockOf(claim.until).slice(-5) }`
      : 'waits for an agent';
  })();

  return [
    ...(ask
      ? [
          `${ ask.id }, answered in a comment since its pin was gone — ${ indent(ask.question, 2) }`,
        ]
      : []),
    `#${ number } on ${ board.replace(BOARD_SUFFIX, '') }: ${ oneLine(address.name, MOST_NAME) }${ address.number ? ` (data-vellum=${ address.number })` : '' }`,
    ...(place.is === 'moved'
      ? [
          `  moved: ${ place.why }${ was ? `. it was on «${ oneLine(was, MOST_NAME) }»` : '' }`,
        ]
      : []),
    ...(place.is === 'unsure'
      ? [
          '  its element is not in the file as it is drawn, so only the drawn board tells whether it is still there',
        ]
      : []),
    ...words.flatMap(({ at, by, kind, pictures = [], text }) => {
      const did = {
        open:    '',
        reopen:  ' opened it again',
        reply:   '',
        resolve: ' resolved it',
      }[ kind ];

      return [
        `  ${ clockOf(at) }  ${ by }${ did }${ text ? `: ${ indent(text, 20) }` : '' }`,
        ...pictures.map((path) => `${ ' '.repeat(20) }picture: ${ path }`),
      ];
    }),
    `  ${ standing }`,
  ].join('\n');
};

/** the command that reads and answers the comments of a job */
export const jobCall = (jobDir: string) =>
  `bun run vellum comments ${ shellWord(jobDir) }`;

/** how to answer, with the numbers to answer: the line is run as it stands */
export const describeAnswering = (
  call: string,
  by: string,
  comments: readonly CommentView[],
) => {
  const [ one, other ] = comments
    .filter(
      (comment) => comment.turn === 'agent' && !isAnswerToOther(comment, by),
    )
    .map(({ number }) => number);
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
  { answered = [], comments, resolved }: HandedOver,
  call: string,
  reader = 'designer',
  changed = 'the boards',
) => {
  const news = (some: HandedOver[ 'resolved' ], what: (by: string) => string) =>
    [ ...Map.groupBy(some, ({ by }) => by) ].map(
      ([ by, own ]) =>
        `${ what(by) }: ${ rangesOf(own.map(({ comment }) => comment)) }`,
    );

  return [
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

/** the rest of an element's words stands in its board or canvas */
const MOST_NAME = 300;
const BOARD_SUFFIX = /\.dc\.html$/u;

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
/** not the one inside an address */
const isQuestion = (sentence: string) => /\?(?!\w)/u.test(sentence);
