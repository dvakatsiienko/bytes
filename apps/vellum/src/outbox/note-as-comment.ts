import type { NewPress } from '@/outbox/outbox.ts';

/** a note its ask cannot take goes to the element it was asked about: tied to the ask while that stands, else with the question, since nothing else tells it */
export const noteAsComment = ({
  ask,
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
          pin:  ask,
          ...(round !== undefined
            ? { ask: { id: ask, question, round }, text }
            : { text: `on «${ question }»:\n${ text }` }),
        },
      ],
    },
    call: 'comments',
    id,
    says: `a comment, from a note on ${ ask }`,
    text,
  }) satisfies Omit<NewPress, 'design'>;

interface LeftNote {
  ask:      string;
  screen:   string;
  /** the id the written line will carry */
  id:       string;
  /** the ask is still there and has no pin: the round it is asked in */
  round?:   number | undefined;
  question: string;
  text:     string;
}
