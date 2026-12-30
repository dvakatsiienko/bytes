import type { AskView } from '../../wire/index.ts';
import { askIdOf, askPath, parseRoute } from '../../wire/index.ts';
import {
  isHandedOver,
  isLocked,
  shownAsks,
  stepAsk,
} from '@/asks/ask-order.ts';
import { useReadAsks } from '@/asks/client.ts';
import type { SettledAsks } from '@/asks/settled.ts';
import { useKeys } from '@/keys';
import { navigate } from '@/nav';
import { wakeForRest } from '@/tick';

/** the keys of the asks, while their list is there: which key does what is `src/keys/table.ts`, and who has it `who-takes.ts` */
export const useAskKeys = ({
  hasWords,
  designName,
  pick,
  settled,
  tick,
}: AskKeys) => {
  const readAsks = useReadAsks(designName);
  /** what the press means now, not what is drawn: `2` and Enter, or `j` and Enter, can come faster than the page draws */
  const read = () => {
    const asks = readAsks();
    const route = parseRoute(location.pathname);
    const askId =
      'design' in route && route.design === designName
        ? askIdOf(route, asks)
        : undefined;

    return { active: asks.find((ask) => ask.id === askId), asks };
  };
  /** a moved or a cleared ask is locked: no key answers it */
  const readOpen = () => {
    const { active } = read();

    return active && !isLocked(active) ? active : undefined;
  };

  useKeys('asks', {
    does: {
      pick: (choice) => {
        const ask = readOpen();
        if (ask) pick(ask, choice);
      },
      step: (direction) => {
        const { active, asks } = read();
        const next = stepAsk(
          shownAsks(asks, settled.hidden, active?.id),
          active?.id,
          direction,
        );
        if (next) navigate(askPath(designName, next));
      },
      tick: (sendNow) => {
        const ask = readOpen();
        if (!ask) return;
        if (sendNow && isHandedOver(ask) && !hasWords(ask)) wakeForRest();
        else tick(ask, sendNow);
      },
      toggleSettled: () => {
        if (settled.hasLine) settled.toggle();
      },
    },
    get is() {
      const ask = readOpen();

      return {
        open:
          ask &&
          (ask.state === 'open' || hasWords(ask) ? 'to tick' : 'answered'),
      } as const;
    },
  });
};

interface AskKeys {
  /** words in its line that no tick took yet */
  hasWords:   (ask: AskView) => boolean;
  designName: string;
  pick:       (ask: AskView, choice: number | 'you decide') => void;
  settled:    SettledAsks;
  tick:       (ask: AskView, sendNow: boolean) => void;
}
