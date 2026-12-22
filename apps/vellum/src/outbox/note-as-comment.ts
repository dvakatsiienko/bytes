import type { NewPress } from '@/outbox/outbox.ts';

/** a note whose question is gone goes to the element it was asked about, with that question, since nothing else tells it */
export const noteAsComment = ({ ask, board, id, question, text }: LeftNote) =>
  ({
    body: {
      by:     'dima',
      writes: [
        {
          board,
          id,
          kind: 'open at pin',
          pin:  ask,
          text: `on «${ question }»:\n${ text }`,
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
  question: string;
  text:     string;
}
