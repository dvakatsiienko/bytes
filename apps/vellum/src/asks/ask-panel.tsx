import type { JobRoute, JobView } from '../../wire/index.ts';
import { askIdOf } from '../../wire/index.ts';
import { AskList } from '@/asks/ask-list';
import { RoundSummary } from '@/asks/round-status';

/** the round's asks: what is left of them, and the list */
export const AskPanel = (props: AskPanelProps) => {
  const askId = askIdOf(props.target);
  const active = props.job.asks.find((ask) => ask.id === askId);

  return (
    <>
      { active ? null : (
        <div className = 'px-5.5 pt-4 pb-1 text-[17px]/6 font-semibold tracking-[-0.01em]'>
          <RoundSummary job = { props.job } />
        </div>
      ) }
      <div
        data-list
        className = 'ask-list min-h-0 flex-1 scroll-py-2 overflow-y-auto pb-3'>
        <AskList active = { active } job = { props.job } />
      </div>
    </>
  );
};

interface AskPanelProps {
  job:    JobView;
  target: JobRoute;
}
