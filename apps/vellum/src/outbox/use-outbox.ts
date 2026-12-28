import { useEffect, useEffectEvent, useSyncExternalStore } from 'react';

import { isStopped } from '@/outbox/in-force.ts';
import { createOutbox } from '@/outbox/outbox.ts';
import type { Press } from '@/outbox/outbox.ts';

/** this page's one outbox */
export const outbox = createOutbox();

export const addPress = outbox.add;
/** what a send is called on a drawing, wherever it can be pressed */
export const WAKE = 'wake an agent';
/** hands over all he said there until now */
export const pressSend = (home: string, says: string, isOfHold?: true) => {
  const id = crypto.randomUUID();
  addPress({ body: { isOfHold, key: id }, call: 'send', id, job: home, says });
};
/** as it is this moment, for a press that comes before the page has drawn the one before it */
export const outboxNow = outbox.read;
export const lookAgain = outbox.lookAgain;
export const throwAway = outbox.throwAway;
/** one press of these, by its id */
export const throwAwayStopped = (id: string) => {
  const press = outbox
    .read()
    .presses.find((one) => one.id === id && isStopped(one));
  if (press) outbox.throwAway(press);

  return press !== undefined;
};
/** these words were pressed already, and only stay in their line because the browser has no room */
export const isPressed = (id: string) =>
  outbox.read().presses.some((press) => press.id === id);
export const useOutbox = () =>
  useSyncExternalStore(outbox.subscribe, outbox.read);

/** the page sends for as long as it is open; `onLanded` ends once the job shows the press */
export const useSending = (
  onLanded: (press: Press, isSure: boolean) => Promise<unknown>,
) => {
  const handleLanded = useEffectEvent(onLanded);
  useEffect(
    () => outbox.start((press, isSure) => handleLanded(press, isSure)),
    [],
  );
};
