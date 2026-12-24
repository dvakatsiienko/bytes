import { useEffect, useEffectEvent, useRef } from 'react';

import { canvasHome } from '../../wire/index.ts';
import type { Writing } from '@/canvas/use-writing.ts';
import { isTyping } from '@/nav';
import { refusedWords, throwAway, useOutbox } from '@/outbox';

/** words of his that the server refused stand in their line again, and he says what becomes of them; never while he is at something else */
export const useRefusedWords = (
  name: string,
  writing: Writing,
  isBusy: boolean,
) => {
  const refused = refusedWords(useOutbox().presses, canvasHome(name));
  const isTaking = useRef(false);
  const takeUp = useEffectEvent(async (isLate: boolean) => {
    if (
      !refused ||
      isBusy ||
      isTaking.current ||
      writing.line !== undefined ||
      isTyping(document.activeElement) ||
      document.visibilityState === 'hidden' ||
      // the window he is in goes first
      !(isLate || document.hasFocus())
    )
      return;
    const letGo = () => {
      for (const press of refused.presses) throwAway(press);
    };
    if (!refused.words) return letGo();
    isTaking.current = true;
    await writing.begin(refused.words, letGo);
    isTaking.current = false;
  });
  const isAny = refused !== undefined;
  useEffect(() => {
    if (!isAny) return;
    void takeUp(false);
    const timer = setInterval(() => void takeUp(true), LOOK_MS);

    return () => clearInterval(timer);
  }, [ isAny ]);
};
const LOOK_MS = 500;
