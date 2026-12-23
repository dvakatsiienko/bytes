import { timeOf } from '@/clock';

/** did his last press arrive: the one line that answers it, on a job and on a canvas alike */
export const Arrival = ({ at, isMissed, readAt, to }: ArrivalProps) => {
  const says = WORDS[ to ];
  if (readAt === undefined && isMissed)
    return says.missed.map((words, index) =>
      index === 0 ? words : [ <Time key = 'at' at = { at } />, words ],
    );

  return readAt === undefined ? (
    <>
      { says.sent } <Time at = { at } />
    </>
  ) : (
    <>
      { says.read } <Time at = { readAt } />
    </>
  );
};

const Time = (props: { at: string }) => {
  return <time dateTime = { props.at }>{ timeOf(props.at) }</time>;
};

/** `missed`: nobody listens, so it waits; what is after its first piece comes after the time */
const WORDS = {
  agent: {
    missed: [
      'called at ',
      ', nobody listens now. the next agent who comes reads them as they stand',
    ],
    read: 'read by an agent at',
    sent: 'nothing more to send. an agent was called at',
  },
  designer: {
    missed: [ 'saved. the designer gets it when they are back' ],
    read:   'read by the designer at',
    sent:   'sent to the designer at',
  },
} as const;

interface ArrivalProps {
  at:       string;
  /** nobody listens right now */
  isMissed: boolean;
  /** none until somebody read it */
  readAt:   string | undefined;
  to:       keyof typeof WORDS;
}
