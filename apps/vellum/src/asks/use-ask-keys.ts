import { useEffect, useRef } from 'react';

import type { AskView } from '../../wire/index.ts';
import { askIdOf, askPath, parseRoute } from '../../wire/index.ts';
import { isLocked, isSent, shownAsks, stepAsk } from '@/asks/ask-order.ts';
import { useReadAsks } from '@/asks/client.ts';
import type { SettledAsks } from '@/asks/settled.ts';
import { isTyping, letterOf, navigate } from '@/nav';

/** `1`–`9` pick an option, `0` leaves it to the designer, Enter ticks, ⌘Enter sends now, `j` / `k` move between the asks in the list, `s` shows or hides the settled ones */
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
        ? askIdOf(route)
        : undefined;

    return {
      active: asks.find((ask) => ask.id === askId),
      asks,
      hasWords,
      design: designName,
      pick,
      settled,
      tick,
    };
  };
  const readRef = useRef(read);
  readRef.current = read;

  useEffect(() => {
    const handleKey = (event: KeyboardEvent) =>
      takeAskKey(event, readRef.current());
    window.addEventListener('keydown', handleKey);

    return () => window.removeEventListener('keydown', handleKey);
  }, []);
};

/** what a press does with the asks as they are now */
export const takeAskKey = (event: KeyboardEvent, keys: AsksNow) => {
  // a held key repeats; one press is one answer
  if (event.repeat || event.altKey || isTyping(event.target)) return;
  if (event.metaKey || event.ctrlKey) {
    if (event.key !== 'Enter' || !keys.active || isLocked(keys.active)) return;
    // a focused button or link would take it as its own press
    event.preventDefault();
    if (!isSent(keys.active) || keys.hasWords(keys.active))
      keys.tick(keys.active, true);

    return;
  }
  const letter = letterOf(event);
  if (letter === 'j' || letter === 'k') {
    const next = stepAsk(
      shownAsks(keys.asks, keys.settled.hidden, keys.active?.id),
      keys.active?.id,
      letter === 'j' ? 1 : -1,
    );
    if (next) navigate(askPath(keys.design, next));

    return;
  }
  if (letter === 's') {
    if (keys.settled.hasLine) keys.settled.toggle();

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
    (keys.active.state === 'open' || keys.hasWords(keys.active))
  )
    keys.tick(keys.active, false);
};

const OPTION_KEY = /^\d$/u;

const isControl = (target: EventTarget | null) =>
  target instanceof HTMLAnchorElement ||
  target instanceof HTMLButtonElement ||
  (target instanceof Element && target.matches('[role=switch]'));

interface AskKeys {
  /** words in its line that no tick took yet */
  hasWords:   (ask: AskView) => boolean;
  designName: string;
  pick:       (ask: AskView, choice: number | 'you decide') => void;
  settled:    SettledAsks;
  tick:       (ask: AskView, sendNow: boolean) => void;
}
type AsksNow = Omit<AskKeys, 'designName'> & {
  active: AskView | undefined;
  asks:   readonly AskView[];
  design: string;
};
