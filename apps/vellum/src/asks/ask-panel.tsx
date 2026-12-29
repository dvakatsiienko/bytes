import type { DesignRoute, DesignView } from '../../wire/index.ts';
import { askIdOf } from '../../wire/index.ts';
import { AskList } from '@/asks/ask-list';
import { RoundSummary } from '@/asks/round-status';
import { SettledSwitch } from '@/asks/settled-switch';
import type { SettledAsks } from '@/asks/settled.ts';

/** the round's asks: what is left of them, and the list */
export const AskPanel = (props: AskPanelProps) => {
  const askId = askIdOf(props.target);
  const active = props.design.asks.find((ask) => ask.id === askId);

  return (
    <>
      { active ? null : (
        <div className = 'px-5.5 pt-4 pb-1 text-[17px]/6 font-semibold tracking-[-0.01em]'>
          <RoundSummary design = { props.design } />
        </div>
      ) }
      <div
        data-list
        className = 'ask-list min-h-0 flex-1 scroll-py-2 overflow-y-auto pb-3'>
        <SettledSwitch settled = { props.settled } />
        <AskList
          active = { active }
          design = { props.design }
          settled = { props.settled }
        />
      </div>
    </>
  );
};

interface AskPanelProps {
  design:  DesignView;
  settled: SettledAsks;
  target:  DesignRoute;
}
