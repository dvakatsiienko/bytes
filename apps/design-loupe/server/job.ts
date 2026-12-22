import { createHash, randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { readFile, rename, writeFile } from 'node:fs/promises';
import { basename, join, resolve } from 'node:path';
import { z } from 'zod';

import { appendLog, readLog, startLog } from './log-file.ts';
import {
  foldLog,
  readReplyOf,
  stagedOf,
  standingOf,
  stateOf,
  threadOf,
  waitingThreads,
} from './log.ts';
import type { AskState, Log, Message, Thread } from './log.ts';
import { importAnswers } from './old-answers.ts';

/**
 * One job on disk: `asks.json` (the designer writes it), `messages.jsonl` (what
 * was said about the asks, lines only ever added) and the boards folder
 * `asks.json` names, holding `canvas.json` and the `.dc.html` boards. An
 * `answers.json` from before the log is read once, into the log, and left alone.
 */

const askId = z.string().regex(/^ask-\d+$/u, 'an ask id is ask-<n>');

const askSchema = z.object({
  /** written before the log held it; read once, by the import */
  applied:   z.object({ at: z.string(), in: z.string() }).optional(),
  board:     z.string(),
  id:        askId,
  kind:      z.enum([ 'pick', 'confirm', 'compare', 'open' ]),
  options:   z.array(z.string()).max(9).default([]),
  question:  z.string(),
  /** index into `options` */
  recommend: z.number().int().nonnegative().optional(),
  /** written before the log held it; read once, by the import */
  seen:      z.string().optional(),
  why:       z.string().optional(),
});

const asksSchema = z.object({
  asks:   z.array(askSchema),
  /** the boards folder, relative to the job */
  boards: z.string(),
  /** the round `loupe round` already announced */
  pushed: z.number().int().optional(),
  round:  z.number().int().positive(),
});

const canvasSchema = z.object({
  boards: z.record(
    z.string(),
    z.object({
      h:     z.number(),
      title: z.string().optional(),
      w:     z.number(),
      x:     z.number(),
      y:     z.number(),
    }),
  ),
  title: z.string().optional(),
});

const pinId = /\bid="(?<id>ask-\d+)"/gu;
const boardSuffix = /\.dc\.html$/u;

export const readAsks = async (jobDir: string) =>
  asksSchema.parse(await readJson(join(jobDir, 'asks.json'), undefined));

/** the job's log, folded; the first read of an older job turns its `answers.json` into one */
export const readJobLog = async (jobDir: string) => {
  const { messages, broken } =
    (await readLog(jobDir)) ?? (await importOld(jobDir));

  return { ...foldLog(messages), broken };
};

const importOld = async (jobDir: string) => {
  const old = await readJson(join(jobDir, 'answers.json'), null);
  if (old === null) return { broken: [], messages: [] };
  const asks = await readAsks(jobDir);
  await startLog(jobDir, importAnswers(old, asks.asks, asks.round));

  return (await readLog(jobDir)) ?? { broken: [], messages: [] };
};

/**
 * Moved: the pin is gone from its board's current file. An applied ask loses
 * its pin on purpose, so it is never moved. A moved ask is locked until the
 * designer marks the element again.
 */
const movedOf = (
  asks: Asks,
  log: Log,
  pinsByFile: ReadonlyMap<string, readonly string[]>,
) =>
  new Set(
    asks.asks
      .filter(
        (ask) =>
          !(
            threadOf(log, ask, asks.round)?.applied ||
            (pinsByFile.get(ask.board) ?? []).includes(ask.id)
          ),
      )
      .map((ask) => ask.id),
  );

/** the threads a handover leaves out: a moved ask's own */
const lockedOf = (asks: Asks, log: Log, moved: ReadonlySet<string>) =>
  new Set(
    asks.asks
      .filter((ask) => moved.has(ask.id))
      .flatMap((ask) => threadOf(log, ask, asks.round) ?? []),
  );

/** every live ask is answered; a locked moved ask neither holds the round back nor joins it */
const isRoundAnswered = (asks: Asks, log: Log, moved: ReadonlySet<string>) => {
  const live = asks.asks.filter((ask) => !moved.has(ask.id));

  return (
    live.length > 0 &&
    live.every((ask) => stateOf(threadOf(log, ask, asks.round)) !== 'open')
  );
};

/** the same check from the files on disk, for the write paths */
const movedOnDisk = async (jobDir: string, asks: Asks, log: Log) => {
  const files = [ ...new Set(asks.asks.map((ask) => ask.board)) ];
  const entries = await Promise.all(
    files.map(async (file) => {
      const html = await readFile(
        join(boardsDirOf(jobDir, asks), file),
        'utf8',
      ).catch(() => '');

      return [
        file,
        [ ...html.matchAll(pinId) ].map((match) => match.groups?.id ?? ''),
      ] as const;
    }),
  );

  return movedOf(asks, log, new Map(entries));
};

export const boardsDirOf = (jobDir: string, asks: Asks) =>
  resolve(jobDir, asks.boards);

/** the whole job as the page shows it; throws a readable error on a shape a person must fix */
export const readJob = async (jobDir: string): Promise<JobView> => {
  const asks = await readAsks(jobDir);
  const log = await readJobLog(jobDir);
  const boardsDir = boardsDirOf(jobDir, asks);
  const canvas = canvasSchema.parse(
    await readJson(join(boardsDir, 'canvas.json'), undefined),
  );

  const boards = await Promise.all(
    Object.entries(canvas.boards).map(async ([ file, box ]) => {
      const html = await readFile(join(boardsDir, file), 'utf8');

      return {
        ...box,
        file,
        name:  file.replace(boardSuffix, ''),
        pins:  [ ...html.matchAll(pinId) ].map((match) => match.groups?.id ?? ''),
        rev:   revisionOf(html),
        title: box.title ?? file,
      };
    }),
  );

  const moved = movedOf(
    asks,
    log,
    new Map(boards.map((board) => [ board.file, board.pins ])),
  );
  const askViews = asks.asks.map((ask): AskView => {
    const board = boards.find((candidate) => candidate.file === ask.board);
    if (!board)
      throw new Error(
        `${ ask.id } names board ${ ask.board }, which canvas.json lacks`,
      );
    const thread = threadOf(log, ask, asks.round);

    return {
      ...ask,
      answer:   thread && answerOf(thread, ask),
      applied:  thread?.applied && { in: thread.applied.in },
      isMoved:  moved.has(ask.id),
      isStaged: thread !== undefined && stagedOf(log, thread).length > 0,
      state:    stateOf(thread),
    };
  });
  const waiting = waitingThreads(log, lockedOf(asks, log, moved));
  const current = new Map(
    asks.asks.map((ask) => [ threadOf(log, ask, asks.round), ask.id ]),
  );

  return {
    asks:             askViews,
    boards:           boards.map(({ pins: _pins, ...board }) => board),
    name:             basename(jobDir),
    round:            asks.round,
    sent:             log.handovers.map(({ at, by, round }) => ({ at, by, round })),
    title:            canvas.title ?? basename(jobDir),
    unsent:           waiting.flatMap((thread) => current.get(thread) ?? []),
    unsentFromBefore: waiting.filter((thread) => !current.has(thread)).length,
  };
};

const answerOf = (thread: Thread, ask: Ask): Answer => {
  const { pick } = standingOf(thread.replies);
  const index = pick === null ? -1 : ask.options.indexOf(pick);

  return {
    notes: thread.replies.flatMap((reply) =>
      reply.kind === 'answer' && reply.note !== ''
        ? [{ at: reply.at, text: reply.note }]
        : [],
    ),
    pick:   index === -1 ? null : index,
    picked: pick,
  };
};

/** dima's answer to one ask: a pick, a note, or both; a pick must name an option, a note must say something */
export const writeAnswer = (jobDir: string, input: AnswerInput) =>
  inTurn(() => writeAnswerNow(jobDir, input));

const writeAnswerNow = async (jobDir: string, input: AnswerInput) => {
  const asks = await readAsks(jobDir);
  const ask = asks.asks.find((candidate) => candidate.id === input.id);
  if (!ask) throw new InputError(`no ask ${ input.id } in asks.json`);
  if (input.question !== undefined && input.question !== ask.question)
    throw new InputError(
      `${ input.id } asks something else now — read it again, your words are still here`,
    );
  const pick = input.pick === null ? null : ask.options[ input.pick ];
  if (pick === undefined)
    throw new InputError(`${ input.id } has no option ${ (input.pick ?? 0) + 1 }`);
  if (pick !== null && input.option !== undefined && input.option !== pick)
    throw new InputError(`${ input.id }'s options changed — pick again`);
  const before = await readJobLog(jobDir);
  const thread = threadOf(before, ask, asks.round);
  const isAnswer = pick !== null || input.isAnswer !== false;
  // a save tried again after a lost reply: its note landed the first time
  const isKnown =
    thread?.replies.some((reply) => reply.id === input.key) === true;
  if (isKnown && !isAnswer) return;
  const note = isKnown ? '' : input.note.trim();
  const hasNotes = thread?.replies.some(
    (reply) => reply.kind === 'answer' && reply.note !== '',
  );
  // Enter on the empty line makes the notes already saved the answer
  if (pick === null && note === '' && !(isAnswer && hasNotes))
    throw new InputError('an answer is an option, a note, or both');
  const moved = await movedOnDisk(jobDir, asks, before);
  if (moved.has(input.id))
    throw new InputError(
      `${ input.id }'s target moved — it is locked until the designer re-pins it`,
    );
  const standing = standingOf(thread?.replies ?? []);
  if (
    note === '' &&
    standing.ready &&
    (pick === null || pick === standing.pick)
  )
    return;

  const html = await readFile(
    join(boardsDirOf(jobDir, asks), ask.board),
    'utf8',
  );
  await appendLog(jobDir, [
    {
      ...lineOf('dima', asks.round),
      ask:      ask.id,
      id:       (isKnown ? undefined : input.key) ?? randomUUID(),
      kind:     'answer',
      note,
      pick,
      question: ask.question,
      ready:    isAnswer,
      rev:      revisionOf(html),
    },
  ]);
  // the answer that closes the last open ask hands the round over; later changes wait for the next one
  const after = await readJobLog(jobDir);
  if (
    stateOf(thread) === 'open' &&
    isAnswer &&
    isRoundAnswered(asks, after, moved)
  )
    await handOver(jobDir, asks, after, moved, 'all answered');
};

const handOver = async (
  jobDir: string,
  asks: Asks,
  log: Log,
  moved: ReadonlySet<string>,
  by: 'all answered' | 'send to designer',
) => {
  const replies = waitingThreads(log, lockedOf(asks, log, moved)).flatMap(
    (thread) => stagedOf(log, thread).map((reply) => reply.id),
  );
  if (replies.length === 0) return false;
  await appendLog(jobDir, [
    { ...lineOf('dima', asks.round), by, kind: 'sent', replies },
  ]);

  return true;
};

/** dima's «send to designer»: hands over what changed since the last handover, open asks and all */
export const sendToDesigner = (jobDir: string) =>
  inTurn(async () => {
    const asks = await readAsks(jobDir);
    const log = await readJobLog(jobDir);
    const moved = await movedOnDisk(jobDir, asks, log);
    if (!(await handOver(jobDir, asks, log, moved, 'send to designer')))
      throw new InputError('nothing new to send since the last handover');
  });

/**
 * The last open ask can close without an answer: its target moves, or the
 * designer drops it. Runs after a job file changed, and hands the round over
 * once. A board that cannot be read right now is being rewritten, not moved.
 */
export const closeRound = (jobDir: string) =>
  inTurn(async () => {
    const asks = await readAsks(jobDir);
    const log = await readJobLog(jobDir);
    const isClosed = log.handovers.some(
      (handover) =>
        handover.round === asks.round && handover.by === 'all answered',
    );
    const areBoardsThere = asks.asks.every((ask) =>
      existsSync(join(boardsDirOf(jobDir, asks), ask.board)),
    );
    if (isClosed || !areBoardsThere) return;
    const moved = await movedOnDisk(jobDir, asks, log);
    if (isRoundAnswered(asks, log, moved))
      await handOver(jobDir, asks, log, moved, 'all answered');
  });

/** reopening drops the pick, so the ask is open again and the designer's seen / applied no longer match; its notes stay */
export const reopenAsk = (jobDir: string, id: string) =>
  inTurn(async () => {
    const asks = await readAsks(jobDir);
    const log = await readJobLog(jobDir);
    if ((await movedOnDisk(jobDir, asks, log)).has(id))
      throw new InputError(
        `${ id }'s target moved — it is locked until the designer re-pins it`,
      );
    const ask = asks.asks.find((candidate) => candidate.id === id);
    if (!ask || stateOf(threadOf(log, ask, asks.round)) === 'open')
      throw new InputError(`${ id } has no answer to reopen`);
    await appendLog(jobDir, [
      {
        ...lineOf('dima', asks.round),
        ask:      id,
        kind:     'reopen',
        question: ask.question,
      },
    ]);
  });

/** the designer's side: mark the answer it was given seen, or applied in a board version */
export const markAsk = async (jobDir: string, mark: Mark) => {
  const asks = await readAsks(jobDir);
  const log = await readJobLog(jobDir);
  const reply = readReplyOf(log, mark.id);
  if (!reply)
    throw new InputError(`${ mark.id } has no answer handed over to you yet`);
  const line = {
    ...lineOf('designer', asks.round),
    ask:      mark.id,
    question: reply.question,
    reply:    reply.id,
  };
  await appendLog(jobDir, [
    mark.as === 'seen'
      ? { ...line, kind: 'seen' }
      : { ...line, kind: 'applied', version: mark.version },
  ]);
};

/** `wait` printed this handover; said only once the words are out */
export const markDelivered = async (jobDir: string, handover: string) => {
  const { round } = await readAsks(jobDir);
  await appendLog(jobDir, [
    {
      ...lineOf('designer', round),
      handover,
      kind: 'delivered',
      pid:  process.pid,
    },
  ]);
};

const lineOf = (author: 'designer' | 'dima', round: number) => ({
  at: new Date().toISOString(),
  author,
  id: randomUUID(),
  round,
});

/** stamps the round as pushed; a second push for the same round is refused */
export const claimPush = async (jobDir: string) => {
  const asks = await readAsks(jobDir);
  if (asks.pushed === asks.round)
    throw new InputError(`round ${ asks.round } was pushed already`);
  asks.pushed = asks.round;
  await writeJson(join(jobDir, 'asks.json'), asks);

  return asks;
};

/** a short content hash: the same board text is the same revision on every machine */
const revisionOf = (html: string) =>
  createHash('sha1').update(html).digest('hex').slice(0, 8);

/** a mistake in what was asked for, as opposed to a broken file */
export class InputError extends Error {}

let turn: Promise<unknown> = Promise.resolve();
/**
 * Every write reads the log first and decides from it; two at once would both
 * see the round open. So the server's writes run one after another.
 */
const inTurn = <T>(write: () => Promise<T>): Promise<T> => {
  const next = turn.then(write, write);
  turn = next.catch(() => undefined);

  return next;
};

const readJson = async (path: string, fallback: unknown) => {
  if (!existsSync(path)) {
    if (fallback !== undefined) return fallback;
    throw new InputError(`no ${ basename(path) } at ${ path }`);
  }

  const text = await readFile(path, 'utf8');
  try {
    return JSON.parse(text) as unknown;
  } catch (error) {
    throw new Error(
      `${ basename(path) } is not valid json: ${ error instanceof Error ? error.message : String(error) }`,
      { cause: error },
    );
  }
};

/** write then rename: a reader never sees half a file */
const writeJson = async (path: string, value: unknown) => {
  const temp = `${ path }.${ process.pid }.tmp`;
  await writeFile(temp, `${ JSON.stringify(value, null, 2) }\n`);
  await rename(temp, path);
};

type Asks = z.infer<typeof asksSchema>;
type Ask = z.infer<typeof askSchema>;

/** where an ask's answer stands now */
interface Answer {
  notes:  { at: string; text: string }[];
  /** index into today's `options`; null for no pick, or one the designer took away */
  pick:   number | null;
  /** the picked option's words */
  picked: string | null;
}

export interface AskView extends Omit<Ask, 'applied' | 'seen'> {
  answer:   Answer | undefined;
  /** the board version the answer landed in */
  applied:  { in: string } | undefined;
  isMoved:  boolean;
  /** a change waits for the next handover */
  isStaged: boolean;
  state:    AskState;
}

export interface BoardView {
  file:  string;
  h:     number;
  name:  string;
  rev:   string;
  title: string;
  w:     number;
  x:     number;
  y:     number;
}

export interface JobView {
  asks:             AskView[];
  boards:           BoardView[];
  name:             string;
  round:            number;
  /** every handover so far, oldest first */
  sent:             Pick<Extract<Message, { kind: 'sent' }>, 'at' | 'by' | 'round'>[];
  title:            string;
  /** the asks changed since the last handover */
  unsent:           string[];
  /** staged answers whose ask an earlier round held; the next handover takes them too */
  unsentFromBefore: number;
}

export interface AnswerInput {
  id:        string;
  /** false when the note is only saved, on leaving the line; it answers nothing */
  isAnswer?: boolean | undefined;
  /** made by the page: the same save tried again adds nothing */
  key?:      string | undefined;
  /** a note to add to the thread, or '' for none */
  note:      string;
  /** the option to pick, or null to keep the current pick */
  pick:      number | null;
  /** the words of the picked option as the page showed them */
  option?:   string | undefined;
  /** the question as the page showed it */
  question?: string | undefined;
}

type Mark = { id: string } & (
  | { as: 'seen' }
  | { as: 'applied'; version: string }
);
