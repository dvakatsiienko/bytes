import { z } from 'zod';

import type { Message } from './log.ts';

/**
 * `answers.json`, the file before the log, turned into log lines. Each line's
 * `round` is the file it belongs in.
 */

const answerSchema = z.object({
  /** missing on a reopened ask */
  at:    z.string().optional(),
  notes: z.array(z.object({ at: z.string(), text: z.string() })).optional(),
  pick:  z.number().int().nonnegative().nullable(),
  rev:   z.string(),
  /** the one note of an answer, before notes were a list */
  text:  z.string().optional(),
});

const handoverSchema = z.object({
  at:    z.string(),
  by:    z.enum([ 'all answered', 'send to designer', 'send round' ]),
  round: z.number().int().positive(),
});

const fileSchema = z.preprocess(
  // the oldest file was the answers record alone
  (value) =>
    typeof value === 'object' && value !== null && !('answers' in value)
      ? { answers: value }
      : value,
  z.object({
    answers: z.record(z.string(), answerSchema),
    sent:    z.array(handoverSchema).default([]),
  }),
);

export const importAnswers = (
  value: unknown,
  asks: readonly OldAsk[],
  round: number,
): Message[] => {
  const file = fileSchema.parse(value);
  const handoverAt = (at: string) => file.sent.find((sent) => at <= sent.at);

  const replies = Object.entries(file.answers).flatMap(([ id, answer ]) => {
    const ask = asks.find((candidate) => candidate.id === id);
    const notes =
      answer.notes ??
      (answer.text?.trim() ? [{ at: answer.at ?? '', text: answer.text }] : []);
    const applied = ask?.applied?.at;
    const lastNote = notes.at(-1);
    const isOneLine = lastNote !== undefined && lastNote.at === answer.at;
    const reply = (at: string, note: string, isAnswer: boolean) => ({
      ask:    id,
      at,
      author: 'dima',
      id:     `import-${ id }-${ at }`,
      kind:   'answer' as const,
      note,
      pick:
        isAnswer && answer.pick !== null
          ? (ask?.options[ answer.pick ] ?? `option ${ answer.pick + 1 }`)
          : null,
      question: ask?.question ?? '',
      ready:    isAnswer,
      rev:      answer.rev,
      round:    handoverAt(at)?.round ?? round,
    });

    return [
      ...notes.map((note, index) =>
        reply(note.at, note.text, isOneLine && index === notes.length - 1),
      ),
      ...(answer.at !== undefined && !isOneLine
        ? [ reply(answer.at, '', true) ]
        : []),
      // applied, then changed: the older pick is not on file, the time it was applied is
      ...(answer.at !== undefined &&
      applied !== undefined &&
      applied !== answer.at &&
      !notes.some((note) => note.at === applied)
        ? [{ ...reply(applied, '', false), ready: true }]
        : []),
    ];
  });
  replies.sort((a, b) => (a.at < b.at ? -1 : 1));

  const handovers = file.sent.flatMap((sent, index): Message[] => {
    const id = `import-sent-${ sent.at }`;
    const since = file.sent[ index - 1 ]?.at ?? '';

    return [
      {
        at:       sent.at,
        author:   'dima',
        by:       sent.by === 'send round' ? 'send to designer' : sent.by,
        handover: id,
        id,
        kind:     'sent',
        replies:  replies
          .filter(
            (reply) => reply.at <= sent.at && (index === 0 || reply.at > since),
          )
          .map((reply) => reply.id),
        round: sent.round,
      },
      // the designer worked from these long ago
      {
        at:     sent.at,
        author: 'designer',
        id:     `import-delivered-${ sent.at }`,
        kind:   'delivered',
        pid:    0,
        round:  sent.round,
        sent:   id,
      },
    ];
  });

  const marks = asks.flatMap((ask): Message[] => {
    const at = file.answers[ ask.id ]?.at;
    if (at === undefined) return [];
    const appliedTo = replies.find(
      (reply) => reply.id === `import-${ ask.id }-${ ask.applied?.at }`,
    );
    const mark = {
      ask:      ask.id,
      at,
      author:   'designer',
      question: ask.question,
      reply:    `import-${ ask.id }-${ at }`,
      round:    handoverAt(at)?.round ?? round,
    };

    return [
      ...(ask.seen === at
        ? [{ ...mark, id: `import-seen-${ ask.id }`, kind: 'seen' as const }]
        : []),
      ...(ask.applied && appliedTo
        ? [
            {
              ...mark,
              id:      `import-applied-${ ask.id }`,
              kind:    'applied' as const,
              reply:   appliedTo.id,
              round:   appliedTo.round,
              version: ask.applied.in,
            },
          ]
        : []),
    ];
  });

  // an ask its round dropped was worked off long ago, so its replies never read as new
  const worked = Object.entries(file.answers).flatMap(
    ([ id, answer ]): Message[] => {
      const last = replies.findLast((reply) => reply.ask === id);
      if (!last || asks.some((ask) => ask.id === id)) return [];
      if (answer.at === undefined || handoverAt(last.at) === undefined)
        return [];

      return [
        {
          ask:      id,
          at:       last.at,
          author:   'designer',
          id:       `import-seen-${ id }`,
          kind:     'seen',
          question: '',
          reply:    last.id,
          round:    last.round,
        },
      ];
    },
  );

  return [ ...replies, ...handovers, ...marks, ...worked ];
};

interface OldAsk {
  applied?: { at: string; in: string } | undefined;
  id:       string;
  options:  readonly string[];
  question: string;
  seen?:    string | undefined;
}
