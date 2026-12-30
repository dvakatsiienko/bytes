import type { DesignRoute, DesignView } from '../../wire/index.ts';
import { decisionIdOf } from '../../wire/index.ts';
import { DecisionList } from '@/decisions/decision-list';
import { SettledSwitch } from '@/decisions/settled-switch';
import type { SettledDecisions } from '@/decisions/settled.ts';

/** the round's decisions: what is left of them, and the list */
export const DecisionPanel = (props: DecisionPanelProps) => {
  const decisionId = decisionIdOf(props.target, props.design.decisions);
  const active = props.design.decisions.find(
    (decision) => decision.id === decisionId,
  );

  return (
    <>
      { props.design.decisions.length === 0 ? (
        <p className = 'px-5.5 pt-4 pb-1 text-[17px]/6 font-semibold tracking-[-0.01em]'>
          no decisions in this round yet
        </p>
      ) : null }
      <div
        data-list
        className = 'decision-list min-h-0 flex-1 scroll-py-2 overflow-y-auto pb-3'>
        <SettledSwitch settled = { props.settled } />
        <DecisionList
          active = { active }
          design = { props.design }
          settled = { props.settled }
        />
      </div>
    </>
  );
};

interface DecisionPanelProps {
  design:  DesignView;
  settled: SettledDecisions;
  target:  DesignRoute;
}
