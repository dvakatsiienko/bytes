import { useSyncExternalStore } from 'react';

/** what he just threw away or took back, and the way to have it again; or only something to know. each ends by itself */
let offers: readonly Offer[] = [];
const timers = new Map<string, ReturnType<typeof setTimeout>>();
const listeners = new Set<() => void>();

const change = (next: readonly Offer[]) => {
  offers = next;

  for (const listener of listeners) listener();
};

export const offerUndo = (says: string, undo?: () => void) => {
  // told again, it stands there once
  const said = undo ? undefined : offers.find((one) => one.says === says);
  if (said) endOffer(said.id);
  const id = crypto.randomUUID();
  change([ ...offers, { id, says, undo }]);
  runOut(id);
};

export const endOffer = (id: string) => {
  holdOffer(id);
  change(offers.filter((offer) => offer.id !== id));
};

/** his pointer or focus is on it: it does not go from under his hand */
export const holdOffer = (id: string) => {
  clearTimeout(timers.get(id));
  timers.delete(id);
};

export const runOut = (id: string) => {
  if (!offers.some((offer) => offer.id === id)) return;
  holdOffer(id);
  timers.set(
    id,
    setTimeout(() => endOffer(id), OFFER_MS),
  );
};

export const useOffers = () => useSyncExternalStore(subscribe, () => offers);

const subscribe = (listener: () => void) => {
  listeners.add(listener);

  return () => {
    listeners.delete(listener);
  };
};

const OFFER_MS = 10_000;

export interface Offer {
  id:   string;
  says: string;
  /** none: he is only told */
  undo: (() => void) | undefined;
}
