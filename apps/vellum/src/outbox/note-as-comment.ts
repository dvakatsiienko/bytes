import type { NewPress } from '@/outbox/outbox.ts';

/** a note its ask cannot take goes to the element it was asked about: tied to the ask while that stands, else with the question, since nothing else tells it */
export const noteAsComment = ({
  ask,
  board,
  id,
  isAsked,
  question,
  text,
}: LeftNote) =>
  ({
    body: {
      by:     'dima',
      writes: [
        {
          board,
          id,
          kind: 'open at pin',
          pin:  ask,
          ...(isAsked
            ? { ask: { id: ask, question }, text }
            : { text: `on «${ question }»:\n${ text }` }),
        },
      ],
    },
    call: 'comments',
    id,
    says: `a comment, from a note on ${ ask }`,
    text,
  }) satisfies Omit<NewPress, 'job'>;

interface LeftNote {
  ask:      string;
  board:    string;
  /** the id the written line will carry */
  id:       string;
  /** the ask is still there with this question, and has no pin */
  isAsked?: boolean;
  question: string;
  text:     string;
}
