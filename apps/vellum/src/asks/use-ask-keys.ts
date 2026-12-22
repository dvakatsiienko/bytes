import { useEffect, useRef } from 'react';

import type { AskView } from '../../wire/index.ts';
import { askPath } from '../../wire/index.ts';
import { isLocked, stepAsk } from '@/asks/ask-order.ts';
import { navigate } from '@/nav';

/** `1`–`9` pick an option, Enter takes the recommendation, `j` / `k` move between asks */
export const useAskKeys = ({ active, asks, jobName, pick }: AskKeys) => {
  const keysRef = useRef({
    active,
    asks,
    job: jobName,
    pick,
  });
  keysRef.current = { active, asks, job: jobName, pick };

  useEffect(() => {
    const handleKey = (event: KeyboardEvent) => {
      // a held key repeats; one press is one answer
      if (event.repeat || event.metaKey || event.ctrlKey || event.altKey)
        return;
      if (isTyping(event.target)) return;
      const keys = keysRef.current;
      if (event.key === 'j' || event.key === 'k') {
        const next = stepAsk(
          keys.asks,
          keys.active?.id,
          event.key === 'j' ? 1 : -1,
        );
        if (next) navigate(askPath(keys.job, next));

        return;
      }
      // a moved or a cleared ask is locked: no key answers it
      if (!keys.active || isLocked(keys.active)) return;
      if (OPTION_KEY.test(event.key)) {
        keys.pick(keys.active, Number(event.key) - 1);

        return;
      }
      // a focused link or button answers Enter itself; only an Enter with nothing in focus answers
      if (event.key === 'Enter' && !isControl(event.target)) {
        const ask = keys.active;
        if (ask.state === 'open' && ask.recommend !== undefined)
          keys.pick(ask, ask.recommend);
      }
    };
    window.addEventListener('keydown', handleKey);

    return () => window.removeEventListener('keydown', handleKey);
  }, []);
};

const OPTION_KEY = /^[1-9]$/u;

const isControl = (target: EventTarget | null) =>
  target instanceof HTMLAnchorElement || target instanceof HTMLButtonElement;

const isTyping = (target: EventTarget | null) =>
  target instanceof HTMLInputElement ||
  target instanceof HTMLTextAreaElement ||
  (target instanceof HTMLElement && target.isContentEditable);

interface AskKeys {
  active:  AskView | undefined;
  asks:    readonly AskView[];
  jobName: string;
  pick:    (ask: AskView, index: number) => void;
}
