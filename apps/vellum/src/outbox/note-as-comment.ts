import { decisionNameOf } from '../../wire/index.ts';
import type { NewPress } from '@/outbox/outbox.ts';

/** a note its decision cannot take goes to the element it was asked about: tied to the decision while that stands, else with the question, since nothing else tells it */
export const noteAsComment = ({
  decision,
  screen,
  id,
  round,
  question,
  text,
}: LeftNote) =>
  ({
    body: {
      by:     'dima',
      writes: [
        {
          screen,
          id,
          kind: 'open at pin',
          pin:  decision,
          ...(round !== undefined
            ? { decision: { id: decision, question, round }, text }
            : { text: `on «${ question }»:\n${ text }` }),
        },
      ],
    },
    call: 'comments',
    id,
    says: `a comment, from a note on ${ decisionNameOf(decision) }`,
    text,
  }) satisfies Omit<NewPress, 'design'>;

interface LeftNote {
  decision: string;
  screen:   string;
  /** the id the written line will carry */
  id:       string;
  /** the decision is still there and has no pin: the round it is asked in */
  round?:   number | undefined;
  question: string;
  text:     string;
}
