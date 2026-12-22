import { useEffect, useRef } from 'react';

import type { AskView } from '../../wire/index.ts';
import { askPath } from '../../wire/index.ts';
import { isLocked, isSent, stepAsk } from '@/asks/ask-order.ts';
import { navigate } from '@/nav';

/** `1`–`9` pick an option, `0` leaves it to the designer, Enter ticks, ⌘Enter sends now, `j` / `k` move between asks */
export const useAskKeys = ({ active, asks, jobName, pick, tick }: AskKeys) => {
  const keysRef = useRef({
    active,
    asks,
    job: jobName,
    pick,
    tick,
  });
  keysRef.current = { active, asks, job: jobName, pick, tick };

  useEffect(() => {
    const handleKey = (event: KeyboardEvent) => {
      // a held key repeats; one press is one answer
      if (event.repeat || event.altKey || isTyping(event.target)) return;
      const keys = keysRef.current;
      if (event.metaKey || event.ctrlKey) {
        if (event.key !== 'Enter' || !keys.active || isLocked(keys.active))
          return;
        // a focused button or link would take it as its own press
        event.preventDefault();
        if (!isSent(keys.active)) keys.tick(keys.active, true);

        return;
      }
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
        const digit = Number(event.key);
        keys.pick(keys.active, digit === 0 ? 'you decide' : digit - 1);

        return;
      }
      // a focused link or button answers Enter itself; only an Enter with nothing in focus ticks
      if (
        event.key === 'Enter' &&
        !isControl(event.target) &&
        keys.active.state === 'open'
      )
        keys.tick(keys.active, false);
    };
    window.addEventListener('keydown', handleKey);

    return () => window.removeEventListener('keydown', handleKey);
  }, []);
};

const OPTION_KEY = /^\d$/u;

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
  pick:    (ask: AskView, choice: number | 'you decide') => void;
  tick:    (ask: AskView, sendNow: boolean) => void;
}
