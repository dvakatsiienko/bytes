import { useEffect, useEffectEvent, useRef } from 'react';

import { signHold } from '@/blueprint/client.ts';

/**
 * While he holds a part the server hears so every few seconds, and no agent changes it. The edit he lets go with ends the
 * hold itself, for an agent's edit could come between the two; a part he puts back is let go of here.
 */
export const useHold = (
  name: string,
  part: string | undefined,
  /** another page of his has it in hand */
  onTaken: (part: string) => void,
) => {
  const keyRef = useRef<string>(undefined);
  const taken = useEffectEvent(onTaken);
  useEffect(() => {
    if (part === undefined) return;
    const key = crypto.randomUUID();
    keyRef.current = key;
    const sign = async () => {
      const isYours = await signHold(name, { key, page: PAGE, part });
      if (!isYours && keyRef.current === key) taken(part);
    };
    void sign();
    const again = setInterval(() => void sign(), SIGN_MS);

    return () => {
      clearInterval(again);
      if (keyRef.current !== key) return;
      keyRef.current = undefined;
      void signHold(name, { isOver: true, key, page: PAGE, part });
    };
  }, [ name, part ]);

  return {
    /** the key for the edit that ends it */
    endWith: () => {
      const key = keyRef.current;
      keyRef.current = undefined;

      return key;
    },
  };
};

const SIGN_MS = 5000;
const PAGE = crypto.randomUUID();
