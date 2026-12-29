import { useSyncExternalStore } from 'react';

import { blueprintHome } from '../../wire/index.ts';
import { homeReads } from '@/http';
import { isStopped } from '@/outbox/in-force.ts';
import { createOutbox } from '@/outbox/outbox.ts';
import type { NewPress } from '@/outbox/outbox.ts';

/** this page's one outbox */
export const outbox = createOutbox();

export const addPress = (press: NewPress, onKept?: () => void) =>
  outbox.add({ ...press, storeId: homeReads.storeId(press.design) }, onKept);
export const setPressesAside = outbox.setAside;
/** every page sends what any page left, for as long as it is open */
export const startSending = outbox.start;
/** what a send is called wherever it can be pressed: on a drawing, and on a design */
export const WAKE = 'wake an agent';
export const WAKE_DESIGNER = 'wake the designer';
/** hands over all he said there until now */
export const pressSend = (home: string) => {
  const id = crypto.randomUUID();
  addPress({
    body:   { key: id },
    call:   'send',
    id,
    design: home,
    says:   home.startsWith(blueprintHome('')) ? WAKE : WAKE_DESIGNER,
  });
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
