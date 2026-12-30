import type { DecisionView } from '../../wire/index.ts';
import { decisionIdOf, decisionPath, parseRoute } from '../../wire/index.ts';
import { useReadDecisions } from '@/decisions/client.ts';
import {
  isHandedOver,
  isLocked,
  shownDecisions,
  stepDecision,
} from '@/decisions/decision-order.ts';
import type { SettledDecisions } from '@/decisions/settled.ts';
import { useKeys } from '@/keys';
import { navigate } from '@/nav';
import { wakeForRest } from '@/tick';

/** the keys of the decisions, while their list is there: which key does what is `src/keys/table.ts`, and who has it `who-takes.ts` */
export const useDecisionKeys = ({
  hasWords,
  designName,
  pick,
  settled,
  tick,
}: DecisionKeys) => {
  const readDecisions = useReadDecisions(designName);
  /** what the press means now, not what is drawn: `2` and Enter, or `j` and Enter, can come faster than the page draws */
  const read = () => {
    const decisions = readDecisions();
    const route = parseRoute(location.pathname);
    const decisionId =
      'design' in route && route.design === designName
        ? decisionIdOf(route, decisions)
        : undefined;

    return {
      active: decisions.find((decision) => decision.id === decisionId),
      decisions,
    };
  };
  /** a moved or a cleared decision is locked: no key answers it */
  const readOpen = () => {
    const { active } = read();

    return active && !isLocked(active) ? active : undefined;
  };

  useKeys('decisions', {
    does: {
      pick: (choice) => {
        const decision = readOpen();
        if (decision) pick(decision, choice);
      },
      step: (direction) => {
        const { active, decisions } = read();
        const next = stepDecision(
          shownDecisions(decisions, settled.hidden, active?.id),
          active?.id,
          direction,
        );
        if (next) navigate(decisionPath(designName, next));
      },
      tick: (sendNow) => {
        const decision = readOpen();
        if (!decision) return;
        if (sendNow && isHandedOver(decision) && !hasWords(decision))
          wakeForRest();
        else tick(decision, sendNow);
      },
      toggleSettled: () => {
        if (settled.hasLine) settled.toggle();
      },
    },
    get is() {
      const decision = readOpen();

      return {
        open:
          decision &&
          (decision.state === 'open' || hasWords(decision)
            ? 'to tick'
            : 'answered'),
      } as const;
    },
  });
};

interface DecisionKeys {
  /** words in its line that no tick took yet */
  hasWords:   (decision: DecisionView) => boolean;
  designName: string;
  pick:       (decision: DecisionView, choice: number | 'you decide') => void;
  settled:    SettledDecisions;
  tick:       (decision: DecisionView, sendNow: boolean) => void;
}
