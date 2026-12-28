import { useEffect, useEffectEvent, useRef } from 'react';

import { blueprintHome } from '../../wire/index.ts';
import type { Writing } from '@/blueprint/use-writing.ts';
import { isTyping } from '@/nav';
import {
  lookAgain,
  outboxNow,
  refusedWords,
  throwAway,
  useOutbox,
} from '@/outbox';

/** words of his that the server refused stand in their line again, in the window he is in, and he says what becomes of them; never while he is at something else */
export const useRefusedWords = (
  name: string,
  writing: Writing,
  isBusy: boolean,
) => {
  const home = blueprintHome(name);
  const refused = refusedWords(useOutbox().presses, home);
  const isTaking = useRef(false);
  const takeUp = useEffectEvent(async () => {
    if (
      !refused ||
      isBusy ||
      isTaking.current ||
      writing.line !== undefined ||
      isTyping(document.activeElement) ||
      !document.hasFocus()
    )
      return;
    const { presses, words } = refused;
    const [ first ] = presses;
    if (!first) return;
    const letGo = () => {
      for (const press of presses) throwAway(press);
    };
    if (!words) return letGo();
    isTaking.current = true;
    await writing.begin(words, {
      id:      first.id,
      isThere: () => {
        // another window may have taken it this moment
        lookAgain();

        return outboxNow().presses.some(({ place }) => place === first.place);
      },
      letGo,
    });
    isTaking.current = false;
  });
  const isAny = refused !== undefined;
  useEffect(() => {
    if (!isAny) return;
    void takeUp();
    const timer = setInterval(() => void takeUp(), LOOK_MS);

    return () => clearInterval(timer);
  }, [ isAny ]);
};
const LOOK_MS = 500;
