import { createHash, randomUUID } from 'node:crypto';
import { basename, join } from 'node:path';
import { text as readAll } from 'node:stream/consumers';
import { isDeepStrictEqual, parseArgs } from 'node:util';

import { findElements } from '../server/numbers/index.ts';
import {
  InputError,
  readDecisions,
  readScreen,
  screensDirOf,
} from '../server/store/index.ts';
import type {
  CommentsRead,
  CommentView,
  CommentWrite,
  Written,
} from '../wire/index.ts';
import { commentPath, commentsPath } from '../wire/index.ts';
import { post, readFromServer } from './client.ts';
import {
  describeAnswering,
  describeComment,
  designCall,
  hintOnAsking,
  hintOnTopic,
} from './comment-words.ts';
import { origin } from './ensure-server.ts';
import { warnBroken } from './words.ts';

/** the comments on the screens, for any agent: read them, take them on, answer them, leave one */
export const comments = async (designDir: string, args: string[]) => {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    args,
    options:          {
      as:   { type: 'string' },
      ask:  { type: 'boolean' },
      pick: { type: 'string' },
    },
  });
  const by = values.as?.trim().toLowerCase();
  if (!by || by === 'dima')
    throw new Error(
      'comments needs --as <your name>, e.g. --as clio: dima reads it under your words',
    );

  return runComments(deskOf(designDir), by, positionals, asksOf(values));
};

const deskOf = (designDir: string): CommentDesk => {
  const desk: CommentDesk = {
    call: designCall(designDir),
    link: (comment) => {
      const design = basename(designDir);

      return `${ origin }${ comment === undefined ? commentsPath(design) : commentPath(design, comment) }`;
    },
    open: (by, args, asks) => open(designDir, desk, by, args, asks),
    post: (call, body) => post(designDir, call, body),
  };

  return desk;
};

/** what an agent does with the comments of a design or of a blueprint alike */
export const runComments = (
  desk: CommentDesk,
  by: string,
  positionals: string[],
  asks?: Asks,
) => {
  const [ verb = '', ...rest ] = positionals;
  if (asks && verb !== 'open')
    throw new Error(
      '--ask and --pick go with open; the pick of a next round is a line of answer: #7 pick <yours>',
    );

  switch (verb) {
    case 'claim':
      return claim(desk, by);
    case 'answer':
      return answer(desk, by);
    case 'open':
      return desk.open(by, rest, asks);
    default:
      return list(desk, by, positionals);
  }
};

/** `--pick` says what the agent would take, so it asks too */
export const asksOf = (flags: {
  ask?:  boolean | undefined;
  pick?: string | undefined;
}): Asks | undefined => {
  if (flags.pick === undefined) return flags.ask ? {} : undefined;
  const pick = flags.pick.trim();
  if (pick === '' || pick.includes('\n'))
    throw new Error('--pick is your own answer to what you ask, in one line');

  return { pick };
};

/** all that is open, every time; it uses up nothing */
const list = async (desk: CommentDesk, by: string, names: string[]) => {
  const numbers = names.map((name) => Number(name.replace('#', '')));
  if (numbers.some((number) => !Number.isInteger(number)))
    throw new Error(
      `comments takes comment numbers, claim, answer or open, not ${ names.join(' ') }`,
    );
  const read = await desk.post<CommentsRead>('comments/read', {
    by,
    ...(numbers.length > 0 ? { comments: numbers } : {}),
  });
  warnBroken(read.broken);
  const missing = numbers.filter(
    (number) => !read.comments.some((comment) => comment.number === number),
  );
  if (read.comments.length > 0) console.log(described(read.comments, by));
  else if (missing.length === 0) console.log('no open comments');
  if (missing.length > 0)
    throw new InputError(`there is no comment #${ missing.join(', #') }`);
};

/** the answers to its own questions first */
const described = (comments: readonly CommentView[], by: string) =>
  comments
    .toSorted((a, b) => Number(b.asker === by) - Number(a.asker === by))
    .map((comment) => describeComment(comment, by))
    .join('\n\n');

/** «process comments»: every one that waits for an agent is this one's now */
const claim = async (desk: CommentDesk, by: string) => {
  const read = await desk.post<CommentsRead>('comments/claim', { by });
  warnBroken(read.broken);
  if (read.comments.length === 0) {
    console.log('no comment waits for an agent');

    return;
  }
  console.log(
    [
      `${ read.comments.length } ${ read.comments.length === 1 ? 'comment is' : 'comments are' } yours for ten minutes; claim again to keep them longer`,
      ...read.lapsed.map(
        ({ by: who, comment }) =>
          `#${ comment } was ${ who }'s, who took it over ten minutes ago and never answered`,
      ),
      '',
      described(read.comments, by),
      '',
      describeAnswering(desk.call, by, read.comments),
    ].join('\n'),
  );
};

/** many answers in one call, from the standard input: `#5 resolve …`, `#7 reply …`, `#7 pick …`, `#8 reopen` */
const answer = async (desk: CommentDesk, by: string) => {
  if (process.stdin.isTTY)
    throw new Error(
      `answer reads its lines from the standard input:\n${ ANSWER_SHAPE }`,
    );
  const writes = parseAnswers(await readAll(process.stdin));
  if (writes.length === 0)
    throw new Error(`nothing to answer:\n${ ANSWER_SHAPE }`);
  const written = await desk.post<Written[]>('comments', { by, writes });
  const refused = written.flatMap((one, index) =>
    'why' in one ? [ `#${ writes[ index ]?.comment } not answered: ${ one.why }` ] : [],
  );
  const kept = writes.filter((_write, index) => {
    const one = written[ index ];

    return one !== undefined && 'comment' in one;
  });
  if (kept.length > 0)
    console.log(
      `vellum: ${ kept.map(({ comment, kind }) => `#${ comment } ${ DONE[ kind ] }`).join(', ') }: ${ desk.link(kept.length === 1 ? kept[ 0 ]?.comment : undefined) }`,
    );
  if (refused.length > 0) throw new InputError(refused.join('\n        '));
};

/** a line that does not start a new answer goes on with the one above it */
export const parseAnswers = (input: string): AnswerWrite[] => {
  const answers: {
    comment: number;
    kind:    AnswerWrite[ 'kind' ];
    pick?:   string;
    text:    string;
  }[] = [];

  for (const line of input.split('\n')) {
    const start = ANSWER_START.exec(line)?.groups;
    if (start?.verb === 'pick') {
      const about = answers.at(-1);
      const pick = start.text?.trim();
      if (about?.comment !== Number(start.number) || about.kind !== 'reply')
        throw new Error(
          `a pick goes right under the reply it belongs to: ${ line }\n${ ANSWER_SHAPE }`,
        );
      if (!pick) throw new Error(`#${ start.number } pick has no words`);
      about.pick = pick;
      continue;
    }
    if (start) {
      const kind = start.verb as AnswerWrite[ 'kind' ];
      answers.push({
        comment: Number(start.number),
        kind,
        text:    start.text ?? '',
      });
      continue;
    }
    if (NUMBER_START.test(line))
      throw new Error(
        `this line has ${ line.startsWith('#') ? 'no resolve, reply, pick or reopen after its number' : 'no # before its number' }: ${ line }\n${ ANSWER_SHAPE }\nwords of the answer above it start with a space`,
      );
    const last = answers.at(-1);
    if (last?.pick !== undefined && line.trim() !== '')
      throw new Error(`a pick is one line, and this one is after it: ${ line }`);
    if (last) last.text += `\n${ line }`;
    else if (line.trim() !== '')
      throw new Error(`this line answers no comment: ${ line }\n${ ANSWER_SHAPE }`);
  }

  return answers.map(({ comment, kind, pick, text }) => {
    const words = text.trim();
    if (kind === 'reply' && words === '')
      throw new Error(`#${ comment } reply has no words`);
    if (kind === 'reopen' && words !== '')
      throw new Error(
        `#${ comment } reopen takes no words: reply says them, on an open one`,
      );

    return kind === 'reopen'
      ? { comment, id: randomUUID(), kind }
      : {
          ...(pick === undefined ? {} : { asks: { pick } }),
          comment,
          id:   randomUUID(),
          kind,
          text: words,
        };
  });
};
/** from the first column alone: an indented one is a line of the answer above it */
const ANSWER_START =
  /^#(?<number>\d+)\s+(?<verb>resolve|reply|reopen|pick)\b[ \t:]*(?<text>.*)$/u;
/** meant for a comment, with a slip in the verb or without its `#`: never glued onto the one above */
const NUMBER_START = /^(?:#\d+|\d+\s+(?:resolve|reply|reopen|pick))\b/u;
const ANSWER_SHAPE = `#5 resolve what you did
#7 reply your question
#7 pick what you would take, when #7 was opened with --ask
#8 reopen`;
const DONE = { reopen: 'opened again', reply: 'answered', resolve: 'resolved' };

type AnswerWrite = Extract<
  CommentWrite,
  { kind: 'reopen' | 'reply' | 'resolve' }
>;

/** an agent's own comment, on the element it means: by its hidden number, its id, or words on it */
const open = async (
  designDir: string,
  desk: CommentDesk,
  by: string,
  args: string[],
  asks: Asks | undefined,
) => {
  const [ screenName, element, ...said ] = args;
  const text = said.join(' ').trim();
  if (!screenName || !element || text === '')
    throw new Error(
      'comments <design> open --as <name> <screen> <element> <your words>',
    );
  const { screens, comments: known } = await readFromServer(designDir);
  const screen = screens.find(({ file, name }) =>
    [ file, name ].includes(screenName),
  );
  if (!screen)
    throw new InputError(
      `no screen ${ screenName }; there are ${ screens.map(({ name }) => name).join(', ') }`,
    );
  const html = await readScreen(
    designDir,
    join(screensDirOf(designDir, await readDecisions(designDir)), screen.file),
  );
  const found = findElements(html, element);
  const [ only ] = found;
  if (!only || found.length > 1)
    throw new InputError(
      only
        ? [
            `${ found.length } elements on ${ screen.name } match «${ element }»; name one by the number in front:`,
            ...found
              .slice(0, 20)
              .map(({ address, handle }) => `  ${ handle }  ${ address.name }`),
            ...(found.length > 20
              ? [ '  … and more: say more of its words' ]
              : []),
          ].join('\n')
        : `nothing on ${ screen.name } matches «${ element }»`,
    );
  const { address } = only;
  // as it comes back: a field with nothing in it is not sent
  const sent: unknown = JSON.parse(JSON.stringify(address));
  const closed = known.filter(
    ({ address: at, screen: on, state, words: [ first ] }) =>
      state !== 'open' &&
      isDeepStrictEqual(
        [ first?.by, on, at, first?.text ],
        [ by, screen.file, sent, text ],
      ),
  ).length;
  const [ written ] = await desk.post<Written[]>('comments', {
    by,
    writes: [
      {
        address,
        ...(asks ? { asks } : {}),
        screen: screen.file,
        // the same words on the same element again, a call run twice, are the same comment until it is resolved
        id:     createHash('sha1')
          .update(JSON.stringify([ by, screen.file, address, text, closed ]))
          .digest('hex'),
        kind: 'open',
        text,
      } satisfies CommentWrite,
    ],
  });
  if (written && 'comment' in written) checkAsks(known, written.comment, asks);
  if (written && 'comment' in written)
    console.log(
      `vellum: #${ written.comment } is on ${ screen.name }, ${ address.name }; dima finds it under «needs you»: ${ desk.link(written.comment) }${ hintOnTopic(text) }${ asks ? '' : hintOnAsking(text) }`,
    );
  else throw new InputError(`not opened: ${ written?.why }`);
};

type Asks = NonNullable<Extract<CommentWrite, { kind: 'open' }>[ 'asks' ]>;

/** the same words again are the same comment: a flag added to them would be lost in silence */
export const checkAsks = (
  known: readonly CommentView[],
  number: number,
  asks: Asks | undefined,
) => {
  const before = known.find((comment) => comment.number === number);
  if (
    before &&
    ((before.asks === undefined) !== (asks === undefined) ||
      before.words[ 0 ]?.pick !== asks?.pick)
  )
    throw new InputError(
      `#${ number } is open with these words already, ${ before.asks ? 'with another --ask or --pick' : 'as a plain comment' }: resolve it and open it again`,
    );
};

/** where comments lie, and how they are reached */
export interface CommentDesk {
  /** the command that reads and answers them */
  call: string;
  /** what dima presses to see it: one comment, or the list of them */
  link: (comment?: number) => string;
  open: (by: string, args: string[], asks: Asks | undefined) => Promise<void>;
  post: <T>(call: string, body: object) => Promise<T>;
}
