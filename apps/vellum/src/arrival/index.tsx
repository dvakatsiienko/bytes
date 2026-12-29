import { timeOf } from '@/clock';

/** did his last call reach an agent: the one line that answers it on a blueprint */
export const Arrival = ({ at, isMissed, readAt }: ArrivalProps) => {
  if (readAt !== undefined)
    return (
      <>
        read by an agent at <Time at = { readAt } />
      </>
    );

  return isMissed ? (
    <>
      called at <Time at = { at } />, nobody listens now. the next agent who comes
      reads them as they stand
    </>
  ) : (
    <>
      nothing more to send. an agent was called at <Time at = { at } />
    </>
  );
};

/** a call that no `wait` heard yet; it goes to the next one that starts */
export const Called = (props: { at: string; isMissed: boolean }) => {
  return (
    <>
      called <Time at = { props.at } />
      { props.isMissed ? ', nobody listens' : null }
    </>
  );
};

const Time = (props: { at: string }) => {
  return <time dateTime = { props.at }>{ timeOf(props.at) }</time>;
};

interface ArrivalProps {
  at:       string;
  /** nobody listens right now */
  isMissed: boolean;
  /** none until somebody read it */
  readAt:   string | undefined;
}
