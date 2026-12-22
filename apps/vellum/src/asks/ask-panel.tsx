import type { JobView, Route } from '../../wire/index.ts';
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
        <div className = 'border-b px-5 py-4 text-sm text-muted-foreground'>
          <RoundSummary job = { props.job } />
        </div>
      ) }
      <div className = 'min-h-0 flex-1 overflow-y-auto py-1'>
        <AskList active = { active } job = { props.job } />
      </div>
    </>
  );
};

interface AskPanelProps {
  job:    JobView;
  target: Route;
}
